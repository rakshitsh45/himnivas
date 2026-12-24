-- ============================================================================
-- Automatic plan activation
-- A verified payment now activates the package by itself: slots, validity and
-- plan features start immediately and the paid property goes live.
--
-- Still reviewed by an admin: Free Listing submissions, properties an admin
-- rejected earlier, incomplete properties, and manual UPI payments (the UTR has
-- to be checked by a person).
--
-- To hold paid properties for review again, without touching the code:
--   update public.platform_settings set auto_publish_paid_listings = false where id = 'default';
--
-- Requires 20261224000001 and 20261224000002. Safe to run more than once.
-- ============================================================================

begin;

alter table public.platform_settings
  add column if not exists auto_publish_paid_listings boolean not null default true;

-- 1. What each package unlocks beyond slots and validity
create or replace function public.plan_entitlements(p_plan_code text)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'performanceLevel', case p_plan_code
      when 'business_plus' then 'advanced'
      when 'enterprise' then 'advanced'
      when 'professional' then 'overview'
      else 'basic' end,
    'prioritySupport', coalesce(p_plan_code in ('professional', 'business_plus', 'enterprise'), false)
  );
$$;

-- Properties holding a slot in one subscription
create or replace function public.internal_subscription_used_slots(p_subscription_id uuid, p_except_listing text default null)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::integer
  from public.listings l
  where l.subscription_id = p_subscription_id
    and l.status in ('pending', 'approved')
    and (p_except_listing is null or l.id <> p_except_listing);
$$;

-- 2. Slot usage: every paid package counts, not only the biggest one
create or replace function public.get_owner_property_slot_usage(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_sub public.owner_subscriptions%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_cfg public.platform_settings%rowtype;
  v_used integer := 0;
  v_limit integer := 0;
  v_remaining integer := 0;
  v_has_active boolean := false;
  v_free_enabled boolean;
begin
  select * into v_cfg from public.platform_settings where id = 'default';
  v_free_enabled := coalesce(v_cfg.free_plan_enabled, true);

  -- Main package shown to the owner: active first, then the largest
  select * into v_sub
  from public.owner_subscriptions
  where owner_phone = v_clean
    and plan_code <> 'free'
    and status in ('active', 'paid_pending_approval')
    and (expires_at is null or expires_at > now())
  order by (status = 'active') desc, property_limit desc, expires_at desc nulls last
  limit 1;

  if found then
    v_has_active := (v_sub.status = 'active');
    select
      coalesce(sum(s.property_limit), 0),
      coalesce(sum(s.used), 0),
      coalesce(sum(greatest(0, s.property_limit - s.used)), 0)
    into v_limit, v_used, v_remaining
    from (
      select os.property_limit, public.internal_subscription_used_slots(os.id) as used
      from public.owner_subscriptions os
      where os.owner_phone = v_clean
        and os.plan_code <> 'free'
        and os.status in ('active', 'paid_pending_approval')
        and (os.expires_at is null or os.expires_at > now())
    ) s;
  else
    v_limit := case when v_free_enabled then coalesce(v_cfg.free_plan_property_limit, 1) else 0 end;
    select count(*) into v_used
    from public.listings l
    where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
      and l.status in ('pending', 'approved');
    v_remaining := greatest(0, v_limit - v_used);

    select * into v_sub
    from public.owner_subscriptions
    where owner_phone = v_clean and plan_code = 'free' and status in ('active', 'pending')
    order by created_at desc
    limit 1;
  end if;

  select * into v_plan from public.subscription_plans where id = coalesce(v_sub.plan_id, 'free');

  return jsonb_build_object(
    'ownerPhone', v_clean,
    'hasActiveSubscription', v_has_active,
    'subscriptionId', v_sub.id,
    'subscriptionStatus', coalesce(v_sub.status, 'none'),
    'planCode', coalesce(v_sub.plan_code, 'free'),
    'planName', case
      when v_sub.id is null and not v_free_enabled then 'No Active Plan'
      else coalesce(v_plan.name, 'Free Listing') end,
    'propertyLimit', v_limit,
    'usedSlots', v_used,
    'remainingSlots', v_remaining,
    'regularPricePaise', coalesce(v_sub.regular_price_paise, 0),
    'discountPaise', coalesce(v_sub.discount_paise, 0),
    'amountPaidPaise', coalesce(v_sub.amount_paid_paise, 0),
    'couponCode', coalesce(v_sub.coupon_code, ''),
    'paymentRef', coalesce(v_sub.payment_ref, ''),
    'activatedAt', v_sub.activated_at,
    'expiresAt', v_sub.expires_at,
    'daysRemaining', case
      when v_sub.expires_at is not null then greatest(0, ceil(extract(epoch from (v_sub.expires_at - now())) / 86400.0)::integer)
      else null
    end,
    'features', coalesce(v_plan.features, '[]'::jsonb),
    'entitlements', public.plan_entitlements(case when v_has_active then v_sub.plan_code else 'free' end)
  );
end;
$$;

-- 3. Properties that must still be looked at by an admin
create or replace function public.internal_listing_needs_review(p_listing_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_l public.listings%rowtype;
  v_last_action text;
begin
  select * into v_l from public.listings where id = p_listing_id;
  if not found or v_l.status in ('rejected', 'hidden') then
    return true;
  end if;

  -- An admin rejected it earlier and has not approved it since
  select action into v_last_action
  from public.subscription_audit_logs
  where entity_type = 'listing'
    and entity_id = p_listing_id
    and action in ('listing_rejected', 'listing_and_subscription_approved')
  order by id desc
  limit 1;
  if v_last_action = 'listing_rejected' then
    return true;
  end if;

  -- The form enforces these, but the API can be called without the form
  return length(trim(coalesce(v_l.title, ''))) < 3
    or v_l.title = 'Untitled Property Draft'
    or coalesce(v_l.rent, 0) <= 0
    or coalesce(v_l.state, '') = ''
    or not public.validate_indian_mobile(v_l.owner_phone);
end;
$$;

-- 4. Put one property on a subscription and publish it when allowed
create or replace function public.internal_attach_listing(p_listing_id text, p_subscription_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_l public.listings%rowtype;
  v_sub public.owner_subscriptions%rowtype;
  v_auto boolean;
  v_status text;
begin
  select * into v_l from public.listings where id = p_listing_id for update;
  if not found then
    return null;
  end if;
  select * into v_sub from public.owner_subscriptions where id = p_subscription_id;
  select coalesce(auto_publish_paid_listings, true) into v_auto from public.platform_settings where id = 'default';

  v_status := case
    when v_l.status in ('approved', 'hidden') then v_l.status
    when v_sub.status = 'active' and coalesce(v_auto, true)
      and not public.internal_listing_needs_review(v_l.id) then 'approved'
    else 'pending'
  end;

  update public.listings
  set status = v_status,
      subscription_id = v_sub.id,
      subscription_status = v_sub.status,
      listing_plan = v_sub.plan_code,
      plan_expires_at = v_sub.expires_at,
      payment_status = 'paid',
      coupon_used = case when v_sub.coupon_code <> '' then v_sub.coupon_code else coupon_used end,
      rejection_reason = '',
      verified_vacant_today = case when v_l.status = 'draft' then vacant_beds > 0 else verified_vacant_today end,
      last_verified_text = case
        when v_l.status <> 'draft' then last_verified_text
        when vacant_beds > 0 then 'Verified Vacant · Updated Today'
        else 'Waitlist / Full · Updated Today' end,
      updated_at = now()
  where id = v_l.id;

  update public.property_units
  set is_active = (v_status = 'approved'), updated_at = now()
  where listing_id = v_l.id;

  -- The free slot it came from is no longer in use
  if v_l.subscription_id is not null and v_l.subscription_id <> v_sub.id then
    update public.owner_subscriptions
    set status = 'cancelled', notes = 'Property moved to a paid package', updated_at = now()
    where id = v_l.subscription_id and plan_code = 'free' and status in ('pending', 'active');
  end if;

  if v_status = 'approved' and v_l.status <> 'approved' then
    insert into public.notifications (recipient_phone, role_scope, type, title, message, listing_id)
    select u.phone, 'admin', 'listing_auto_published', 'Paid property is live',
      format('"%s" (%s plan) was published automatically. Hide or reject it from the admin panel if something is wrong.', v_l.title, v_sub.plan_code),
      v_l.id
    from public.users u where u.is_admin = true;
  end if;

  return v_status;
end;
$$;

-- 5. Start a paid subscription, carrying over properties on renewal or upgrade
create or replace function public.internal_activate_subscription(p_subscription_id uuid, p_actor text default 'system')
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_new public.owner_subscriptions%rowtype;
  v_target public.owner_subscriptions%rowtype;
  v_order_type text := 'subscription';
  v_listing public.listings%rowtype;
  v_olds uuid[] := '{}'::uuid[];
  v_linked integer := 0;
  v_old_limit integer := 0;
  v_old_expiry timestamptz;
  v_base timestamptz;
  v_expiry timestamptz;
  v_plan_name text;
begin
  select * into v_new from public.owner_subscriptions where id = p_subscription_id for update;
  if not found then
    return null;
  end if;
  if v_new.status = 'active' then
    return v_new.expires_at;
  end if;

  -- One activation at a time per owner
  perform 1 from public.owner_subscriptions where owner_phone = v_new.owner_phone for update;

  select coalesce(order_type, 'subscription') into v_order_type
  from public.payment_orders where id = v_new.payment_order_id;
  v_order_type := coalesce(v_order_type, 'subscription');

  if v_new.listing_id is not null then
    select * into v_listing from public.listings where id = v_new.listing_id;
  end if;

  if v_order_type = 'renewal' then
    -- The package of the renewed property, else the owner's latest package of this kind
    select * into v_target
    from public.owner_subscriptions os
    where os.owner_phone = v_new.owner_phone
      and os.id <> v_new.id
      and os.plan_code <> 'free'
      and os.status in ('active', 'expired')
      and case when v_listing.id is not null then os.id = v_listing.subscription_id
               else os.plan_code = v_new.plan_code end
    order by (os.status = 'active') desc, os.expires_at desc nulls last
    limit 1;

    if found then
      select count(*) into v_linked
      from public.listings l
      where l.subscription_id = v_target.id
        and (l.status in ('pending', 'approved') or (l.status = 'inactive' and l.subscription_status = 'expired'));
      if v_linked <= v_new.property_limit then
        v_olds := array[v_target.id];
        v_base := v_target.expires_at;
      else
        v_base := v_listing.plan_expires_at;
      end if;
    elsif v_listing.id is not null then
      v_base := v_listing.plan_expires_at;
    else
      v_order_type := 'upgrade';
    end if;
  end if;

  if v_order_type = 'upgrade' then
    select array_agg(os.id), max(os.property_limit), max(os.expires_at)
    into v_olds, v_old_limit, v_old_expiry
    from public.owner_subscriptions os
    where os.owner_phone = v_new.owner_phone
      and os.id <> v_new.id
      and os.plan_code <> 'free'
      and os.status = 'active';

    -- Nothing active: pick up the package that ran out most recently
    if v_olds is null then
      select array[os.id], os.property_limit, null::timestamptz
      into v_olds, v_old_limit, v_old_expiry
      from public.owner_subscriptions os
      where os.owner_phone = v_new.owner_phone
        and os.id <> v_new.id
        and os.plan_code <> 'free'
        and os.status = 'expired'
      order by os.expires_at desc nulls last
      limit 1;
    end if;
    v_olds := coalesce(v_olds, '{}'::uuid[]);

    select count(*) into v_linked
    from public.listings l
    where l.subscription_id = any(v_olds)
      and (l.status in ('pending', 'approved') or (l.status = 'inactive' and l.subscription_status = 'expired'));

    if v_linked > v_new.property_limit or coalesce(v_old_limit, 0) > v_new.property_limit then
      -- Smaller package bought next to a bigger one: keep both
      v_olds := '{}'::uuid[];
      v_old_expiry := null;
    elsif v_old_limit = v_new.property_limit then
      v_base := v_old_expiry; -- same size, so it extends the validity
    end if;
  end if;

  v_expiry := greatest(coalesce(v_base, now()), now()) + make_interval(days => greatest(1, v_new.duration_days));
  if v_order_type = 'upgrade' and v_old_expiry is not null then
    v_expiry := greatest(v_expiry, v_old_expiry);
  end if;

  update public.owner_subscriptions
  set status = 'active',
      activated_at = now(),
      expires_at = v_expiry,
      approved_by = p_actor,
      approved_at = now(),
      rejection_reason = '',
      refund_status = 'none',
      updated_at = now()
  where id = v_new.id;

  if cardinality(v_olds) > 0 then
    update public.property_units pu
    set is_active = true, updated_at = now()
    from public.listings l
    where pu.listing_id = l.id
      and l.subscription_id = any(v_olds)
      and l.status = 'inactive' and l.subscription_status = 'expired';

    -- Properties that went offline only because the plan ran out come back
    update public.listings
    set subscription_id = v_new.id,
        status = case when status = 'inactive' and subscription_status = 'expired' then 'approved' else status end,
        subscription_status = 'active',
        listing_plan = v_new.plan_code,
        plan_expires_at = v_expiry,
        updated_at = now()
    where subscription_id = any(v_olds) and status <> 'draft';

    update public.owner_subscriptions
    set status = 'cancelled',
        notes = format('Replaced by %s (%s)', v_new.plan_code, v_order_type),
        updated_at = now()
    where id = any(v_olds);
  end if;

  -- Properties already submitted on this package while it was waiting
  update public.listings
  set subscription_status = 'active', plan_expires_at = v_expiry, updated_at = now()
  where subscription_id = v_new.id;

  select name into v_plan_name from public.subscription_plans where id = v_new.plan_id;
  insert into public.notifications (recipient_phone, role_scope, type, title, message)
  select u.phone, 'owner', 'plan_activated', format('%s plan is active', v_plan_name),
    format('Your plan covers up to %s %s until %s. All its features are switched on.',
      v_new.property_limit, case when v_new.property_limit = 1 then 'property' else 'properties' end,
      to_char(v_expiry at time zone 'Asia/Kolkata', 'DD Mon YYYY'))
  from public.users u where u.phone = v_new.owner_phone;

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (
    p_actor, case when p_actor = 'system' then 'system' else 'admin' end, 'subscription_activated', 'subscription', v_new.id::text,
    jsonb_build_object('orderType', v_order_type, 'expiresAt', v_expiry, 'replaced', to_jsonb(v_olds))
  );

  return v_expiry;
end;
$$;

-- 6. Finalize a verified payment and switch the package on in the same step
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
  v_listing_status text;
  v_expiry timestamptz;
  v_new_used integer := 0;
  v_auto_deactivated boolean := false;
  v_count_coupon boolean := false;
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
  select * into v_plan from public.subscription_plans where id = v_order.plan_id;

  if v_order.status in ('paid', 'refunded') and v_order.subscription_id is not null then
    select * into v_existing_sub from public.owner_subscriptions where id = v_order.subscription_id;
    select status into v_listing_status from public.listings where id = v_order.listing_id;
    return jsonb_build_object(
      'ok', true,
      'alreadyVerified', true,
      'gateway', v_gw,
      'paymentOrderId', v_order.id,
      'subscriptionId', v_order.subscription_id,
      'subscriptionStatus', coalesce(v_existing_sub.status, 'active'),
      'planCode', v_order.plan_id,
      'planName', v_plan.name,
      'propertyLimit', coalesce(v_existing_sub.property_limit, 1),
      'expiresAt', v_existing_sub.expires_at,
      'listingId', v_order.listing_id,
      'listingStatus', v_listing_status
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

  if trim(coalesce(v_order.coupon_code, '')) <> '' then
    select * into v_coupon from public.coupons where code = v_order.coupon_code for update;

    -- The money has already been taken, so the owner always gets the plan.
    -- A coupon that ran out meanwhile is logged instead of blocking them.
    v_count_coupon := v_coupon.code is not null
      and v_coupon.used_count < v_coupon.max_uses
      and not exists (
        select 1 from public.coupon_redemptions
        where coupon_code = v_order.coupon_code and owner_phone = v_order.owner_phone
      );

    update public.coupon_reservations
    set status = 'finalized', finalized_at = now(), updated_at = now()
    where id = v_order.reservation_id;

    if v_count_coupon then
      v_new_used := v_coupon.used_count + 1;
      v_auto_deactivated := (v_new_used >= v_coupon.max_uses);
      update public.coupons
      set used_count = v_new_used,
          is_active = case when v_auto_deactivated then false else is_active end,
          auto_deactivated_at = case when v_auto_deactivated then now() else auto_deactivated_at end,
          updated_at = now()
      where code = v_order.coupon_code;
    else
      insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
      values (
        v_order.owner_phone, 'system', 'coupon_honoured_after_limit', 'payment_order', v_order.id::text,
        jsonb_build_object('coupon', v_order.coupon_code, 'amountPaise', v_order.final_amount_paise)
      );
    end if;
  end if;

  v_sub_id := gen_random_uuid();
  insert into public.owner_subscriptions (
    id, owner_phone, owner_id, plan_id, plan_code, listing_id, status,
    property_limit, duration_days, regular_price_paise, discount_paise,
    amount_paid_paise, coupon_code, payment_order_id, payment_ref
  ) values (
    v_sub_id, v_order.owner_phone, v_order.owner_id, v_plan.id, v_plan.plan_code,
    v_order.listing_id, 'paid_pending_approval',
    v_plan.property_limit, v_plan.duration_days, v_order.regular_price_paise, v_order.coupon_discount_paise,
    v_order.final_amount_paise, v_order.coupon_code, v_order.id, trim(p_razorpay_payment_id)
  );

  if v_count_coupon then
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
  set status = 'paid', subscription_id = v_sub_id, updated_at = now()
  where id = v_order.id;

  v_expiry := public.internal_activate_subscription(v_sub_id);

  if v_order.listing_id is not null then
    select * into v_listing from public.listings where id = v_order.listing_id for update;
    if found then
      v_listing_status := public.internal_attach_listing(v_listing.id, v_sub_id);

      -- A manual UPI payment already has its row, waiting for verification
      update public.listing_payments
      set payment_status = 'paid', valid_until = v_expiry, verified_at = now(), verified_by = v_gw || '_' || p_source
      where razorpay_order_id = v_ext_order_id;

      if not found then
        insert into public.listing_payments (
          id, listing_id, property_code, listing_title, owner_phone, plan_type,
          amount_inr, coupon_code, payment_method, payment_ref, razorpay_order_id,
          razorpay_signature, payment_status, valid_until, verified_at, verified_by
        ) values (
          'sub-' || replace(v_txn_id::text, '-', ''), v_listing.id, coalesce(v_listing.property_code, ''),
          coalesce(v_listing.title, v_plan.name), v_order.owner_phone, v_plan.id,
          round(v_order.final_amount_paise / 100.0)::integer, v_order.coupon_code, v_gw,
          trim(p_razorpay_payment_id), v_ext_order_id, trim(coalesce(p_signature, '')),
          'paid', v_expiry, now(), v_gw || '_' || coalesce(nullif(trim(p_source), ''), 'checkout')
        )
        on conflict (id) do nothing;
      end if;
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
    'subscriptionStatus', 'active',
    'planCode', v_plan.id,
    'planName', v_plan.name,
    'propertyLimit', v_plan.property_limit,
    'expiresAt', v_expiry,
    'listingId', v_order.listing_id,
    'listingStatus', v_listing_status,
    'couponDeactivated', v_auto_deactivated
  );
end;
$$;

-- 7. Submit a draft on Free Listing, or on a free slot of a paid package
create or replace function public.owner_submit_property_on_plan(
  p_phone text,
  p_session_token text,
  p_listing_id text,
  p_plan_code text default 'free'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_plan_code text := lower(trim(coalesce(p_plan_code, 'free')));
  v_listing public.listings%rowtype;
  v_cfg public.platform_settings%rowtype;
  v_sub public.owner_subscriptions%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_usage jsonb;
  v_used integer := 0;
  v_limit integer := 0;
  v_sub_id uuid;
  v_status text;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login session required.');
  end if;

  -- One submission at a time per owner, so two tabs cannot share the last slot
  perform 1 from public.users where phone = v_clean for update;

  select * into v_cfg from public.platform_settings where id = 'default';
  select * into v_listing from public.listings where id = trim(coalesce(p_listing_id, '')) for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Property draft not found. Please save draft first.');
  end if;
  if not public.is_listing_owner(v_listing.created_by_phone, v_listing.owner_phone, v_clean) then
    return jsonb_build_object('ok', false, 'error', 'You do not own this property listing.');
  end if;
  if v_listing.status <> 'draft' then
    return jsonb_build_object('ok', false, 'error', 'This property has already been submitted.');
  end if;

  if v_plan_code = 'free' then
    if not coalesce(v_cfg.free_plan_enabled, true) then
      return jsonb_build_object('ok', false, 'error', 'Free Listing is currently disabled.');
    end if;
    select * into v_plan from public.subscription_plans where id = 'free';
    v_limit := coalesce(v_cfg.free_plan_property_limit, v_plan.property_limit, 1);
    select count(*) into v_used
    from public.listings l
    where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
      and l.status in ('pending', 'approved');

    if v_used >= v_limit then
      return jsonb_build_object('ok', false, 'error', format('Free listing limit reached (%s / %s properties used). Choose a paid plan to list more properties.', v_used, v_limit));
    end if;

    v_sub_id := gen_random_uuid();
    insert into public.owner_subscriptions (
      id, owner_phone, owner_id, plan_id, plan_code, listing_id, status,
      property_limit, duration_days, regular_price_paise, discount_paise, amount_paid_paise
    ) values (
      v_sub_id, v_clean, v_listing.owner_id, 'free', 'free', v_listing.id, 'pending',
      v_limit, coalesce(v_plan.duration_days, 30), 0, 0, 0
    );

    update public.listings
    set status = 'pending',
        listing_plan = 'free',
        subscription_id = v_sub_id,
        subscription_status = 'pending',
        payment_status = 'paid',
        rejection_reason = '',
        updated_at = now()
    where id = v_listing.id;

    return jsonb_build_object(
      'ok', true, 'id', v_listing.id, 'status', 'pending', 'planCode', 'free',
      'subscriptionId', v_sub_id, 'message', 'Free listing submitted for admin approval.'
    );
  end if;

  -- First paid package that still has room
  select os.* into v_sub
  from public.owner_subscriptions os
  where os.owner_phone = v_clean
    and os.plan_code <> 'free'
    and os.status in ('active', 'paid_pending_approval')
    and (os.expires_at is null or os.expires_at > now())
    and public.internal_subscription_used_slots(os.id) < os.property_limit
  order by (os.status = 'active') desc, os.property_limit desc, os.expires_at desc nulls last
  limit 1;

  v_usage := public.get_owner_property_slot_usage(v_clean);
  if v_sub.id is null then
    if v_usage->>'planCode' = 'free' then
      return jsonb_build_object('ok', false, 'error', 'No active or paid subscription found. Please complete package payment first.');
    end if;
    return jsonb_build_object('ok', false, 'error', format('Your %s plan limit (%s / %s properties used) is reached. Upgrade your plan to add more properties.', v_usage->>'planName', v_usage->>'usedSlots', v_usage->>'propertyLimit'));
  end if;

  if v_sub.listing_id is null then
    update public.owner_subscriptions set listing_id = v_listing.id, updated_at = now() where id = v_sub.id;
  end if;

  v_status := public.internal_attach_listing(v_listing.id, v_sub.id);
  v_usage := public.get_owner_property_slot_usage(v_clean);

  return jsonb_build_object(
    'ok', true,
    'id', v_listing.id,
    'status', v_status,
    'planCode', v_sub.plan_code,
    'subscriptionId', v_sub.id,
    'usedSlots', (v_usage->>'usedSlots')::integer,
    'propertyLimit', (v_usage->>'propertyLimit')::integer,
    'message', case when v_status = 'approved'
      then 'Your property is live on your current plan.'
      else 'Property submitted for admin review on your current plan.' end
  );
end;
$$;

-- 8. Owner pause / resume, checked against the property's own package
create or replace function public.owner_toggle_listing_status(
  p_id text,
  p_phone text,
  p_session_token text,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_row public.listings%rowtype;
  v_sub public.owner_subscriptions%rowtype;
  v_cfg public.platform_settings%rowtype;
  v_next text := 'inactive';
  v_used integer := 0;
  v_limit integer := 0;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified owner login session required.');
  end if;

  perform 1 from public.users where phone = v_clean for update;

  select * into v_row
  from public.listings
  where id = p_id and public.is_listing_owner(created_by_phone, owner_phone, v_clean)
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Property not found or not owned by you.');
  end if;
  if v_row.status in ('draft', 'rejected') then
    return jsonb_build_object('ok', false, 'error', 'Draft or rejected properties cannot be activated directly. Submit or edit for review.');
  end if;
  -- Paid properties publish without review, so an admin's Hide has to stick
  if v_row.status = 'hidden' then
    return jsonb_build_object('ok', false, 'error', 'This property was hidden by HimNivas. Please contact support.');
  end if;

  if p_active then
    if v_row.status = 'pending' or v_row.payment_status in ('pending_verification', 'rejected') then
      return jsonb_build_object('ok', false, 'error', 'This property is awaiting admin / payment verification.');
    end if;
    if v_row.plan_expires_at is not null and v_row.plan_expires_at <= now() then
      return jsonb_build_object('ok', false, 'error', 'Your listing subscription has expired. Please renew or choose a plan to reactivate.');
    end if;
    -- Paused while still waiting for its first review
    if public.internal_listing_needs_review(v_row.id) then
      return jsonb_build_object('ok', false, 'error', 'This property needs admin review before it can go live. Please contact support.');
    end if;

    select * into v_sub from public.owner_subscriptions where id = v_row.subscription_id;
    if v_sub.id is not null and v_sub.plan_code <> 'free' then
      if v_sub.status <> 'active' then
        return jsonb_build_object('ok', false, 'error', 'The plan for this property is not active. Please renew or choose a plan.');
      end if;
      v_limit := v_sub.property_limit;
      v_used := public.internal_subscription_used_slots(v_sub.id, v_row.id);
    else
      if v_sub.status = 'pending' then
        return jsonb_build_object('ok', false, 'error', 'This property is awaiting admin approval.');
      end if;
      select * into v_cfg from public.platform_settings where id = 'default';
      v_limit := coalesce(v_cfg.free_plan_property_limit, 1);
      select count(*) into v_used
      from public.listings l
      left join public.owner_subscriptions os on os.id = l.subscription_id
      where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
        and l.status in ('pending', 'approved')
        and l.id <> v_row.id
        and coalesce(os.plan_code, 'free') = 'free';
    end if;

    if v_used >= v_limit then
      return jsonb_build_object('ok', false, 'error', format('Package limit reached (%s / %s properties active). Upgrade your plan to reactivate.', v_used, v_limit));
    end if;
    v_next := 'approved';
  end if;

  update public.listings set status = v_next, updated_at = now() where id = p_id;
  update public.property_units set is_active = (v_next = 'approved'), updated_at = now() where listing_id = p_id;

  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_next);
end;
$$;

-- 9. Admin approve / reject one property
create or replace function public.approve_property_listing(
  p_phone text,
  p_session_token text,
  p_listing_id text,
  p_action text,
  p_rejection_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_listing public.listings%rowtype;
  v_sub public.owner_subscriptions%rowtype;
  v_cfg public.platform_settings%rowtype;
  v_owner_phone text;
  v_reason text := coalesce(nullif(trim(p_rejection_reason), ''), 'Rejected during admin review.');
  v_used integer := 0;
  v_limit integer := 0;
  v_expiry timestamptz;
  v_now timestamptz := now();
begin
  if not public.verify_admin_session(v_admin_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized. Founder verification required.');
  end if;
  if p_action not in ('approve', 'reject') then
    return jsonb_build_object('ok', false, 'error', 'Action must be approve or reject.');
  end if;

  select * into v_listing from public.listings where id = p_listing_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Listing not found.');
  end if;
  if v_listing.subscription_id is not null then
    select * into v_sub from public.owner_subscriptions where id = v_listing.subscription_id for update;
  end if;

  if p_action = 'reject' then
    update public.listings
    set status = 'rejected', rejection_reason = v_reason, updated_at = v_now
    where id = v_listing.id;
    update public.property_units set is_active = false, updated_at = v_now where listing_id = v_listing.id;

    -- A package keeps running when one of several properties is rejected
    if v_sub.status in ('paid_pending_approval', 'pending')
      and public.internal_subscription_used_slots(v_sub.id, v_listing.id) = 0 then
      update public.owner_subscriptions
      set status = 'rejected',
          rejection_reason = v_reason,
          refund_status = case when amount_paid_paise > 0 then 'requested' else 'none' end,
          updated_at = v_now
      where id = v_sub.id;
      update public.listings set subscription_status = 'rejected' where id = v_listing.id;
    end if;

    insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
    values (v_admin_clean, 'admin', 'listing_rejected', 'listing', v_listing.id, jsonb_build_object('reason', p_rejection_reason, 'subscriptionId', v_listing.subscription_id));

    return jsonb_build_object('ok', true, 'status', 'rejected',
      'refundEligible', coalesce(v_sub.amount_paid_paise, 0) > 0 and v_sub.status in ('paid_pending_approval', 'pending')
        and public.internal_subscription_used_slots(v_sub.id, v_listing.id) = 0);
  end if;

  if v_listing.status = 'draft' then
    return jsonb_build_object('ok', false, 'error', 'Cannot approve a draft listing.');
  end if;

  v_owner_phone := coalesce(nullif(v_listing.created_by_phone, ''), v_listing.owner_phone);
  if not exists (select 1 from public.users u where u.phone = v_owner_phone and u.is_admin = true) then
    if v_sub.id is not null and v_sub.plan_code <> 'free' then
      v_limit := v_sub.property_limit;
      select count(*) into v_used from public.listings l
      where l.subscription_id = v_sub.id and l.status = 'approved' and l.id <> v_listing.id;
    else
      select * into v_cfg from public.platform_settings where id = 'default';
      v_limit := coalesce(v_cfg.free_plan_property_limit, 1);
      select count(*) into v_used
      from public.listings l
      left join public.owner_subscriptions os on os.id = l.subscription_id
      where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_owner_phone)
        and l.status = 'approved'
        and l.id <> v_listing.id
        and coalesce(os.plan_code, 'free') = 'free';
    end if;
    if v_used >= v_limit then
      return jsonb_build_object('ok', false, 'error', format('Owner has reached package limit (%s / %s approved properties). Upgrade required.', v_used, v_limit));
    end if;
  end if;

  -- Also covers a rejected property that the owner fixed and sent again
  if v_sub.status in ('paid_pending_approval', 'pending', 'rejected') then
    if v_sub.plan_code = 'free' then
      update public.owner_subscriptions
      set status = 'active', activated_at = v_now, expires_at = null, rejection_reason = '',
          approved_by = v_admin_clean, approved_at = v_now, updated_at = v_now
      where id = v_sub.id;
    else
      v_expiry := public.internal_activate_subscription(v_sub.id, v_admin_clean);
    end if;
    v_sub.status := 'active';
  else
    v_expiry := v_sub.expires_at;
  end if;

  update public.listings
  set status = 'approved',
      subscription_status = coalesce(v_sub.status, 'active'),
      plan_expires_at = coalesce(v_expiry, plan_expires_at),
      rejection_reason = '',
      updated_at = v_now
  where id = v_listing.id;
  update public.property_units set is_active = true, updated_at = v_now where listing_id = v_listing.id;

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (v_admin_clean, 'admin', 'listing_and_subscription_approved', 'listing', v_listing.id, jsonb_build_object('subscriptionId', v_sub.id, 'expiresAt', v_expiry));

  return jsonb_build_object('ok', true, 'status', 'approved', 'subscriptionId', v_sub.id, 'expiresAt', v_expiry);
end;
$$;

-- 10. A refund takes every property on that package offline, not just the first
create or replace function public.admin_process_subscription_refund(
  p_phone text,
  p_session_token text,
  p_subscription_id uuid,
  p_refund_reference text,
  p_refund_amount_paise integer default null,
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_sub public.owner_subscriptions%rowtype;
  v_refund_paise integer;
begin
  if not public.verify_admin_session(v_admin_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;
  if length(trim(coalesce(p_refund_reference, ''))) < 4 then
    return jsonb_build_object('ok', false, 'error', 'Refund transaction/Razorpay reference ID is required.');
  end if;

  select * into v_sub from public.owner_subscriptions where id = p_subscription_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Subscription not found.');
  end if;

  v_refund_paise := coalesce(p_refund_amount_paise, v_sub.amount_paid_paise);
  if v_refund_paise <= 0 or v_refund_paise > v_sub.amount_paid_paise then
    return jsonb_build_object('ok', false, 'error', 'Invalid refund amount.');
  end if;

  update public.owner_subscriptions
  set status = 'refunded',
      refund_status = 'refunded',
      refund_reference = trim(p_refund_reference),
      refund_amount_paise = v_refund_paise,
      refunded_at = now(),
      notes = trim(coalesce(p_notes, '')),
      updated_at = now()
  where id = v_sub.id;

  update public.payment_orders set status = 'refunded', updated_at = now() where id = v_sub.payment_order_id;
  update public.payment_transactions set status = 'refunded'
  where payment_order_id = v_sub.payment_order_id and status = 'verified';

  update public.property_units pu
  set is_active = false, updated_at = now()
  from public.listings l
  where pu.listing_id = l.id and l.subscription_id = v_sub.id;

  update public.listings
  set status = case when status in ('pending', 'approved') then 'inactive' else status end,
      subscription_status = 'refunded',
      payment_status = 'refunded',
      updated_at = now()
  where subscription_id = v_sub.id;

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (
    v_admin_clean, 'admin', 'subscription_refunded', 'subscription', v_sub.id::text,
    jsonb_build_object('refundRef', p_refund_reference, 'refundPaise', v_refund_paise, 'notes', p_notes)
  );

  return jsonb_build_object('ok', true, 'subscriptionId', v_sub.id, 'refundAmountPaise', v_refund_paise);
end;
$$;

-- 11. Remember that a property went offline because its plan ran out, so a
--     renewal can bring it back (and leaves properties the owner paused alone)
create or replace function public.expire_overdue_listings()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer := 0;
begin
  with expired as (
    update public.listings
    set status = 'inactive', subscription_status = 'expired', updated_at = now()
    where status = 'approved'
      and plan_expires_at is not null
      and plan_expires_at <= now()
    returning id
  ),
  deact_units as (
    update public.property_units pu
    set is_active = false, updated_at = now()
    from expired e
    where pu.listing_id = e.id and pu.is_active = true
  )
  select count(*) into v_count from expired;
  return v_count;
end;
$$;

-- 12. Manual UPI: keep the package the owner chose, not a fixed 30-day listing
create or replace function public.owner_submit_manual_plan_payment(
  p_phone text,
  p_session_token text,
  p_listing_id text,
  p_plan_code text,
  p_payment_ref text,
  p_coupon_code text default '',
  p_order_type text default 'subscription'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_ref text := trim(coalesce(p_payment_ref, ''));
  v_listing public.listings%rowtype;
  v_prep jsonb;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login session required.');
  end if;
  if v_ref ~ '@' then
    return jsonb_build_object('ok', false, 'error', 'Enter the numeric 12-digit UTR / Ref ID from your UPI payment receipt (not your UPI ID).');
  end if;
  if length(v_ref) < 8 then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid UPI UTR / Payment Reference (min 8 chars).');
  end if;

  select * into v_listing from public.listings where id = trim(coalesce(p_listing_id, '')) for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Property not found. Please save it first.');
  end if;
  if exists (
    select 1 from public.listing_payments
    where payment_ref = v_ref and payment_status in ('paid', 'pending_verification')
  ) then
    return jsonb_build_object('ok', false, 'error', 'This payment reference / UTR has already been submitted.');
  end if;
  if exists (
    select 1 from public.listing_payments
    where listing_id = v_listing.id and payment_status = 'pending_verification'
  ) then
    return jsonb_build_object('ok', false, 'error', 'A payment for this property is already waiting for verification.');
  end if;

  -- Checks ownership, plan and coupon, and fixes the amount on the server
  v_prep := public.internal_create_subscription_order_prep(
    v_clean, p_session_token, p_plan_code, p_coupon_code, v_listing.id, p_order_type
  );
  if not coalesce((v_prep->>'ok')::boolean, false) then
    return v_prep;
  end if;

  update public.payment_orders
  set gateway = 'upi', status = 'attempted', updated_at = now()
  where id = (v_prep->>'paymentOrderId')::uuid;

  insert into public.listing_payments (
    id, listing_id, property_code, listing_title, owner_phone, plan_type, amount_inr,
    coupon_code, payment_method, payment_ref, razorpay_order_id, payment_status
  ) values (
    'upi-' || (v_prep->>'receipt'), v_listing.id, coalesce(v_listing.property_code, ''), v_listing.title, v_clean,
    v_prep->>'planCode', round((v_prep->>'amountPaise')::numeric / 100)::integer,
    v_prep->>'couponCode', 'upi', v_ref, v_prep->>'receipt', 'pending_verification'
  );

  update public.listings
  set status = case when status = 'draft' then 'pending' else status end,
      payment_status = 'pending_verification',
      updated_at = now()
  where id = v_listing.id;

  return jsonb_build_object('ok', true, 'id', v_listing.id, 'planCode', v_prep->>'planCode', 'paymentStatus', 'pending_verification');
end;
$$;

create or replace function public.admin_review_payment(
  p_phone text,
  p_session_token text,
  p_payment_id text,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_pay public.listing_payments%rowtype;
  v_listing public.listings%rowtype;
  v_order public.payment_orders%rowtype;
  v_valid_until timestamptz;
  v_out jsonb;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;
  if p_action not in ('verify', 'reject') then
    return jsonb_build_object('ok', false, 'error', 'Invalid action.');
  end if;

  select * into v_pay from public.listing_payments where id = p_payment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Payment record not found.');
  end if;

  -- Manual payment for a package: same activation as an online payment
  if v_pay.razorpay_order_id <> '' then
    select * into v_order from public.payment_orders
    where order_receipt = v_pay.razorpay_order_id and gateway = 'upi';
  end if;
  if v_order.id is not null then
    if v_pay.payment_status <> 'pending_verification' then
      return jsonb_build_object('ok', false, 'error', 'This payment has already been reviewed.');
    end if;
    if p_action = 'verify' then
      v_out := public.internal_finalize_subscription_payment(
        v_order.order_receipt, v_pay.payment_ref, '', null, 'INR', 'manual_upi', '{}'::jsonb
      );
      if not coalesce((v_out->>'ok')::boolean, false) then
        return v_out;
      end if;
    else
      perform public.internal_fail_subscription_payment(v_order.order_receipt, '', 'UTR could not be verified', 'failed', v_order.id);
      update public.listing_payments
      set payment_status = 'rejected', failure_reason = 'UTR could not be verified'
      where id = v_pay.id;
      -- A new property goes back to draft so the owner can pay again.
      -- One that is already live on its own plan is left alone.
      update public.listings
      set status = case when status = 'pending' and subscription_id is null then 'draft' else status end,
          payment_status = case when subscription_id is null then 'rejected' else 'paid' end,
          updated_at = now()
      where id = v_pay.listing_id;
    end if;
    return jsonb_build_object('ok', true, 'id', p_payment_id, 'action', p_action);
  end if;

  -- Older single-listing payments: unchanged from the live version
  if v_pay.payment_status = 'paid' then
    return jsonb_build_object('ok', false, 'error', 'This payment has already been verified.');
  end if;

  if v_pay.listing_id is not null then
    select * into v_listing from public.listings where id = v_pay.listing_id for update;
  end if;

  if p_action = 'verify' then
    if v_pay.plan_type = 'renewal_69' then
      v_valid_until := greatest(coalesce(v_listing.plan_expires_at, now()), now()) + interval '30 days';
    elsif v_pay.plan_type = 'initial_99' then
      v_valid_until := now() + interval '30 days';
    else
      v_valid_until := v_pay.valid_until;
    end if;

    update public.listing_payments
    set payment_status = 'paid',
        valid_until = v_valid_until,
        verified_at = now(),
        verified_by = v_clean
    where id = p_payment_id;

    if v_pay.listing_id is not null then
      update public.listings
      set payment_status = 'paid',
          listing_plan = v_pay.plan_type,
          plan_expires_at = coalesce(v_valid_until, plan_expires_at),
          status = 'approved',
          updated_at = now()
      where id = v_pay.listing_id;

      update public.property_units
      set is_active = true,
          updated_at = now()
      where listing_id = v_pay.listing_id;
    end if;
  else
    update public.listing_payments
    set payment_status = 'rejected',
        failure_reason = 'Rejected by admin review',
        verified_at = now(),
        verified_by = v_clean
    where id = p_payment_id;

    if v_pay.listing_id is not null and found then
      if v_pay.plan_type = 'renewal_69'
         and v_listing.status = 'approved'
         and (v_listing.plan_expires_at is null or v_listing.plan_expires_at > now()) then
        update public.listings
        set payment_status = 'paid',
            updated_at = now()
        where id = v_pay.listing_id;
      else
        update public.listings
        set payment_status = 'rejected',
            status = 'inactive',
            updated_at = now()
        where id = v_pay.listing_id;

        update public.property_units
        set is_active = false,
            updated_at = now()
        where listing_id = v_pay.listing_id;
      end if;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'id', p_payment_id, 'action', p_action, 'validUntil', v_valid_until);
end;
$$;

-- 13. Performance overview (Professional) and advanced overview (Business Plus)
create or replace function public.owner_get_performance_overview(p_phone text, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_level text;
  v_out jsonb;
  v_since timestamptz := now() - interval '30 days';
  v_prev timestamptz := now() - interval '60 days';
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login required.');
  end if;

  v_level := public.get_owner_property_slot_usage(v_clean)->'entitlements'->>'performanceLevel';
  if v_level = 'basic' then
    return jsonb_build_object('ok', true, 'level', v_level);
  end if;

  with mine as (
    select l.id, l.title, coalesce(nullif(l.city, ''), nullif(l.district, ''), l.area) as city,
           greatest(1, l.total_units) as units, greatest(0, l.vacant_beds) as vacant
    from public.listings l
    where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
      and l.status = 'approved'
  ),
  perf as (
    select m.*,
      (select count(*) from public.property_views v where v.listing_id = m.id and v.created_at >= v_since) as views,
      (select count(*) from public.property_views v where v.listing_id = m.id and v.created_at >= v_prev and v.created_at < v_since) as prev_views,
      (select count(*) from public.contact_events c where c.listing_id = m.id and c.created_at >= v_since) as enquiries,
      (select count(*) from public.contact_events c where c.listing_id = m.id and c.created_at >= v_prev and c.created_at < v_since) as prev_enquiries
    from mine m
  )
  select jsonb_build_object(
    'ok', true,
    'level', v_level,
    'views', coalesce(sum(views), 0),
    'prevViews', coalesce(sum(prev_views), 0),
    'enquiries', coalesce(sum(enquiries), 0),
    'prevEnquiries', coalesce(sum(prev_enquiries), 0),
    'properties', coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'title', title, 'city', city, 'views', views, 'prevViews', prev_views,
      'enquiries', enquiries, 'units', units, 'vacant', vacant
    ) order by enquiries desc, views desc, title), '[]'::jsonb)
  ) into v_out
  from perf;

  if v_level = 'advanced' then
    v_out := v_out || jsonb_build_object('weekly', (
      select jsonb_agg(jsonb_build_object(
        'weekStart', to_char(w.d at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
        'views', (select count(*) from public.property_views v join public.listings l on l.id = v.listing_id
                  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
                    and v.created_at >= w.d and v.created_at < w.d + interval '7 days'),
        'enquiries', (select count(*) from public.contact_events c join public.listings l on l.id = c.listing_id
                  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
                    and c.created_at >= w.d and c.created_at < w.d + interval '7 days')
      ) order by w.d)
      from (select now() - make_interval(days => 7 * n) as d from generate_series(1, 8) n) w
    ));
  end if;

  return v_out;
end;
$$;

-- 14. Who may call what
revoke all on function public.internal_subscription_used_slots(uuid, text) from public, anon, authenticated;
revoke all on function public.internal_listing_needs_review(text) from public, anon, authenticated;
revoke all on function public.internal_attach_listing(text, uuid) from public, anon, authenticated;
revoke all on function public.internal_activate_subscription(uuid, text) from public, anon, authenticated;
revoke all on function public.expire_overdue_listings() from public, anon, authenticated;
-- Only used inside other functions; it answered for any phone number without a login
revoke all on function public.get_owner_property_slot_usage(text) from public, anon, authenticated;
revoke all on function public.internal_finalize_subscription_payment(text, text, text, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.internal_finalize_subscription_payment(text, text, text, integer, text, text, jsonb) to service_role;
grant execute on function public.owner_submit_manual_plan_payment(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.owner_get_performance_overview(text, text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
