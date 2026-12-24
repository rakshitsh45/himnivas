-- ============================================================================
-- HimNivas Cashfree Payment Gateway Integration Migration
-- Migration: 20261224000002_cashfree_payment_gateway.sql
-- ============================================================================

-- 1. Platform settings: track active payment gateway & Cashfree environment mode
alter table public.platform_settings
  add column if not exists payment_gateway text not null default 'cashfree'
    check (payment_gateway in ('cashfree', 'razorpay')),
  add column if not exists cashfree_mode text not null default 'sandbox'
    check (cashfree_mode in ('sandbox', 'production'));

update public.platform_settings
set payment_gateway = 'cashfree',
    cashfree_mode = coalesce(nullif(trim(cashfree_mode), ''), 'sandbox'),
    updated_at = now()
where id = 'default';

-- 2. Payment orders: store gateway & Cashfree payment_session_id cleanly
alter table public.payment_orders
  add column if not exists gateway text not null default 'cashfree',
  add column if not exists payment_session_id text not null default '';

update public.payment_orders
set gateway = 'razorpay'
where coalesce(razorpay_order_id, '') like 'order_%';

-- 3. Expand gateway check constraint on payment_transactions to support Cashfree
alter table public.payment_transactions
  drop constraint if exists payment_transactions_gateway_check;

alter table public.payment_transactions
  add constraint payment_transactions_gateway_check
  check (gateway in ('cashfree', 'razorpay', 'upi', 'free', 'admin'));

-- 4. Expand listing_payments.plan_type check constraint for all SaaS packages
alter table public.listing_payments
  drop constraint if exists listing_payments_plan_type_check;

alter table public.listing_payments
  add constraint listing_payments_plan_type_check
  check (plan_type in (
    'monthly', 'six_months', 'annual',
    'basic_business', 'professional', 'business_plus',
    'free', 'enterprise',
    'initial_99', 'renewal_69', 'one_time_99', 'monthly_69', 'coupon_free_2m'
  ));

-- 5. Update get_public_pricing_catalog to expose safe public gateway metadata
create or replace function public.get_public_pricing_catalog(
  p_phone text default '',
  p_session_token text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_cfg public.platform_settings%rowtype;
  v_coupon public.coupons%rowtype;
  v_plans jsonb := '[]'::jsonb;
  v_session_valid boolean := false;
  v_founder boolean := false;
  v_active_reservations integer := 0;
  v_already_redeemed boolean := false;
  v_offer_ended boolean := false;
  v_remaining_slots integer := 0;
  v_slot_usage jsonb := null;
begin
  perform public.release_expired_coupon_reservations('HIM25');

  select * into v_cfg from public.platform_settings where id = 'default';
  select * into v_coupon from public.coupons where code = 'HIM25';

  v_session_valid := public.verify_user_session(v_clean, p_session_token);
  v_founder := public.verify_admin_session(v_clean, p_session_token);

  if v_session_valid then
    v_slot_usage := public.get_owner_property_slot_usage(v_clean);
    if v_coupon.code is not null then
      select exists (
        select 1 from public.coupon_redemptions
        where coupon_code = 'HIM25' and owner_phone = v_clean
      ) into v_already_redeemed;
    end if;
  end if;

  if v_coupon.code is not null then
    select count(*) into v_active_reservations
    from public.coupon_reservations
    where coupon_code = 'HIM25'
      and status = 'reserved'
      and expires_at > now();

    v_offer_ended := (v_coupon.used_count >= v_coupon.max_uses)
      or (v_coupon.auto_deactivated_at is not null and not v_coupon.is_active);
    v_remaining_slots := greatest(0, v_coupon.max_uses - v_coupon.used_count);
  else
    v_offer_ended := true;
    v_remaining_slots := 0;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'planCode', p.plan_code,
    'name', p.name,
    'category', p.category,
    'originalPricePaise', p.original_price_paise,
    'sellingPricePaise', p.selling_price_paise,
    'originalPriceInr', round(p.original_price_paise / 100.0, 2),
    'sellingPriceInr', round(p.selling_price_paise / 100.0, 2),
    'him25PricePaise', case when p.coupon_eligible then (p.selling_price_paise * coalesce(v_coupon.discount_percent, 50)) / 100 else p.selling_price_paise end,
    'him25PriceInr', case when p.coupon_eligible then round(((p.selling_price_paise * coalesce(v_coupon.discount_percent, 50)) / 100) / 100.0, 2) else round(p.selling_price_paise / 100.0, 2) end,
    'durationDays', p.duration_days,
    'propertyLimit', case when p.id = 'free' then coalesce(v_cfg.free_plan_property_limit, p.property_limit) else p.property_limit end,
    'couponEligible', p.coupon_eligible,
    'badgeText', p.badge_text,
    'discountBadgeText', p.discount_badge_text,
    'features', p.features,
    'sortOrder', p.sort_order
  ) order by p.sort_order asc), '[]'::jsonb)
  into v_plans
  from public.subscription_plans p
  where p.is_public = true
    and p.is_active = true
    and (p.id <> 'free' or coalesce(v_cfg.free_plan_enabled, true));

  return jsonb_build_object(
    'ok', true,
    'sessionValid', v_session_valid,
    'isFounder', v_founder,
    'paymentGateway', coalesce(v_cfg.payment_gateway, 'cashfree'),
    'cashfreeMode', coalesce(v_cfg.cashfree_mode, 'sandbox'),
    'razorpayKeyId', coalesce(v_cfg.razorpay_key_id, ''),
    'freePlanEnabled', coalesce(v_cfg.free_plan_enabled, true),
    'freePlanPropertyLimit', coalesce(v_cfg.free_plan_property_limit, 1),
    'plans', v_plans,
    'campaign', jsonb_build_object(
      'code', coalesce(v_coupon.code, 'HIM25'),
      'discountPercent', coalesce(v_coupon.discount_percent, 50),
      'maxUses', coalesce(v_coupon.max_uses, 25),
      'usedCount', coalesce(v_coupon.used_count, 0),
      'remainingSlots', v_remaining_slots,
      'activeReservations', v_active_reservations,
      'isActive', coalesce(v_coupon.is_active, false) and not coalesce(v_coupon.manual_paused, false) and not v_offer_ended,
      'manualPaused', coalesce(v_coupon.manual_paused, false),
      'bannerEnabled', coalesce(v_coupon.banner_enabled, true),
      'offerEnded', v_offer_ended,
      'alreadyRedeemedByOwner', v_already_redeemed
    ),
    'ownerSlotUsage', v_slot_usage
  );
end;
$$;

-- 6. Gateway-agnostic order attachment RPC (SERVICE ROLE ONLY)
create or replace function public.internal_attach_gateway_order(
  p_payment_order_id uuid,
  p_gateway_order_id text,
  p_payment_session_id text default '',
  p_gateway text default 'cashfree'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.payment_orders%rowtype;
  v_gw text := case when lower(trim(coalesce(p_gateway, ''))) in ('cashfree', 'razorpay') then lower(trim(p_gateway)) else 'cashfree' end;
begin
  update public.payment_orders
  set razorpay_order_id = trim(p_gateway_order_id),
      payment_session_id = coalesce(nullif(trim(p_payment_session_id), ''), payment_session_id),
      gateway = v_gw,
      updated_at = now()
  where id = p_payment_order_id
  returning * into v_order;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Payment order not found.');
  end if;

  if v_order.reservation_id is not null then
    update public.coupon_reservations
    set razorpay_order_id = trim(p_gateway_order_id),
        updated_at = now()
    where id = v_order.reservation_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'gateway', v_order.gateway,
    'orderId', v_order.razorpay_order_id,
    'paymentSessionId', v_order.payment_session_id
  );
end;
$$;

revoke all on function public.internal_attach_gateway_order(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.internal_attach_gateway_order(uuid, text, text, text) to service_role;

-- 7. Update internal_fail_subscription_payment to record actual gateway & match order_receipt
create or replace function public.internal_fail_subscription_payment(
  p_razorpay_order_id text,
  p_payment_id text default '',
  p_reason text default '',
  p_new_status text default 'failed',
  p_payment_order_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.payment_orders%rowtype;
  v_gw text := 'cashfree';
  v_next_status text := case when p_new_status in ('failed', 'cancelled', 'expired') then p_new_status else 'failed' end;
begin
  select * into v_order
  from public.payment_orders
  where (p_payment_order_id is not null and id = p_payment_order_id)
     or (trim(coalesce(p_razorpay_order_id, '')) <> '' and (razorpay_order_id = trim(p_razorpay_order_id) or order_receipt = trim(p_razorpay_order_id)))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Payment order not found.');
  end if;

  if v_order.status = 'paid' then
    return jsonb_build_object('ok', true, 'ignored', true, 'reason', 'Order already paid.');
  end if;

  v_gw := coalesce(nullif(trim(v_order.gateway), ''), 'cashfree');

  update public.payment_orders
  set status = v_next_status,
      updated_at = now()
  where id = v_order.id;

  if trim(coalesce(p_payment_id, '')) <> '' then
    insert into public.payment_transactions (
      payment_order_id, owner_phone, gateway, razorpay_order_id, razorpay_payment_id,
      amount_paise, currency, status, verification_source, failure_reason
    ) values (
      v_order.id, v_order.owner_phone, v_gw, coalesce(nullif(v_order.razorpay_order_id, ''), v_order.order_receipt), trim(p_payment_id),
      v_order.final_amount_paise, v_order.currency, 'failed', v_next_status, left(trim(coalesce(p_reason, 'Payment failed')), 300)
    )
    on conflict (razorpay_payment_id) do nothing;
  end if;

  if v_order.reservation_id is not null then
    update public.coupon_reservations
    set status = case when v_next_status = 'expired' then 'expired' else 'released' end,
        released_reason = left(coalesce(nullif(trim(p_reason), ''), 'Checkout ' || v_next_status), 240),
        updated_at = now()
    where id = v_order.reservation_id
      and status = 'reserved';
  end if;

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (
    v_order.owner_phone, 'system', 'payment_order_' || v_next_status, 'payment_order', v_order.id::text,
    jsonb_build_object('gateway', v_gw, 'reason', p_reason, 'releasedReservationId', v_order.reservation_id)
  );

  return jsonb_build_object('ok', true, 'releasedReservation', v_order.reservation_id is not null);
end;
$$;

revoke all on function public.internal_fail_subscription_payment(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.internal_fail_subscription_payment(text, text, text, text, uuid) to service_role;

-- 8. Update internal_finalize_subscription_payment to record Cashfree / Razorpay dynamically
create or replace function public.internal_finalize_subscription_payment(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_signature text default '',
  p_amount_paise integer default null,
  p_currency text default 'INR',
  p_source text default 'checkout',
  p_raw_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.payment_orders%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_coupon public.coupons%rowtype;
  v_sub_id uuid;
  v_txn_id uuid;
  v_existing_sub public.owner_subscriptions%rowtype;
  v_listing public.listings%rowtype;
  v_sub_status text := 'paid_pending_approval';
  v_new_used integer := 0;
  v_auto_deactivated boolean := false;
  v_gw text := 'cashfree';
  v_ext_order_id text := '';
begin
  select * into v_order
  from public.payment_orders
  where razorpay_order_id = trim(coalesce(p_razorpay_order_id, ''))
     or order_receipt = trim(coalesce(p_razorpay_order_id, ''))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'Payment order record not found.');
  end if;

  v_gw := coalesce(nullif(trim(v_order.gateway), ''), 'cashfree');
  v_ext_order_id := coalesce(nullif(v_order.razorpay_order_id, ''), v_order.order_receipt);

  if v_order.status = 'paid' and v_order.subscription_id is not null then
    select * into v_existing_sub from public.owner_subscriptions where id = v_order.subscription_id;
    return jsonb_build_object(
      'ok', true,
      'alreadyVerified', true,
      'gateway', v_gw,
      'paymentOrderId', v_order.id,
      'subscriptionId', v_order.subscription_id,
      'subscriptionStatus', coalesce(v_existing_sub.status, 'paid_pending_approval'),
      'planCode', v_order.plan_id,
      'propertyLimit', coalesce(v_existing_sub.property_limit, 1),
      'listingId', v_order.listing_id
    );
  end if;

  if p_amount_paise is not null and p_amount_paise <> v_order.final_amount_paise then
    insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
    values (
      v_order.owner_phone, 'system', 'amount_mismatch_blocked', 'payment_order', v_order.id::text,
      jsonb_build_object('gateway', v_gw, 'expectedPaise', v_order.final_amount_paise, 'receivedPaise', p_amount_paise)
    );
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'Payment amount mismatch detected.');
  end if;

  if upper(trim(coalesce(p_currency, 'INR'))) <> upper(v_order.currency) then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'Currency mismatch detected.');
  end if;

  select * into v_plan from public.subscription_plans where id = v_order.plan_id;

  if trim(coalesce(v_order.coupon_code, '')) <> '' then
    select * into v_coupon from public.coupons where code = v_order.coupon_code for update;
    if not found then
      return jsonb_build_object('ok', false, 'status', 400, 'error', 'Coupon configuration missing.');
    end if;

    if exists (select 1 from public.coupon_redemptions where coupon_code = v_order.coupon_code and owner_phone = v_order.owner_phone) then
      return jsonb_build_object('ok', false, 'status', 409, 'error', 'Coupon has already been redeemed by this owner.');
    end if;

    if v_coupon.used_count >= v_coupon.max_uses then
      return jsonb_build_object('ok', false, 'status', 409, 'error', 'All launch coupon offers were claimed before completion.');
    end if;

    update public.coupon_reservations
    set status = 'finalized',
        finalized_at = now(),
        updated_at = now()
    where id = v_order.reservation_id;

    v_new_used := v_coupon.used_count + 1;
    v_auto_deactivated := (v_new_used >= v_coupon.max_uses);

    update public.coupons
    set used_count = v_new_used,
        is_active = case when v_auto_deactivated then false else is_active end,
        auto_deactivated_at = case when v_auto_deactivated then now() else auto_deactivated_at end,
        updated_at = now()
    where code = v_order.coupon_code;
  end if;

  v_sub_id := gen_random_uuid();
  insert into public.owner_subscriptions (
    id, owner_phone, owner_id, plan_id, plan_code, listing_id, status,
    property_limit, duration_days, regular_price_paise, discount_paise,
    amount_paid_paise, coupon_code, payment_order_id, payment_ref
  ) values (
    v_sub_id, v_order.owner_phone, v_order.owner_id, v_plan.id, v_plan.plan_code,
    v_order.listing_id, v_sub_status,
    v_plan.property_limit, v_plan.duration_days, v_order.regular_price_paise, v_order.coupon_discount_paise,
    v_order.final_amount_paise, v_order.coupon_code, v_order.id, trim(p_razorpay_payment_id)
  );

  if trim(coalesce(v_order.coupon_code, '')) <> '' then
    insert into public.coupon_redemptions (
      coupon_code, owner_phone, listing_id, payment_order_id, subscription_id,
      reservation_id, plan_code, regular_price_paise, discount_paise, final_amount_paise
    ) values (
      v_order.coupon_code, v_order.owner_phone, v_order.listing_id, v_order.id, v_sub_id,
      v_order.reservation_id, v_plan.id, v_order.regular_price_paise, v_order.coupon_discount_paise, v_order.final_amount_paise
    );
  end if;

  insert into public.payment_transactions (
    payment_order_id, subscription_id, owner_phone, gateway, razorpay_order_id,
    razorpay_payment_id, razorpay_signature, amount_paise, currency, status,
    verification_source, raw_payload, verified_at
  ) values (
    v_order.id, v_sub_id, v_order.owner_phone, v_gw, v_ext_order_id,
    trim(p_razorpay_payment_id), trim(coalesce(p_signature, '')),
    v_order.final_amount_paise, v_order.currency, 'verified',
    coalesce(nullif(trim(p_source), ''), 'checkout'), coalesce(p_raw_payload, '{}'::jsonb), now()
  )
  on conflict (razorpay_payment_id) do update set
    subscription_id = coalesce(public.payment_transactions.subscription_id, v_sub_id),
    status = 'verified',
    verified_at = coalesce(public.payment_transactions.verified_at, now())
  returning id into v_txn_id;

  update public.payment_orders
  set status = 'paid',
      subscription_id = v_sub_id,
      updated_at = now()
  where id = v_order.id;

  if v_order.listing_id is not null then
    select * into v_listing from public.listings where id = v_order.listing_id for update;
    if found then
      update public.listings
      set status = case when v_listing.status in ('draft', 'inactive', 'rejected') then 'pending' else v_listing.status end,
          subscription_id = v_sub_id,
          subscription_status = 'paid_pending_approval',
          listing_plan = v_plan.id,
          payment_status = 'paid',
          coupon_used = v_order.coupon_code,
          updated_at = now()
      where id = v_listing.id;

      insert into public.listing_payments (
        id, listing_id, property_code, listing_title, owner_phone, plan_type,
        amount_inr, coupon_code, payment_method, payment_ref, razorpay_order_id,
        razorpay_signature, payment_status, verified_at, verified_by
      ) values (
        'sub-' || replace(v_txn_id::text, '-', ''), v_listing.id, coalesce(v_listing.property_code, ''),
        coalesce(v_listing.title, v_plan.name), v_order.owner_phone, v_plan.id,
        round(v_order.final_amount_paise / 100.0)::integer, v_order.coupon_code, v_gw,
        trim(p_razorpay_payment_id), v_ext_order_id, trim(coalesce(p_signature, '')),
        'paid', now(), v_gw || '_' || coalesce(nullif(trim(p_source), ''), 'checkout')
      )
      on conflict (id) do nothing;
    end if;
  end if;

  if v_auto_deactivated then
    insert into public.notifications (recipient_phone, role_scope, type, title, message)
    select phone, 'admin', 'campaign_ended', 'HIM25 Launch Offer Completed (25/25)',
      'All 25 HIM25 launch coupon redemptions have completed and the campaign automatically ended.'
    from public.users where is_admin = true;
  end if;

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (
    v_order.owner_phone, coalesce(nullif(trim(p_source), ''), 'checkout'), 'payment_verified_and_subscription_created',
    'subscription', v_sub_id::text,
    jsonb_build_object('gateway', v_gw, 'plan', v_plan.id, 'coupon', v_order.coupon_code, 'amountPaise', v_order.final_amount_paise, 'autoDeactivatedCoupon', v_auto_deactivated)
  );

  return jsonb_build_object(
    'ok', true,
    'alreadyVerified', false,
    'gateway', v_gw,
    'paymentOrderId', v_order.id,
    'subscriptionId', v_sub_id,
    'subscriptionStatus', v_sub_status,
    'planCode', v_plan.id,
    'planName', v_plan.name,
    'propertyLimit', v_plan.property_limit,
    'listingId', v_order.listing_id,
    'couponDeactivated', v_auto_deactivated
  );
end;
$$;

revoke all on function public.internal_finalize_subscription_payment(text, text, text, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.internal_finalize_subscription_payment(text, text, text, integer, text, text, jsonb) to service_role;
