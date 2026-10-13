import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// One vote per bot per user. Once you've upvoted or downvoted, that's final —
// no toggling off, no switching to the other option.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { bot_id, vote } = body;

    if (!bot_id) return Response.json({ error: 'bot_id is required' }, { status: 400 });
    if (vote !== 'up' && vote !== 'down') return Response.json({ error: 'Invalid vote' }, { status: 400 });

    const botPage = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
    const bot = botPage.items?.[0];
    if (!bot) return Response.json({ error: 'Bot not found' }, { status: 404 });
    if (bot.visibility !== 'public') return Response.json({ error: 'Bot not found' }, { status: 404 });

    if (bot.user_id === user.id) {
      return Response.json({ error: "You can't vote on your own bot" }, { status: 400 });
    }

    // Already voted? Locked — one action per bot, no take-backs.
    const existingPage = await base44.asServiceRole.entities.BotVote.filter(
      { bot_id, created_by_id: user.id }, { limit: 1 }
    );
    if (existingPage.items?.length) {
      return Response.json({ error: 'You have already voted on this bot' }, { status: 400 });
    }

    await base44.asServiceRole.entities.BotVote.create({ bot_id, vote, created_by_id: user.id });

    const upvotes = Math.max(0, (bot.upvotes || 0) + (vote === 'up' ? 1 : 0));
    const downvotes = Math.max(0, (bot.downvotes || 0) + (vote === 'down' ? 1 : 0));
    await base44.asServiceRole.entities.Bot.update(bot_id, { upvotes, downvotes });

    return Response.json({ success: true, upvotes, downvotes, my_vote: vote });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}