import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { validateBotData, toPublicBot } from '../../shared/botUtils.ts';

const PUBLIC_FIELDS = ['name', 'description', 'image_url', 'connector_ids', 'upvotes', 'downvotes', 'chat_count', 'created_date'];

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action } = body;

    // ─── Discover: public directory with search ───
    if (action === 'discover') {
      const search = (body.search || '').trim();
      const limit = Math.min(body.limit || 50, 100);
      const cursor = body.cursor || undefined;

      const query = { visibility: 'public' };
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } },
        ];
      }

      const page = await base44.asServiceRole.entities.Bot.filter(
        query, { sort: '-upvotes', limit, cursor, fields: [...PUBLIC_FIELDS, 'user_id'] }
      );
      const bots = (page.items || []).map(b => {
        const pub = toPublicBot(b);
        pub.is_owner = b.user_id === user.id;
        return pub;
      });

      // Batch-fetch user's votes for these bots
      let userVotes = {};
      if (bots.length) {
        const votePage = await base44.asServiceRole.entities.BotVote.filter(
          { bot_id: { $in: bots.map(b => b.id) }, created_by_id: user.id },
          { limit: 100, fields: ['bot_id', 'vote'] }
        );
        (votePage.items || []).forEach(v => { userVotes[v.bot_id] = v.vote; });
      }

      return Response.json({
        bots: bots.map(b => ({ ...b, my_vote: userVotes[b.id] || null })),
        next_cursor: page.next_cursor,
        has_more: page.has_more,
      });
    }

    // ─── Get: single bot (public fields for public, full for owner) ───
    if (action === 'get') {
      const { bot_id } = body;
      if (!bot_id) return Response.json({ error: 'bot_id is required' }, { status: 400 });

      const page = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
      const bot = page.items?.[0];
      if (!bot) return Response.json({ error: 'Bot not found' }, { status: 404 });

      const isOwner = bot.user_id === user.id;
      if (bot.visibility !== 'public' && !isOwner && user.role !== 'admin') {
        return Response.json({ error: 'Bot not found' }, { status: 404 });
      }

      const data = isOwner || user.role === 'admin' ? bot : toPublicBot(bot);

      const votePage = await base44.asServiceRole.entities.BotVote.filter(
        { bot_id, created_by_id: user.id }, { limit: 1, fields: ['vote'] }
      );
      data.my_vote = votePage.items?.[0]?.vote || null;

      return Response.json({ bot: data });
    }

    // ─── Save: create or update with validation ───
    if (action === 'save') {
      const error = validateBotData(body);
      if (error) return Response.json({ error }, { status: 400 });

      const bot_id = body.bot_id;
      const payload = {
        name: body.name.trim(),
        description: (body.description || '').trim(),
        image_url: body.image_url || '',
        visibility: body.visibility === 'public' ? 'public' : 'private',
        identity_role: body.identity_role || '',
        primary_purpose: body.primary_purpose || '',
        key_responsibilities: body.key_responsibilities || '',
        preferred_workflow: body.preferred_workflow || '',
        response_style: body.response_style || '',
        output_format: body.output_format || '',
        rules_limitations: body.rules_limitations || '',
        additional_instructions: body.additional_instructions || '',
        good_examples: body.good_examples || '',
        things_to_avoid: body.things_to_avoid || '',
        ambiguous_handling: body.ambiguous_handling || '',
        follow_up_questions: body.follow_up_questions || '',
        main_instructions: body.main_instructions || '',
        knowledge_docs: Array.isArray(body.knowledge_docs) ? body.knowledge_docs : [],
        connector_ids: Array.isArray(body.connector_ids) ? body.connector_ids : [],
      };

      if (bot_id) {
        const page = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
        const bot = page.items?.[0];
        if (!bot) return Response.json({ error: 'Bot not found' }, { status: 404 });
        if (bot.user_id !== user.id && user.role !== 'admin') {
          return Response.json({ error: 'Forbidden' }, { status: 403 });
        }
        await base44.asServiceRole.entities.Bot.update(bot_id, payload);
        return Response.json({ success: true, bot_id });
      } else {
        const created = await base44.asServiceRole.entities.Bot.create({
          ...payload, user_id: user.id, upvotes: 0, downvotes: 0, chat_count: 0,
        });
        return Response.json({ success: true, bot_id: created.id });
      }
    }

    // ─── Delete: remove bot + related records ───
    if (action === 'delete') {
      const { bot_id } = body;
      if (!bot_id) return Response.json({ error: 'bot_id is required' }, { status: 400 });

      const page = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
      const bot = page.items?.[0];
      if (!bot) return Response.json({ error: 'Bot not found' }, { status: 404 });
      if (bot.user_id !== user.id && user.role !== 'admin') {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }

      await base44.asServiceRole.entities.Bot.delete(bot_id);
      await base44.asServiceRole.entities.BotVote.deleteMany({ bot_id });
      await base44.asServiceRole.entities.BotChat.deleteMany({ bot_id });

      return Response.json({ success: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}