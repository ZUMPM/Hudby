-- Reject OpenRouter settlements that claim token/provider usage but bill the user zero.
-- This protects the wallet even if a caller-side price resolver regresses.
-- Apply the same integrity rule to every OpenRouter usage writer, including
-- the dedicated Image and Video settlement RPCs.
CREATE OR REPLACE FUNCTION public.enforce_openrouter_usage_charge_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_provider_cost numeric := coalesce(NEW.provider_cost_cents, 0);
  v_customer_charge numeric := coalesce(NEW.customer_charge_cents, 0);
  v_total_tokens numeric := coalesce(NEW.total_tokens, 0);
BEGIN
  IF lower(coalesce(NEW.provider, '')) = 'openrouter' THEN
    IF v_provider_cost > 0 AND v_customer_charge <= 0 THEN
      RAISE EXCEPTION 'OpenRouter provider usage cannot be recorded with a zero customer charge';
    END IF;
    IF v_total_tokens > 0 AND v_provider_cost <= 0 THEN
      RAISE EXCEPTION 'OpenRouter token usage cannot be recorded with zero provider cost';
    END IF;
    IF lower(coalesce(NEW.status, '')) = 'success'
       AND lower(coalesce(NEW.source, '')) IN ('image', 'video', 'voice_audio', 'image_analysis')
       AND v_provider_cost <= 0 THEN
      RAISE EXCEPTION 'A successful OpenRouter Studio generation requires verified positive provider cost';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS enforce_openrouter_usage_charge_integrity ON public.usage_records;
CREATE TRIGGER enforce_openrouter_usage_charge_integrity
BEFORE INSERT OR UPDATE OF provider, provider_cost_cents, customer_charge_cents, total_tokens, source, status
ON public.usage_records
FOR EACH ROW EXECUTE FUNCTION public.enforce_openrouter_usage_charge_integrity();

CREATE OR REPLACE FUNCTION public.settle_openrouter_usage(
 p_user_id text, p_request_id text, p_reserved_cents numeric,
 p_customer_charge_cents numeric, p_provider_cost_cents numeric,
 p_source text, p_model text, p_actual_model text,
 p_input_tokens numeric, p_output_tokens numeric, p_total_tokens numeric,
 p_latency_ms numeric, p_generation_id text, p_provider_cost_estimated boolean,
 p_description text, p_cache_miss_tokens numeric, p_cache_hit_tokens numeric,
 p_completion_tokens numeric
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
 v_wallet_id text; v_balance numeric; v_reserved numeric; v_total_spent numeric; v_new_balance numeric;
 v_usage_record_id text; v_existing_user_id text; v_existing_charge numeric; v_existing_provider_cost numeric;
 v_reservation_user_id text; v_reservation_amount numeric; v_reservation_status text; v_has_reservation boolean:=false;
BEGIN
 IF nullif(btrim(p_user_id),'') IS NULL OR nullif(btrim(p_request_id),'') IS NULL THEN RAISE EXCEPTION 'OpenRouter settlement requires user_id and request_id'; END IF;
 IF p_reserved_cents IS NULL OR p_reserved_cents<=0 OR p_customer_charge_cents IS NULL OR p_customer_charge_cents<0 OR p_provider_cost_cents IS NULL OR p_provider_cost_cents<0 THEN RAISE EXCEPTION 'OpenRouter settlement amounts are invalid'; END IF;
 IF p_provider_cost_cents>0 AND p_customer_charge_cents<=0 THEN RAISE EXCEPTION 'OpenRouter provider cost cannot settle as a zero-charge customer generation'; END IF;
 IF coalesce(p_total_tokens,0)>0 AND p_provider_cost_cents<=0 THEN RAISE EXCEPTION 'OpenRouter token usage cannot settle at zero provider cost'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id,0));
 SELECT id,coalesce(balance,0),coalesce(reserved,0),coalesce(total_spent,0) INTO v_wallet_id,v_balance,v_reserved,v_total_spent FROM public.wallets WHERE user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'OpenRouter wallet was not found'; END IF;
 SELECT id,user_id,coalesce(customer_charge_cents,0),coalesce(provider_cost_cents,0) INTO v_usage_record_id,v_existing_user_id,v_existing_charge,v_existing_provider_cost FROM public.usage_records WHERE provider='openrouter' AND request_id=p_request_id;
 IF FOUND THEN
  IF v_existing_user_id IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'OpenRouter settlement request ID is already assigned to another user'; END IF;
  RETURN jsonb_build_object('usage_record_id',v_usage_record_id,'balance_cents',v_balance,'customer_charge_cents',v_existing_charge,'provider_cost_cents',v_existing_provider_cost,'already_settled',true);
 END IF;
 SELECT user_id,reserved_cents,status INTO v_reservation_user_id,v_reservation_amount,v_reservation_status FROM public.openrouter_credit_reservations WHERE request_id=p_request_id FOR UPDATE;
 v_has_reservation:=FOUND;
 IF NOT v_has_reservation THEN RAISE EXCEPTION 'OpenRouter request reservation was not found'; END IF;
 IF v_has_reservation THEN
  IF v_reservation_user_id IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'OpenRouter reservation belongs to another user'; END IF;
  IF v_reservation_status<>'reserved' THEN RAISE EXCEPTION 'OpenRouter reservation has already been released or settled'; END IF;
  IF v_reservation_amount IS DISTINCT FROM p_reserved_cents THEN RAISE EXCEPTION 'OpenRouter settlement reservation amount does not match its request'; END IF;
 END IF;
 IF v_reserved<p_reserved_cents THEN RAISE EXCEPTION 'OpenRouter reservation is missing or has already been consumed'; END IF;
 IF v_balance<greatest(0,p_customer_charge_cents-p_reserved_cents) THEN RAISE EXCEPTION 'OpenRouter actual charge exceeds the reserved amount and available wallet balance'; END IF;
 v_new_balance:=v_balance+p_reserved_cents-p_customer_charge_cents;
 UPDATE public.wallets SET balance=v_new_balance,reserved=v_reserved-p_reserved_cents,total_spent=v_total_spent+p_customer_charge_cents,updated_date=now() WHERE id=v_wallet_id;
 INSERT INTO public.usage_records(user_id,source,model,provider,input_tokens,output_tokens,total_tokens,provider_cost_cents,customer_charge_cents,status,request_id,latency_ms)
 VALUES(p_user_id,p_source,p_model,'openrouter',p_input_tokens,p_output_tokens,p_total_tokens,p_provider_cost_cents,p_customer_charge_cents,'success',p_request_id,p_latency_ms) RETURNING id INTO v_usage_record_id;
 INSERT INTO public.transactions(user_id,usage_record_id,reference,amount,metadata,provider,balance_after,description,type,status)
 VALUES(p_user_id,v_usage_record_id,p_request_id,-p_customer_charge_cents,
  jsonb_build_object('model',p_model,'actual_model',p_actual_model,'cache_miss_tokens',p_cache_miss_tokens,'cache_hit_tokens',p_cache_hit_tokens,'completion_tokens',p_completion_tokens,'provider_cost_estimated',coalesce(p_provider_cost_estimated,false),'openrouter_generation_id',p_generation_id,'settlement_request_id',p_request_id),
  'openrouter',v_new_balance,p_description,'usage_deduction','completed');
 IF v_has_reservation THEN
  UPDATE public.openrouter_credit_reservations SET status='settled',updated_at=now() WHERE request_id=p_request_id AND status='reserved';
  IF NOT FOUND THEN RAISE EXCEPTION 'OpenRouter request reservation could not be marked settled'; END IF;
 END IF;
 RETURN jsonb_build_object('usage_record_id',v_usage_record_id,'balance_cents',v_new_balance,'customer_charge_cents',p_customer_charge_cents,'provider_cost_cents',p_provider_cost_cents,'already_settled',false);
END; $function$;
REVOKE ALL ON FUNCTION public.settle_openrouter_usage(text, text, numeric, numeric, numeric, text, text, text, numeric, numeric, numeric, numeric, text, boolean, text, numeric, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_openrouter_usage(text, text, numeric, numeric, numeric, text, text, text, numeric, numeric, numeric, numeric, text, boolean, text, numeric, numeric, numeric) TO service_role;
REVOKE ALL ON FUNCTION public.settle_openrouter_image_usage(text, text, numeric, numeric, numeric, text, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_openrouter_image_usage(text, text, numeric, numeric, numeric, text, text, numeric) TO service_role;
REVOKE ALL ON FUNCTION public.settle_openrouter_video_usage(text, text, numeric, numeric, numeric, text, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_openrouter_video_usage(text, text, numeric, numeric, numeric, text, text, numeric) TO service_role;
REVOKE ALL ON FUNCTION public.settle_openrouter_audio_usage(text, text, numeric, numeric, numeric, text, text, numeric, numeric, numeric, numeric, text, boolean, text, numeric, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_openrouter_audio_usage(text, text, numeric, numeric, numeric, text, text, numeric, numeric, numeric, numeric, text, boolean, text, numeric, numeric, numeric) TO service_role;
