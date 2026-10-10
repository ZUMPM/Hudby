import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { bot_id, vote } = body;

    if (!bot_id) return Response.json({ error: 'bot_id is required' }, { status: 400 });
    if (vote !== 'up' && vote !== 'down') return Response.json({ error: 'Invalid vote' }, { status: 400 });

    // Fetch the bot
    const botPage = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
    const bot = botPage.items?.[0];
    if (!bot) return Response.json({ error: 'Bot not found' }, { status: 404 });
    if (bot.visibility !== 'public') return Response.json({ error: 'Bot not found' }, { status: 404 });

    // Owner can't vote on own bot
    if (bot.user_id === user.id) {
      return Response.json({ error: "You can't vote on your own bot" }, { status: 400 });
    }

    // Check existing vote
    const existingPage = await base44.asServiceRole.entities.BotVote.filter(
      { bot_id, created_by_id: user.id }, { limit: 1 }
    );
    const existing = existingPage.items?.[0];

    let upDelta = 0, downDelta = 0;

    if (existing) {
      if (existing.vote === vote) {
        // Toggle off — remove vote
        await base44.asServiceRole.entities.BotVote.delete(existing.id);
        if (vote === 'up') upDelta = -1; else downDelta = -1;
      } else {
        // Change vote
        await base44.asServiceRole.entities.BotVote.update(existing.id, { vote });
        if (vote === 'up') { upDelta = 1; downDelta = -1; }
        else { upDelta = -1; downDelta = 1; }
      }
    } else {
      // New vote
      await base44.asServiceRole.entities.BotVote.create({ bot_id, vote, created_by_id: user.id });
      if (vote === 'up') upDelta = 1; else downDelta = 1;
    }

    // Update bot counts
    await base44.asServiceRole.entities.Bot.update(bot_id, {
      upvotes: Math.max(0, (bot.upvotes || 0) + upDelta),
      downvotes: Math.max(0, (bot.downvotes || 0) + downDelta),
    });

    return Response.json({
      success: true,
      upvotes: Math.max(0, (bot.upvotes || 0) + upDelta),
      downvotes: Math.max(0, (bot.downvotes || 0) + downDelta),
      my_vote: existing && existing.vote === vote ? null : vote,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}