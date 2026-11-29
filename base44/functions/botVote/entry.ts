import { createClientFromRequest } from 'hudby:supabase-compat';
import { accountAccessErrorResponse, requireActiveUserForRequest } from '../../shared/mfa.ts';
import { checkRpm } from '../../shared/rateLimiter.ts';

// One active vote per bot per user — but it's not locked.
// Clicking the same vote again removes it (undo); clicking the opposite switches it.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    await requireActiveUserForRequest(user.id, req);

    try { await checkRpm(base44, user.id); } catch (e) {
      if (e.code === 'rate_limit') return Response.json({ error: e.message, code: 'rate_limit' }, { status: 429 });
      throw e;
    }

    const body = await req.json();
    const { bot_id, vote } = body;

    if (!bot_id) return Response.json({ error: 'bot_id is required' }, { status: 400 });
    if (vote !== 'up' && vote !== 'down') return Response.json({ error: 'Invalid vote' }, { status: 400 });

    const botPage = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
    const bot = botPage.items?.[0];
    if (!bot) return Response.json({ error: 'Bot not found' }, { status: 404 });
    if (bot.visibility !== 'public' || bot.approval_status !== 'approved') return Response.json({ error: 'Bot not found' }, { status: 404 });
    if (bot.user_id === user.id) {
      return Response.json({ error: "You can't vote on your own bot" }, { status: 400 });
    }

    const existingPage = await base44.asServiceRole.entities.BotVote.filter(
      { bot_id, user_id: user.id }, { limit: 1 }
    );
    const existing = existingPage.items?.[0];

    let upvotes = bot.upvotes || 0;
    let downvotes = bot.downvotes || 0;
    let myVote: string | null = null;

    if (!existing) {
      // No vote yet → cast it.
      await base44.asServiceRole.entities.BotVote.create({ bot_id, vote, user_id: user.id });
      if (vote === 'up') upvotes++; else downvotes++;
      myVote = vote;
    } else if (existing.vote === vote) {
      // Same vote → undo (remove it).
      await base44.asServiceRole.entities.BotVote.delete(existing.id);
      if (vote === 'up') upvotes = Math.max(0, upvotes - 1); else downvotes = Math.max(0, downvotes - 1);
      myVote = null;
    } else {
      // Opposite vote → switch to the new one.
      await base44.asServiceRole.entities.BotVote.update(existing.id, { vote });
      if (vote === 'up') { upvotes++; downvotes = Math.max(0, downvotes - 1); }
      else { downvotes++; upvotes = Math.max(0, upvotes - 1); }
      myVote = vote;
    }

    await base44.asServiceRole.entities.Bot.update(bot_id, { upvotes, downvotes });

    return Response.json({ success: true, upvotes, downvotes, my_vote: myVote });
  } catch (error) {
    const accountError = accountAccessErrorResponse(error);
    if (accountError) return accountError;
    return Response.json({ error: error.message }, { status: 500 });
  }
}