import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { validateBotData, toPublicBot } from '../../shared/botUtils.ts';
import { checkRpm } from '../../shared/rateLimiter.ts';

const PUBLIC_FIELDS = ['name', 'description', 'image_url', 'model_id', 'model_name', 'language', 'connector_ids', 'upvotes', 'downvotes', 'chat_count', 'created_date'];

function periodStart(period: string): string | null {
  if (period === 'today') {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }
  if (period === 'week') {
    return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  }
  return null;
}

async function attachVotes(base44: any, userId: string, bots: any[]) {
  if (!bots.length) return bots;
  const votePage = await base44.asServiceRole.entities.BotVote.filter(
    { bot_id: { $in: bots.map(b => b.id) }, user_id: userId },
    { limit: 200, fields: ['bot_id', 'vote'] }
  );
  const map: any = {};
  (votePage.items || []).forEach(v => { map[v.bot_id] = v.vote; });
  return bots.map(b => ({ ...b, my_vote: map[b.id] || null }));
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action } = body;

    // ─── Discover: cursor-paginated public leaderboard ───
    if (action === 'discover') {
      const search = String(body.search || '').trim().slice(0, 100);
      const period = ['all', 'week', 'today'].includes(body.period) ? body.period : 'all';
      const limit = Math.min(Math.max(Number(body.limit) || 24, 1), 50);
      const cursor = typeof body.cursor === 'string' && body.cursor.length <= 4096 ? body.cursor : null;

      // Time-filtered leaderboards are deliberately bounded to the top 200 ranked bots.
      // Their ranking is computed from vote aggregates rather than a sortable Bot column.
      if (period === 'today' || period === 'week') {
        const start = periodStart(period);
        const agg = await base44.asServiceRole.entities.BotVote.aggregate({
          query: { vote: 'up', created_date: { $gte: start } },
          groupBy: 'bot_id',
          sort: '-count',
          limit: 200,
        });
        const ranked = (agg.rows || []).map(r => ({ id: r.bot_id, likes: r.count }));
        if (!ranked.length) return Response.json({ bots: [], next_cursor: null, has_more: false });

        const page = await base44.asServiceRole.entities.Bot.filter(
          { id: { $in: ranked.map(r => r.id) }, visibility: 'public', approval_status: 'approved' },
          { limit: 200, fields: [...PUBLIC_FIELDS, 'user_id'] }
        );
        let bots = (page.items || []).map(b => {
          const pub = toPublicBot(b);
          pub.is_owner = b.user_id === user.id;
          pub.period_likes = ranked.find(r => r.id === b.id)?.likes || 0;
          return pub;
        });
        if (search) {
          const q = search.toLowerCase();
          bots = bots.filter(b => String(b.name || '').toLowerCase().includes(q) || String(b.description || '').toLowerCase().includes(q));
        }
        bots.sort((a, b) => (b.period_likes || 0) - (a.period_likes || 0) || String(a.id).localeCompare(String(b.id)));
        const offsetMatch = cursor?.match(/^period:(\d+)$/);
        const offset = offsetMatch ? Math.min(Math.max(Number(offsetMatch[1]) || 0, 0), 200) : 0;
        const pageBots = bots.slice(offset, offset + limit);
        const nextOffset = offset + pageBots.length;
        return Response.json({
          bots: await attachVotes(base44, user.id, pageBots),
          next_cursor: nextOffset < Math.min(bots.length, 200) ? `period:${nextOffset}` : null,
          has_more: nextOffset < Math.min(bots.length, 200),
        });
      }

      const query: any = { visibility: 'public', approval_status: 'approved' };
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\        const escaped = search.replace(/[.*+?^$\u007b\u007d()|[\\]\\\\]/g, '\\$&');');
        query.$or = [
          { name: { $regex: escaped, $options: 'i' } },
          { description: { $regex: escaped, $options: 'i' } },
        ];
      }
      const page = await base44.asServiceRole.entities.Bot.filter(
        query,
        { sort: '-upvotes', limit, ...(cursor ? { cursor } : {}), fields: [...PUBLIC_FIELDS, 'user_id'] }
      );
      const bots = (page.items || []).map(b => {
        const pub = toPublicBot(b);
        pub.is_owner = b.user_id === user.id;
        return pub;
      });
      return Response.json({
        bots: await attachVotes(base44, user.id, bots),
        next_cursor: page.next_cursor || null,
        has_more: Boolean(page.has_more),
      });
    }

    // ─── My: cursor-paginated bots belonging only to this user ───
    if (action === 'my') {
      const search = String(body.search || '').trim().slice(0, 100);
      const limit = Math.min(Math.max(Number(body.limit) || 24, 1), 50);
      const cursor = typeof body.cursor === 'string' && body.cursor.length <= 4096 ? body.cursor : null;
      const query: any = { user_id: user.id };
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\        const escaped = search.replace(/[.*+?^$\u007b\u007d()|[\\]\\\\]/g, '\\$&');');
        query.$or = [
          { name: { $regex: escaped, $options: 'i' } },
          { description: { $regex: escaped, $options: 'i' } },
        ];
      }
      const page = await base44.asServiceRole.entities.Bot.filter(
        query,
        { sort: '-created_date', limit, ...(cursor ? { cursor } : {}), fields: [...PUBLIC_FIELDS, 'user_id', 'visibility', 'approval_status'] }
      );
      const bots = (page.items || []).map(b => ({ ...toPublicBot(b), is_owner: true }));
      return Response.json({ bots, next_cursor: page.next_cursor || null, has_more: Boolean(page.has_more) });
    }

    // ─── Liked: cursor-paginated votes, then hydrate visible public bots ───
    if (action === 'liked') {
      const search = String(body.search || '').trim().slice(0, 100);
      const limit = Math.min(Math.max(Number(body.limit) || 24, 1), 50);
      const cursor = typeof body.cursor === 'string' && body.cursor.length <= 4096 ? body.cursor : null;
      const votePage = await base44.asServiceRole.entities.BotVote.filter(
        { user_id: user.id, vote: 'up' },
        { sort: '-created_date', limit, ...(cursor ? { cursor } : {}), fields: ['bot_id'] }
      );
      const ids = (votePage.items || []).map(v => v.bot_id);
      if (!ids.length) {
        return Response.json({ bots: [], next_cursor: votePage.next_cursor || null, has_more: Boolean(votePage.has_more) });
      }
      const query: any = { id: { $in: ids }, visibility: 'public', approval_status: 'approved' };
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\        const escaped = search.replace(/[.*+?^$\u007b\u007d()|[\\]\\\\]/g, '\\$&');');
        query.$or = [
          { name: { $regex: escaped, $options: 'i' } },
          { description: { $regex: escaped, $options: 'i' } },
        ];
      }
      const page = await base44.asServiceRole.entities.Bot.filter(
        query, { limit, fields: [...PUBLIC_FIELDS, 'user_id'] }
      );
      const order = new Map(ids.map((id, i) => [id, i]));
      const bots = (page.items || []).map(b => ({
        ...toPublicBot(b),
        is_owner: b.user_id === user.id,
        my_vote: 'up',
      })).sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
      return Response.json({
        bots,
        next_cursor: votePage.next_cursor || null,
        has_more: Boolean(votePage.has_more),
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
        { bot_id, user_id: user.id }, { limit: 1, fields: ['vote'] }
      );
      data.my_vote = votePage.items?.[0]?.vote || null;

      return Response.json({ bot: data });
    }

    // ─── Save: create or update with validation ───
    if (action === 'save') {
      try { await checkRpm(base44, user.id); } catch (e) {
        if (e.code === 'rate_limit') return Response.json({ error: e.message, code: 'rate_limit' }, { status: 429 });
        throw e;
      }
      const error = validateBotData(body);
      if (error) return Response.json({ error }, { status: 400 });

      const bot_id = body.bot_id;
      const payload = {
        name: body.name.trim(),
        description: String(body.description || '').trim().slice(0, 100).split(/\s+/).filter(Boolean).slice(0, 12).join(' '),
        image_url: body.image_url || '',
        model_id: body.model_id || '',
        model_name: body.model_name || '',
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
        knowledge_links: Array.isArray(body.knowledge_links) ? body.knowledge_links : [],
        language: body.language || '',
        connector_ids: Array.isArray(body.connector_ids) ? body.connector_ids : [],
      };

      if (bot_id) {
        const page = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
        const bot = page.items?.[0];
        if (!bot) return Response.json({ error: 'Bot not found' }, { status: 404 });
        if (bot.user_id !== user.id && user.role !== 'admin') {
          return Response.json({ error: 'Forbidden' }, { status: 403 });
        }
        // Approval flow: any save to a public bot requires (re)review — new public bots
        // start pending, and content changes to already-approved public bots must be
        // re-reviewed to prevent approved bots from being silently rewritten.
        if (payload.visibility === 'public') {
          payload.approval_status = 'pending';
        } else if (payload.visibility === 'private') {
          payload.approval_status = 'approved';
        }
        await base44.asServiceRole.entities.Bot.update(bot_id, payload);
        return Response.json({ success: true, bot_id });
      } else {
        // New public bots start pending; private bots are auto-approved.
        const approval_status = payload.visibility === 'public' ? 'pending' : 'approved';
        const created = await base44.asServiceRole.entities.Bot.create({
          ...payload, user_id: user.id, upvotes: 0, downvotes: 0, chat_count: 0, approval_status,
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