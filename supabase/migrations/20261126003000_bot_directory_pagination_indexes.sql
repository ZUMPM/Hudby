-- Indexes supporting bounded, cursor-paginated Bot Directory queries.
-- Partial indexes keep the public leaderboard and upvote lookups compact.
CREATE INDEX IF NOT EXISTS bots_public_discover_upvotes_idx
  ON public.bots (upvotes DESC, id ASC)
  WHERE visibility = 'public' AND approval_status = 'approved';

CREATE INDEX IF NOT EXISTS bots_owner_created_idx
  ON public.bots (user_id, created_date DESC, id ASC);

CREATE INDEX IF NOT EXISTS bot_votes_user_liked_created_idx
  ON public.bot_votes (user_id, created_date DESC, id ASC)
  WHERE vote = 'up';

CREATE INDEX IF NOT EXISTS bot_votes_period_likes_idx
  ON public.bot_votes (created_date DESC, bot_id)
  WHERE vote = 'up';
