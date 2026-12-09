-- Called before wallet reads so an account with zero available balance can
-- still recover holds left behind by terminated Chat/Code requests.
CREATE OR REPLACE FUNCTION public.reconcile_stale_openrouter_reservations(
  p_user_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_wallet_id text;
  v_balance numeric;
  v_reserved numeric;
  v_expired_cents numeric := 0;
  v_expired_count integer := 0;
BEGIN
  IF nullif(btrim(p_user_id), '') IS NULL THEN
    RAISE EXCEPTION 'OpenRouter reconciliation requires user_id';
  END IF;

  SELECT id, coalesce(balance, 0), coalesce(reserved, 0)
    INTO v_wallet_id, v_balance, v_reserved
    FROM public.wallets
    WHERE user_id = p_user_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('released', false, 'reason', 'wallet_not_found', 'released_count', 0, 'released_cents', 0);
  END IF;

  PERFORM 1
    FROM public.openrouter_credit_reservations r
    WHERE r.user_id = p_user_id
      AND r.status = 'reserved'
      AND r.created_at < now() - interval '10 minutes'
      AND NOT EXISTS (
        SELECT 1 FROM public.usage_records u
        WHERE u.provider = 'openrouter' AND u.request_id = r.request_id
      )
      AND NOT EXISTS (SELECT 1 FROM public.image_analysis_requests a WHERE a.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.image_generations g WHERE g.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.video_generations g WHERE g.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.audio_generations g WHERE g.request_id = r.request_id)
    FOR UPDATE;

  SELECT coalesce(sum(r.reserved_cents), 0)
    INTO v_expired_cents
    FROM public.openrouter_credit_reservations r
    WHERE r.user_id = p_user_id
      AND r.status = 'reserved'
      AND r.created_at < now() - interval '10 minutes'
      AND NOT EXISTS (
        SELECT 1 FROM public.usage_records u
        WHERE u.provider = 'openrouter' AND u.request_id = r.request_id
      )
      AND NOT EXISTS (SELECT 1 FROM public.image_analysis_requests a WHERE a.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.image_generations g WHERE g.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.video_generations g WHERE g.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.audio_generations g WHERE g.request_id = r.request_id);

  IF v_expired_cents > 0 THEN
    IF v_reserved < v_expired_cents THEN
      RAISE EXCEPTION 'Wallet reserved balance is lower than its expired orphan reservations';
    END IF;

    UPDATE public.openrouter_credit_reservations r
      SET status = 'released', updated_at = now()
      WHERE r.user_id = p_user_id
        AND r.status = 'reserved'
        AND r.created_at < now() - interval '10 minutes'
        AND NOT EXISTS (
          SELECT 1 FROM public.usage_records u
          WHERE u.provider = 'openrouter' AND u.request_id = r.request_id
        )
        AND NOT EXISTS (SELECT 1 FROM public.image_analysis_requests a WHERE a.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.image_generations g WHERE g.request_id = r.request_id)
        AND NOT EXISTS (SELECT 1 FROM public.video_generations g WHERE g.request_id = r.request_id)
        AND NOT EXISTS (SELECT 1 FROM public.audio_generations g WHERE g.request_id = r.request_id);
    GET DIAGNOSTICS v_expired_count = ROW_COUNT;

    UPDATE public.wallets
      SET balance = v_balance + v_expired_cents,
          reserved = v_reserved - v_expired_cents,
          updated_date = now()
      WHERE id = v_wallet_id;
    v_balance := v_balance + v_expired_cents;
    v_reserved := v_reserved - v_expired_cents;
  END IF;

  RETURN jsonb_build_object(
    'released', v_expired_count > 0,
    'released_count', v_expired_count,
    'released_cents', v_expired_cents,
    'balance_cents', v_balance,
    'reserved_cents', v_reserved
  );
END;
$function$;

-- Release only old, orphaned OpenRouter holds. Chat/Code provider calls have a
-- bounded execution budget; a reservation older than 10 minutes with no usage row
-- and no persisted Studio generation cannot still be an active request. Studio jobs
-- remain protected by their durable generation rows and their own reconciliation.
CREATE OR REPLACE FUNCTION public.reserve_openrouter_credits(
  p_user_id text,
  p_request_id text,
  p_reserved_cents numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_wallet_id text;
  v_balance numeric;
  v_reserved numeric;
  v_expired_cents numeric := 0;
  v_expired_count integer := 0;
  v_existing_user_id text;
  v_existing_amount numeric;
  v_existing_status text;
BEGIN
  IF nullif(btrim(p_user_id), '') IS NULL OR nullif(btrim(p_request_id), '') IS NULL THEN
    RAISE EXCEPTION 'OpenRouter reservation requires user_id and request_id';
  END IF;
  IF p_reserved_cents IS NULL OR p_reserved_cents <= 0 THEN
    RAISE EXCEPTION 'OpenRouter reservation amount must be positive';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id, 0));
  SELECT id, coalesce(balance, 0), coalesce(reserved, 0)
    INTO v_wallet_id, v_balance, v_reserved
    FROM public.wallets
    WHERE user_id = p_user_id
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('reserved', false, 'reason', 'wallet_not_found', 'balance_cents', 0);
  END IF;

  -- Serialize with settle/release operations by locking the wallet first, then
  -- lock the exact orphan reservation rows before restoring their held balance.
  PERFORM 1
    FROM public.openrouter_credit_reservations r
    WHERE r.user_id = p_user_id
      AND r.status = 'reserved'
      AND r.created_at < now() - interval '10 minutes'
      AND NOT EXISTS (
        SELECT 1 FROM public.usage_records u
        WHERE u.provider = 'openrouter' AND u.request_id = r.request_id
      )
      AND NOT EXISTS (SELECT 1 FROM public.image_analysis_requests a WHERE a.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.image_generations g WHERE g.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.video_generations g WHERE g.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.audio_generations g WHERE g.request_id = r.request_id)
    FOR UPDATE;

  SELECT coalesce(sum(r.reserved_cents), 0)
    INTO v_expired_cents
    FROM public.openrouter_credit_reservations r
    WHERE r.user_id = p_user_id
      AND r.status = 'reserved'
      AND r.created_at < now() - interval '10 minutes'
      AND NOT EXISTS (
        SELECT 1 FROM public.usage_records u
        WHERE u.provider = 'openrouter' AND u.request_id = r.request_id
      )
      AND NOT EXISTS (SELECT 1 FROM public.image_analysis_requests a WHERE a.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.image_generations g WHERE g.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.video_generations g WHERE g.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.audio_generations g WHERE g.request_id = r.request_id);

  IF v_expired_cents > 0 THEN
    IF v_reserved < v_expired_cents THEN
      RAISE EXCEPTION 'Wallet reserved balance is lower than its expired orphan reservations';
    END IF;

    UPDATE public.openrouter_credit_reservations r
      SET status = 'released', updated_at = now()
      WHERE r.user_id = p_user_id
        AND r.status = 'reserved'
        AND r.created_at < now() - interval '10 minutes'
        AND NOT EXISTS (
          SELECT 1 FROM public.usage_records u
          WHERE u.provider = 'openrouter' AND u.request_id = r.request_id
        )
        AND NOT EXISTS (SELECT 1 FROM public.image_analysis_requests a WHERE a.request_id = r.request_id)
      AND NOT EXISTS (SELECT 1 FROM public.image_generations g WHERE g.request_id = r.request_id)
        AND NOT EXISTS (SELECT 1 FROM public.video_generations g WHERE g.request_id = r.request_id)
        AND NOT EXISTS (SELECT 1 FROM public.audio_generations g WHERE g.request_id = r.request_id);
    GET DIAGNOSTICS v_expired_count = ROW_COUNT;

    UPDATE public.wallets
      SET balance = v_balance + v_expired_cents,
          reserved = v_reserved - v_expired_cents,
          updated_date = now()
      WHERE id = v_wallet_id;
    v_balance := v_balance + v_expired_cents;
    v_reserved := v_reserved - v_expired_cents;
  END IF;

  SELECT user_id, reserved_cents, status
    INTO v_existing_user_id, v_existing_amount, v_existing_status
    FROM public.openrouter_credit_reservations
    WHERE request_id = p_request_id
    FOR UPDATE;

  IF FOUND THEN
    IF v_existing_user_id IS DISTINCT FROM p_user_id THEN
      RAISE EXCEPTION 'OpenRouter request ID is already assigned to another user';
    END IF;
    IF v_existing_status = 'reserved' AND v_existing_amount = p_reserved_cents THEN
      RETURN jsonb_build_object(
        'reserved', true,
        'already_reserved', true,
        'balance_cents', v_balance,
        'expired_reservations_released_count', v_expired_count,
        'expired_reservations_released_cents', v_expired_cents
      );
    END IF;
    RETURN jsonb_build_object(
      'reserved', false,
      'reason', 'request_id_already_used',
      'balance_cents', v_balance,
      'expired_reservations_released_count', v_expired_count,
      'expired_reservations_released_cents', v_expired_cents
    );
  END IF;

  IF v_balance < p_reserved_cents THEN
    RETURN jsonb_build_object(
      'reserved', false,
      'reason', 'insufficient_balance',
      'balance_cents', v_balance,
      'expired_reservations_released_count', v_expired_count,
      'expired_reservations_released_cents', v_expired_cents
    );
  END IF;

  UPDATE public.wallets
    SET balance = v_balance - p_reserved_cents,
        reserved = v_reserved + p_reserved_cents,
        updated_date = now()
    WHERE id = v_wallet_id;

  INSERT INTO public.openrouter_credit_reservations(request_id, user_id, reserved_cents, status)
    VALUES (p_request_id, p_user_id, p_reserved_cents, 'reserved');

  RETURN jsonb_build_object(
    'reserved', true,
    'already_reserved', false,
    'balance_cents', v_balance - p_reserved_cents,
    'reserved_cents', v_reserved + p_reserved_cents,
    'expired_reservations_released_count', v_expired_count,
    'expired_reservations_released_cents', v_expired_cents
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.reconcile_stale_openrouter_reservations(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_stale_openrouter_reservations(text) TO service_role;
REVOKE ALL ON FUNCTION public.reserve_openrouter_credits(text, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_openrouter_credits(text, text, numeric) TO service_role;
REVOKE ALL ON FUNCTION public.release_openrouter_credits(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_openrouter_credits(text, text) TO service_role;
