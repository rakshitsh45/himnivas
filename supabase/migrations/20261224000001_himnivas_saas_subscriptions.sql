-- ============================================================================
-- HimNivas Master Subscription, HIM25 Launch Campaign, Razorpay & Analytics
-- Migration: 20261224000001_himnivas_saas_subscriptions.sql
-- NOTE: Do NOT deploy to production without explicit Founder approval.
-- ============================================================================

-- 1. Extend platform_settings for configurable Free tier & SaaS controls
alter table public.platform_settings
  add column if not exists free_plan_enabled boolean not null default true,
  add column if not exists free_plan_property_limit integer not null default 1,
  add column if not exists free_plan_duration_days integer not null default 30,
  add column if not exists enterprise_enabled boolean not null default false,
  add column if not exists addon_purchases_enabled boolean not null default false,
  add column if not exists gst_percent numeric(5,2) not null default 0;

-- Keep Razorpay in Test Mode when currently blank (never enable Live Mode automatically)
update public.platform_settings
set razorpay_key_id = case when trim(coalesce(razorpay_key_id, '')) = '' then 'rzp_test_UFO4J9lzJHEdkf' else razorpay_key_id end,
    free_plan_property_limit = coalesce(nullif(free_plan_property_limit, 0), 1),
    updated_at = now()
where id = 'default';

-- 2. Subscription Plans Catalogue
create table if not exists public.subscription_plans (
  id text primary key,
  plan_code text unique not null,
  name text not null,
  category text not null check (category in ('individual', 'professional', 'free', 'enterprise')),
  original_price_paise integer not null check (original_price_paise >= 0),
  selling_price_paise integer not null check (selling_price_paise >= 0),
  duration_days integer not null check (duration_days >= 0),
  property_limit integer not null check (property_limit >= 0),
  coupon_eligible boolean not null default false,
  badge_text text not null default '',
  discount_badge_text text not null default '',
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  is_public boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select on public.subscription_plans to anon, authenticated;
alter table public.subscription_plans enable row level security;

drop policy if exists "Public read active public plans" on public.subscription_plans;
create policy "Public read active public plans"
  on public.subscription_plans for select
  to anon, authenticated
  using (is_public = true and is_active = true);

insert into public.subscription_plans (
  id, plan_code, name, category, original_price_paise, selling_price_paise,
  duration_days, property_limit, coupon_eligible, badge_text, discount_badge_text,
  features, is_active, is_public, sort_order
) values
  (
    'monthly', 'monthly', 'Monthly', 'individual',
    19900, 19900, 30, 1, true, '', '',
    '["1 property listing","30 days validity","Standard visibility","Owner dashboard","Property enquiries"]'::jsonb,
    true, true, 10
  ),
  (
    'six_months', 'six_months', '6 Months', 'individual',
    119400, 89900, 180, 1, true, '', 'SAVE 25%',
    '["1 property listing","180 days validity","Standard visibility","Owner dashboard","Property enquiries"]'::jsonb,
    true, true, 20
  ),
  (
    'annual', 'annual', 'Annual', 'individual',
    238800, 149900, 365, 1, true, 'BEST VALUE', 'SAVE 37%',
    '["1 property listing","365 days validity","Standard visibility","Owner dashboard","Property enquiries"]'::jsonb,
    true, true, 30
  ),
  (
    'basic_business', 'basic_business', 'Basic Business', 'professional',
    749500, 249900, 365, 5, true, '', 'SAVE 67%',
    '["Up to 5 properties","365 days validity","Centralized owner dashboard","Multiple property management","Standard visibility","Property enquiry management"]'::jsonb,
    true, true, 40
  ),
  (
    'professional', 'professional', 'Professional', 'professional',
    2248500, 499900, 365, 15, true, 'POPULAR', 'SAVE 78%',
    '["Up to 15 properties","365 days validity","All Basic Business features","Centralized portfolio management","Listing performance overview","Priority support"]'::jsonb,
    true, true, 50
  ),
  (
    'business_plus', 'business_plus', 'Business Plus', 'professional',
    5996000, 899900, 365, 40, true, '', 'SAVE 85%',
    '["Up to 40 properties","365 days validity","All Professional features","Large portfolio management","Advanced performance overview","Priority support"]'::jsonb,
    true, true, 60
  ),
  (
    'free', 'free', 'Free Listing', 'free',
    0, 0, 30, 1, false, '', '₹0',
    '["Basic property listing","Standard visibility","Admin approval required","Configured property limit"]'::jsonb,
    true, true, 70
  ),
  (
    'enterprise', 'enterprise', 'Enterprise', 'enterprise',
    0, 0, 365, 100, false, '', '',
    '["Custom high-volume portfolio"]'::jsonb,
    false, false, 99
  )
on conflict (id) do update set
  name = excluded.name,
  category = excluded.category,
  original_price_paise = excluded.original_price_paise,
  selling_price_paise = excluded.selling_price_paise,
  duration_days = excluded.duration_days,
  property_limit = excluded.property_limit,
  coupon_eligible = excluded.coupon_eligible,
  badge_text = excluded.badge_text,
  discount_badge_text = excluded.discount_badge_text,
  features = excluded.features,
  is_public = excluded.is_public,
  sort_order = excluded.sort_order,
  updated_at = now();

-- 3. Extend coupons & coupon_redemptions for HIM25 (Extra 50% OFF first 25 successful orders)
alter table public.coupons
  add column if not exists discount_type text not null default 'percentage',
  add column if not exists discount_percent integer not null default 50,
  add column if not exists banner_enabled boolean not null default true,
  add column if not exists manual_paused boolean not null default false,
  add column if not exists auto_deactivated_at timestamptz,
  add column if not exists reservation_ttl_minutes integer not null default 15,
  add column if not exists eligible_categories text[] not null default array['individual','professional']::text[],
  add column if not exists updated_at timestamptz not null default now();

-- Keep legacy launch coupons inactive while preserving historical rows
update public.coupons
set is_active = false,
    banner_enabled = false,
    updated_at = now()
where code in ('HIMFREE10', 'HIMFREE25');

insert into public.coupons (
  code, description, free_months, max_uses, used_count, is_active,
  discount_type, discount_percent, banner_enabled, manual_paused,
  reservation_ttl_minutes, eligible_categories, updated_at
) values (
  'HIM25',
  'HimNivas Launch Offer: First 25 Property Owners get EXTRA 50% OFF on any paid listing package.',
  0, 25, 0, true,
  'percentage', 50, true, false,
  15, array['individual','professional']::text[], now()
)
on conflict (code) do update set
  description = excluded.description,
  discount_type = excluded.discount_type,
  discount_percent = excluded.discount_percent,
  max_uses = excluded.max_uses,
  eligible_categories = excluded.eligible_categories,
  updated_at = now();

-- 4. Owner Subscriptions (Account-level property limits & validity)
create table if not exists public.owner_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_phone text not null,
  owner_id uuid references public.owners(id) on delete set null,
  plan_id text not null references public.subscription_plans(id),
  plan_code text not null,
  listing_id text references public.listings(id) on delete set null,
  status text not null default 'pending' check (
    status in ('pending', 'paid_pending_approval', 'active', 'expired', 'rejected', 'refunded', 'cancelled')
  ),
  property_limit integer not null default 1,
  duration_days integer not null default 30,
  regular_price_paise integer not null default 0,
  discount_paise integer not null default 0,
  amount_paid_paise integer not null default 0,
  coupon_code text not null default '',
  payment_order_id uuid,
  payment_ref text not null default '',
  activated_at timestamptz,
  expires_at timestamptz,
  rejection_reason text not null default '',
  refund_status text not null default 'none' check (refund_status in ('none', 'requested', 'processing', 'refunded', 'declined')),
  refund_reference text not null default '',
  refund_amount_paise integer not null default 0,
  refunded_at timestamptz,
  approved_by text not null default '',
  approved_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_owner_subs_phone_status on public.owner_subscriptions (owner_phone, status, expires_at desc);
create index if not exists idx_owner_subs_expiry on public.owner_subscriptions (status, expires_at) where status = 'active';
create index if not exists idx_owner_subs_listing on public.owner_subscriptions (listing_id) where listing_id is not null;

alter table public.owner_subscriptions enable row level security;
drop policy if exists "Deny direct access" on public.owner_subscriptions;
create policy "Deny direct access" on public.owner_subscriptions for all to anon, authenticated using (false) with check (false);

-- 5. Coupon Reservations (Concurrency-safe temporary hold during Razorpay checkout)
create table if not exists public.coupon_reservations (
  id uuid primary key default gen_random_uuid(),
  coupon_code text not null references public.coupons(code) on delete cascade,
  owner_phone text not null,
  plan_code text not null references public.subscription_plans(id),
  payment_order_id uuid,
  razorpay_order_id text not null default '',
  status text not null default 'reserved' check (status in ('reserved', 'finalized', 'released', 'expired')),
  expires_at timestamptz not null,
  released_reason text not null default '',
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_coupon_res_active_owner
  on public.coupon_reservations (coupon_code, owner_phone)
  where status = 'reserved';
create index if not exists idx_coupon_res_code_status_exp
  on public.coupon_reservations (coupon_code, status, expires_at);

alter table public.coupon_reservations enable row level security;
drop policy if exists "Deny direct access" on public.coupon_reservations;
create policy "Deny direct access" on public.coupon_reservations for all to anon, authenticated using (false) with check (false);

-- Extend coupon_redemptions with financial & traceability fields
alter table public.coupon_redemptions
  add column if not exists payment_order_id uuid,
  add column if not exists subscription_id uuid references public.owner_subscriptions(id) on delete set null,
  add column if not exists reservation_id uuid references public.coupon_reservations(id) on delete set null,
  add column if not exists plan_code text not null default '',
  add column if not exists regular_price_paise integer not null default 0,
  add column if not exists discount_paise integer not null default 0,
  add column if not exists final_amount_paise integer not null default 0;

alter table public.coupon_redemptions alter column listing_id drop not null;
create unique index if not exists idx_coupon_redemptions_unique_owner
  on public.coupon_redemptions (coupon_code, owner_phone);

-- 6. Payment Orders
create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  order_receipt text unique not null,
  razorpay_order_id text unique,
  owner_phone text not null,
  owner_id uuid references public.owners(id) on delete set null,
  listing_id text references public.listings(id) on delete set null,
  subscription_id uuid references public.owner_subscriptions(id) on delete set null,
  plan_id text not null references public.subscription_plans(id),
  order_type text not null default 'subscription' check (order_type in ('subscription', 'upgrade', 'renewal', 'free_submission', 'addon')),
  currency text not null default 'INR',
  original_price_paise integer not null check (original_price_paise >= 0),
  regular_price_paise integer not null check (regular_price_paise >= 0),
  coupon_code text not null default '',
  coupon_discount_paise integer not null default 0 check (coupon_discount_paise >= 0),
  final_amount_paise integer not null check (final_amount_paise >= 0),
  status text not null default 'created' check (status in ('created', 'attempted', 'paid', 'failed', 'cancelled', 'expired', 'refunded')),
  reservation_id uuid references public.coupon_reservations(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_orders_owner on public.payment_orders (owner_phone, created_at desc);
create index if not exists idx_payment_orders_status on public.payment_orders (status, created_at desc);

alter table public.payment_orders enable row level security;
drop policy if exists "Deny direct access" on public.payment_orders;
create policy "Deny direct access" on public.payment_orders for all to anon, authenticated using (false) with check (false);

-- 7. Payment Transactions
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  payment_order_id uuid not null references public.payment_orders(id) on delete cascade,
  subscription_id uuid references public.owner_subscriptions(id) on delete set null,
  owner_phone text not null,
  gateway text not null default 'razorpay' check (gateway in ('razorpay', 'upi', 'free', 'admin')),
  razorpay_order_id text not null default '',
  razorpay_payment_id text unique,
  razorpay_signature text not null default '',
  amount_paise integer not null check (amount_paise >= 0),
  currency text not null default 'INR',
  status text not null default 'pending' check (status in ('pending', 'verified', 'failed', 'refunded')),
  verification_source text not null default 'checkout',
  failure_code text not null default '',
  failure_reason text not null default '',
  gateway_fee_paise integer not null default 0,
  gateway_tax_paise integer not null default 0,
  raw_payload jsonb not null default '{}'::jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_txns_order on public.payment_transactions (payment_order_id);
create index if not exists idx_payment_txns_owner on public.payment_transactions (owner_phone, created_at desc);
create index if not exists idx_payment_txns_status_verified on public.payment_transactions (status, verified_at desc);

alter table public.payment_transactions enable row level security;
drop policy if exists "Deny direct access" on public.payment_transactions;
create policy "Deny direct access" on public.payment_transactions for all to anon, authenticated using (false) with check (false);

-- 8. Payment Webhook Events (Idempotent log)
create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text unique not null,
  event_type text not null,
  razorpay_order_id text not null default '',
  razorpay_payment_id text not null default '',
  signature_verified boolean not null default false,
  processing_status text not null default 'received' check (processing_status in ('received', 'processed', 'ignored', 'failed')),
  processing_note text not null default '',
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_webhook_events_order on public.payment_webhook_events (razorpay_order_id) where razorpay_order_id <> '';

alter table public.payment_webhook_events enable row level security;
drop policy if exists "Deny direct access" on public.payment_webhook_events;
create policy "Deny direct access" on public.payment_webhook_events for all to anon, authenticated using (false) with check (false);

-- 9. Subscription & Payment Audit Logs
create table if not exists public.subscription_audit_logs (
  id bigint generated always as identity primary key,
  actor_phone text not null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_sub_audit_created on public.subscription_audit_logs (created_at desc);

alter table public.subscription_audit_logs enable row level security;
drop policy if exists "Deny direct access" on public.subscription_audit_logs;
create policy "Deny direct access" on public.subscription_audit_logs for all to anon, authenticated using (false) with check (false);

-- 10. Extensible Promotional Add-ons (disabled until functionality implemented)
create table if not exists public.listing_addons (
  id text primary key,
  name text not null,
  price_paise integer not null check (price_paise >= 0),
  duration_days integer not null check (duration_days > 0),
  coupon_eligible boolean not null default false,
  is_implemented boolean not null default false,
  purchase_enabled boolean not null default false,
  description text not null default '',
  created_at timestamptz not null default now()
);

insert into public.listing_addons (id, name, price_paise, duration_days, coupon_eligible, is_implemented, purchase_enabled, description)
values
  ('featured_listing', 'Featured Listing', 29900, 30, false, false, false, 'Highlight property with Featured badge for 30 days.'),
  ('city_promotion', 'City Promotion', 39900, 7, false, false, false, 'Priority placement in city search results for 7 days.'),
  ('homepage_promotion', 'Homepage Promotion', 49900, 7, false, false, false, 'Prominent spotlight on the HimNivas homepage for 7 days.')
on conflict (id) do update set
  name = excluded.name,
  price_paise = excluded.price_paise,
  duration_days = excluded.duration_days,
  coupon_eligible = excluded.coupon_eligible,
  description = excluded.description;

alter table public.listing_addons enable row level security;
drop policy if exists "Deny direct access" on public.listing_addons;
create policy "Deny direct access" on public.listing_addons for all to anon, authenticated using (false) with check (false);

-- 11. Link listings with account subscriptions
alter table public.listings
  add column if not exists subscription_id uuid references public.owner_subscriptions(id) on delete set null,
  add column if not exists subscription_status text not null default 'none';

create index if not exists idx_listings_subscription on public.listings (subscription_id) where subscription_id is not null;

-- ============================================================================
-- HELPER & ATOMIC DATABASE FUNCTIONS
-- ============================================================================

-- A. Count active property slots consumed by an owner (consistent rule: pending + approved non-draft)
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
  v_has_active boolean := false;
begin
  select * into v_cfg from public.platform_settings where id = 'default';

  -- Pick active subscription with highest property_limit first
  select * into v_sub
  from public.owner_subscriptions
  where owner_phone = v_clean
    and status = 'active'
    and (expires_at is null or expires_at > now())
  order by property_limit desc, expires_at desc nulls last
  limit 1;

  if found then
    v_has_active := true;
    v_limit := v_sub.property_limit;
    select * into v_plan from public.subscription_plans where id = v_sub.plan_id;
  else
    select * into v_sub
    from public.owner_subscriptions
    where owner_phone = v_clean
      and status = 'paid_pending_approval'
    order by created_at desc
    limit 1;

    if found then
      v_limit := v_sub.property_limit;
      select * into v_plan from public.subscription_plans where id = v_sub.plan_id;
    elsif coalesce(v_cfg.free_plan_enabled, true) then
      v_limit := coalesce(v_cfg.free_plan_property_limit, 1);
    else
      v_limit := 0;
    end if;
  end if;

  select count(distinct id) into v_used
  from public.listings l
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
    and l.status in ('pending', 'approved');

  return jsonb_build_object(
    'ownerPhone', v_clean,
    'hasActiveSubscription', v_has_active,
    'subscriptionId', v_sub.id,
    'subscriptionStatus', coalesce(v_sub.status, 'none'),
    'planCode', coalesce(v_sub.plan_code, 'free'),
    'planName', coalesce(v_plan.name, case when coalesce(v_cfg.free_plan_enabled, true) then 'Free Listing' else 'No Active Plan' end),
    'propertyLimit', v_limit,
    'usedSlots', v_used,
    'remainingSlots', greatest(0, v_limit - v_used),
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
    end
  );
end;
$$;

-- B. Release expired coupon reservations cleanly
create or replace function public.release_expired_coupon_reservations(p_code text default 'HIM25')
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(trim(coalesce(p_code, 'HIM25')));
  v_released integer := 0;
begin
  with upd_res as (
    update public.coupon_reservations
    set status = 'expired',
        released_reason = 'Checkout reservation expired',
        updated_at = now()
    where coupon_code = v_code
      and status = 'reserved'
      and expires_at <= now()
    returning id, payment_order_id
  ),
  upd_orders as (
    update public.payment_orders po
    set status = 'expired',
        updated_at = now()
    from upd_res r
    where (po.reservation_id = r.id or po.id = r.payment_order_id)
      and po.status in ('created', 'attempted')
  )
  select count(*) into v_released from upd_res;

  return v_released;
end;
$$;

-- C. Public Catalog & Live Campaign Status (SAFE: returns NO customer PII)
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

-- D. Validate Coupon + Plan Price Preview (Server-side calculation)
create or replace function public.validate_subscription_coupon(
  p_code text,
  p_plan_code text,
  p_phone text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_plan_code text := lower(trim(coalesce(p_plan_code, '')));
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_plan public.subscription_plans%rowtype;
  v_coupon public.coupons%rowtype;
  v_active_res integer := 0;
  v_discount_paise integer := 0;
  v_final_paise integer := 0;
begin
  perform public.release_expired_coupon_reservations(v_code);

  select * into v_plan from public.subscription_plans where id = v_plan_code and is_active = true and is_public = true;
  if not found then
    return jsonb_build_object('valid', false, 'reason', 'invalid_plan', 'error', 'Selected plan is unavailable.');
  end if;

  if v_code = '' then
    return jsonb_build_object('valid', false, 'reason', 'empty', 'error', 'Enter coupon code.');
  end if;

  if not v_plan.coupon_eligible or v_plan.category in ('free', 'enterprise') then
    return jsonb_build_object('valid', false, 'reason', 'ineligible_plan', 'error', 'Launch coupon cannot be applied to Free Listing or Enterprise plans.');
  end if;

  select * into v_coupon from public.coupons where code = v_code;
  if not found then
    return jsonb_build_object('valid', false, 'reason', 'invalid_code', 'error', 'Invalid coupon code.');
  end if;

  if v_coupon.used_count >= v_coupon.max_uses then
    return jsonb_build_object('valid', false, 'reason', 'exhausted', 'error', format('All %s launch offers have been claimed.', v_coupon.max_uses));
  end if;

  if not v_coupon.is_active or v_coupon.manual_paused then
    return jsonb_build_object('valid', false, 'reason', 'disabled', 'error', 'This promotional offer is currently unavailable.');
  end if;

  if v_clean <> '' and exists (
    select 1 from public.coupon_redemptions where coupon_code = v_code and owner_phone = v_clean
  ) then
    return jsonb_build_object('valid', false, 'reason', 'already_used', 'error', 'This coupon has already been redeemed by your account.');
  end if;

  select count(*) into v_active_res
  from public.coupon_reservations
  where coupon_code = v_code
    and status = 'reserved'
    and expires_at > now()
    and (v_clean = '' or owner_phone <> v_clean);

  if (v_coupon.used_count + v_active_res) >= v_coupon.max_uses then
    return jsonb_build_object(
      'valid', false,
      'reason', 'all_reserved',
      'error', 'All remaining launch slots are currently reserved in active checkouts. Retry in a few minutes or continue at regular price.'
    );
  end if;

  v_discount_paise := (v_plan.selling_price_paise * coalesce(v_coupon.discount_percent, 50)) / 100;
  v_final_paise := greatest(0, v_plan.selling_price_paise - v_discount_paise);

  return jsonb_build_object(
    'valid', true,
    'code', v_coupon.code,
    'discountPercent', v_coupon.discount_percent,
    'planCode', v_plan.id,
    'originalPricePaise', v_plan.original_price_paise,
    'regularPricePaise', v_plan.selling_price_paise,
    'discountPaise', v_discount_paise,
    'finalAmountPaise', v_final_paise,
    'finalAmountInr', round(v_final_paise / 100.0, 2),
    'remainingSlots', greatest(0, v_coupon.max_uses - v_coupon.used_count),
    'message', format('%s applied successfully! You saved an additional %s%%.', v_coupon.code, v_coupon.discount_percent)
  );
end;
$$;

-- E. Internal Atomic Order + Coupon Reservation Preparation (SERVICE ROLE ONLY)
create or replace function public.internal_create_subscription_order_prep(
  p_phone text,
  p_session_token text,
  p_plan_code text,
  p_coupon_code text default '',
  p_listing_id text default null,
  p_order_type text default 'subscription'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_plan_code text := lower(trim(coalesce(p_plan_code, '')));
  v_code text := upper(trim(coalesce(p_coupon_code, '')));
  v_plan public.subscription_plans%rowtype;
  v_coupon public.coupons%rowtype;
  v_cfg public.platform_settings%rowtype;
  v_owner public.owners%rowtype;
  v_listing public.listings%rowtype;
  v_active_res integer := 0;
  v_discount_paise integer := 0;
  v_final_paise integer := 0;
  v_res_id uuid := null;
  v_order_id uuid := gen_random_uuid();
  v_receipt text := 'hn_ord_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 18);
  v_order_exp timestamptz := now() + interval '24 hours';
  v_ttl_mins integer := 15;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'Verified mobile login session required.');
  end if;

  select * into v_cfg from public.platform_settings where id = 'default';
  select * into v_plan from public.subscription_plans where id = v_plan_code and is_active = true and is_public = true;
  if not found then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'Selected subscription plan is invalid or inactive.');
  end if;

  if p_listing_id is not null and trim(p_listing_id) <> '' then
    select * into v_listing from public.listings where id = trim(p_listing_id);
    if not found then
      return jsonb_build_object('ok', false, 'status', 404, 'error', 'Target listing not found.');
    end if;
    if not public.is_listing_owner(v_listing.created_by_phone, v_listing.owner_phone, v_clean) then
      return jsonb_build_object('ok', false, 'status', 403, 'error', 'You do not own this property listing.');
    end if;
  end if;

  select * into v_owner from public.owners where user_phone = v_clean limit 1;

  if v_plan.id = 'free' then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'Free Listing does not require Razorpay checkout.');
  end if;

  v_discount_paise := 0;
  v_final_paise := v_plan.selling_price_paise;

  if v_code <> '' then
    if not v_plan.coupon_eligible then
      return jsonb_build_object('ok', false, 'status', 400, 'error', 'Coupon cannot be applied to this package.');
    end if;

    select * into v_coupon from public.coupons where code = v_code for update;
    if not found then
      return jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid coupon code.');
    end if;

    perform public.release_expired_coupon_reservations(v_code);

    if v_coupon.used_count >= v_coupon.max_uses then
      update public.coupons set is_active = false, auto_deactivated_at = coalesce(auto_deactivated_at, now()) where code = v_code;
      return jsonb_build_object('ok', false, 'status', 409, 'error', format('All %s launch offers have been claimed.', v_coupon.max_uses));
    end if;

    if not v_coupon.is_active or v_coupon.manual_paused then
      return jsonb_build_object('ok', false, 'status', 400, 'error', 'This promotional offer is currently unavailable.');
    end if;

    if exists (select 1 from public.coupon_redemptions where coupon_code = v_code and owner_phone = v_clean) then
      return jsonb_build_object('ok', false, 'status', 409, 'error', 'This coupon has already been redeemed by your account.');
    end if;

    update public.coupon_reservations
    set status = 'released',
        released_reason = 'Superseded by new checkout attempt',
        updated_at = now()
    where coupon_code = v_code
      and owner_phone = v_clean
      and status = 'reserved';

    update public.payment_orders
    set status = 'cancelled',
        updated_at = now()
    where owner_phone = v_clean
      and status in ('created', 'attempted');

    select count(*) into v_active_res
    from public.coupon_reservations
    where coupon_code = v_code
      and status = 'reserved'
      and expires_at > now();

    if (v_coupon.used_count + v_active_res) >= v_coupon.max_uses then
      return jsonb_build_object(
        'ok', false,
        'status', 409,
        'error', 'All 25 launch slots are currently claimed or reserved in active checkouts.'
      );
    end if;

    v_ttl_mins := greatest(5, coalesce(v_coupon.reservation_ttl_minutes, 15));
    v_order_exp := now() + make_interval(mins => v_ttl_mins);
    v_discount_paise := (v_plan.selling_price_paise * coalesce(v_coupon.discount_percent, 50)) / 100;
    v_final_paise := greatest(100, v_plan.selling_price_paise - v_discount_paise);

    v_res_id := gen_random_uuid();
    insert into public.coupon_reservations (
      id, coupon_code, owner_phone, plan_code, payment_order_id, status, expires_at
    ) values (
      v_res_id, v_code, v_clean, v_plan.id, v_order_id, 'reserved', v_order_exp
    );
  end if;

  if v_final_paise < 100 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'Payable amount must be at least 100 paise (₹1).');
  end if;

  insert into public.payment_orders (
    id, order_receipt, owner_phone, owner_id, listing_id, plan_id, order_type,
    currency, original_price_paise, regular_price_paise, coupon_code, coupon_discount_paise,
    final_amount_paise, status, reservation_id, expires_at
  ) values (
    v_order_id, v_receipt, v_clean, v_owner.id, nullif(trim(coalesce(p_listing_id, '')), ''), v_plan.id,
    case when p_order_type in ('subscription','upgrade','renewal') then p_order_type else 'subscription' end,
    'INR', v_plan.original_price_paise, v_plan.selling_price_paise, v_code, v_discount_paise,
    v_final_paise, 'created', v_res_id, v_order_exp
  );

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (
    v_clean, 'owner', 'payment_order_prepared', 'payment_order', v_order_id::text,
    jsonb_build_object('plan', v_plan.id, 'coupon', v_code, 'amountPaise', v_final_paise, 'reservationId', v_res_id)
  );

  return jsonb_build_object(
    'ok', true,
    'paymentOrderId', v_order_id,
    'receipt', v_receipt,
    'planCode', v_plan.id,
    'planName', v_plan.name,
    'couponCode', v_code,
    'reservationId', v_res_id,
    'originalPricePaise', v_plan.original_price_paise,
    'regularPricePaise', v_plan.selling_price_paise,
    'discountPaise', v_discount_paise,
    'amountPaise', v_final_paise,
    'currency', 'INR',
    'ownerName', coalesce(v_owner.owner_name, v_listing.owner_name, ''),
    'ownerEmail', coalesce(v_owner.email, '')
  );
end;
$$;

-- F. Attach Razorpay Order ID after Edge Function creates Razorpay order
create or replace function public.internal_attach_razorpay_order_id(
  p_payment_order_id uuid,
  p_razorpay_order_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.payment_orders%rowtype;
begin
  update public.payment_orders
  set razorpay_order_id = trim(p_razorpay_order_id),
      updated_at = now()
  where id = p_payment_order_id
  returning * into v_order;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Payment order not found.');
  end if;

  if v_order.reservation_id is not null then
    update public.coupon_reservations
    set razorpay_order_id = trim(p_razorpay_order_id),
        updated_at = now()
    where id = v_order.reservation_id;
  end if;

  return jsonb_build_object('ok', true, 'razorpayOrderId', v_order.razorpay_order_id);
end;
$$;

-- G. Release coupon reservation on failed/cancelled checkout (SERVICE ROLE ONLY)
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
  v_next_status text := case when p_new_status in ('failed', 'cancelled', 'expired') then p_new_status else 'failed' end;
begin
  select * into v_order
  from public.payment_orders
  where (p_payment_order_id is not null and id = p_payment_order_id)
     or (trim(coalesce(p_razorpay_order_id, '')) <> '' and razorpay_order_id = trim(p_razorpay_order_id))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Payment order not found.');
  end if;

  if v_order.status = 'paid' then
    return jsonb_build_object('ok', true, 'ignored', true, 'reason', 'Order already paid.');
  end if;

  update public.payment_orders
  set status = v_next_status,
      updated_at = now()
  where id = v_order.id;

  if trim(coalesce(p_payment_id, '')) <> '' then
    insert into public.payment_transactions (
      payment_order_id, owner_phone, gateway, razorpay_order_id, razorpay_payment_id,
      amount_paise, currency, status, verification_source, failure_reason
    ) values (
      v_order.id, v_order.owner_phone, 'razorpay', coalesce(v_order.razorpay_order_id, ''), trim(p_payment_id),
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
    jsonb_build_object('reason', p_reason, 'releasedReservationId', v_order.reservation_id)
  );

  return jsonb_build_object('ok', true, 'releasedReservation', v_order.reservation_id is not null);
end;
$$;

-- H. Finalize Verified Subscription Payment & Coupon Redemption Atomically (SERVICE ROLE ONLY)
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
begin
  select * into v_order
  from public.payment_orders
  where razorpay_order_id = trim(coalesce(p_razorpay_order_id, ''))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'Payment order record not found.');
  end if;

  if v_order.status = 'paid' and v_order.subscription_id is not null then
    select * into v_existing_sub from public.owner_subscriptions where id = v_order.subscription_id;
    return jsonb_build_object(
      'ok', true,
      'alreadyVerified', true,
      'paymentOrderId', v_order.id,
      'subscriptionId', v_order.subscription_id,
      'subscriptionStatus', coalesce(v_existing_sub.status, 'paid_pending_approval'),
      'planCode', v_order.plan_id
    );
  end if;

  if p_amount_paise is not null and p_amount_paise <> v_order.final_amount_paise then
    insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
    values (
      v_order.owner_phone, 'system', 'amount_mismatch_blocked', 'payment_order', v_order.id::text,
      jsonb_build_object('expectedPaise', v_order.final_amount_paise, 'receivedPaise', p_amount_paise)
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
    v_order.id, v_sub_id, v_order.owner_phone, 'razorpay', v_order.razorpay_order_id,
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
        round(v_order.final_amount_paise / 100.0)::integer, v_order.coupon_code, 'razorpay',
        trim(p_razorpay_payment_id), v_order.razorpay_order_id, trim(coalesce(p_signature, '')),
        'paid', now(), 'razorpay_' || coalesce(nullif(trim(p_source), ''), 'checkout')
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
    jsonb_build_object('plan', v_plan.id, 'coupon', v_order.coupon_code, 'amountPaise', v_order.final_amount_paise, 'autoDeactivatedCoupon', v_auto_deactivated)
  );

  return jsonb_build_object(
    'ok', true,
    'alreadyVerified', false,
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

-- I. Admin Approval / Property Activation (Validity begins on approval/activation date)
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
  v_usage jsonb;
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

  if p_action = 'reject' then
    update public.listings
    set status = 'rejected',
        rejection_reason = coalesce(nullif(trim(p_rejection_reason), ''), 'Rejected during admin review.'),
        updated_at = v_now
    where id = v_listing.id;

    update public.property_units set is_active = false, updated_at = v_now where listing_id = v_listing.id;

    if v_listing.subscription_id is not null then
      select * into v_sub from public.owner_subscriptions where id = v_listing.subscription_id for update;
      if found and v_sub.status in ('paid_pending_approval', 'pending') then
        update public.owner_subscriptions
        set status = 'rejected',
            rejection_reason = coalesce(nullif(trim(p_rejection_reason), ''), 'Rejected during admin review.'),
            refund_status = case when amount_paid_paise > 0 then 'requested' else 'none' end,
            updated_at = v_now
        where id = v_sub.id;

        update public.listings set subscription_status = 'rejected' where id = v_listing.id;
      end if;
    end if;

    insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
    values (v_admin_clean, 'admin', 'listing_rejected', 'listing', v_listing.id, jsonb_build_object('reason', p_rejection_reason, 'subscriptionId', v_listing.subscription_id));

    return jsonb_build_object('ok', true, 'status', 'rejected', 'refundEligible', (v_sub.id is not null and v_sub.amount_paid_paise > 0));
  end if;

  if v_listing.status = 'draft' then
    return jsonb_build_object('ok', false, 'error', 'Cannot approve a draft listing.');
  end if;

  if v_listing.subscription_id is not null then
    select * into v_sub from public.owner_subscriptions where id = v_listing.subscription_id for update;
    if found and v_sub.status in ('paid_pending_approval', 'pending') then
      v_expiry := case
        when v_sub.plan_id = 'free' then null
        else v_now + make_interval(days => greatest(1, v_sub.duration_days))
      end;
      update public.owner_subscriptions
      set status = 'active',
          activated_at = v_now,
          expires_at = v_expiry,
          approved_by = v_admin_clean,
          approved_at = v_now,
          updated_at = v_now
      where id = v_sub.id;
      v_sub.status := 'active';
    elsif found and v_sub.status = 'active' then
      v_expiry := v_sub.expires_at;
    end if;
  end if;

  v_usage := public.get_owner_property_slot_usage(coalesce(nullif(v_listing.created_by_phone, ''), v_listing.owner_phone));
  v_limit := coalesce((v_usage->>'propertyLimit')::integer, 0);

  select count(distinct id) into v_used
  from public.listings l
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, coalesce(nullif(v_listing.created_by_phone, ''), v_listing.owner_phone))
    and l.status = 'approved'
    and l.id <> v_listing.id;

  if not exists (
    select 1 from public.users u
    where u.phone = coalesce(nullif(v_listing.created_by_phone, ''), v_listing.owner_phone)
      and u.is_admin = true
  ) and v_used >= v_limit then
    return jsonb_build_object('ok', false, 'error', format('Owner has reached package limit (%s / %s approved properties). Upgrade required.', v_used, v_limit));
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

-- J. Admin standalone subscription activation / rejection + Refund Processing
create or replace function public.admin_review_subscription(
  p_phone text,
  p_session_token text,
  p_subscription_id uuid,
  p_action text, -- 'activate' | 'reject'
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_sub public.owner_subscriptions%rowtype;
  v_expiry timestamptz;
  v_now timestamptz := now();
begin
  if not public.verify_admin_session(v_admin_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  select * into v_sub from public.owner_subscriptions where id = p_subscription_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Subscription not found.');
  end if;

  if p_action = 'activate' then
    v_expiry := v_now + make_interval(days => greatest(1, v_sub.duration_days));
    update public.owner_subscriptions
    set status = 'active',
        activated_at = v_now,
        expires_at = v_expiry,
        approved_by = v_admin_clean,
        approved_at = v_now,
        rejection_reason = '',
        updated_at = v_now
    where id = v_sub.id;

    if v_sub.listing_id is not null then
      update public.listings
      set status = 'approved',
          subscription_status = 'active',
          plan_expires_at = v_expiry,
          updated_at = v_now
      where id = v_sub.listing_id and status in ('pending', 'approved');
      update public.property_units set is_active = true, updated_at = v_now where listing_id = v_sub.listing_id;
    end if;

    insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
    values (v_admin_clean, 'admin', 'subscription_activated', 'subscription', v_sub.id::text, jsonb_build_object('expiresAt', v_expiry));
    return jsonb_build_object('ok', true, 'status', 'active', 'expiresAt', v_expiry);
  elsif p_action = 'reject' then
    update public.owner_subscriptions
    set status = 'rejected',
        rejection_reason = coalesce(nullif(trim(p_reason), ''), 'Rejected by Founder Admin'),
        refund_status = case when amount_paid_paise > 0 then 'requested' else 'none' end,
        updated_at = v_now
    where id = v_sub.id;

    insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
    values (v_admin_clean, 'admin', 'subscription_rejected', 'subscription', v_sub.id::text, jsonb_build_object('reason', p_reason));
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;

  return jsonb_build_object('ok', false, 'error', 'Invalid action.');
end;
$$;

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

  update public.payment_orders
  set status = 'refunded',
      updated_at = now()
  where id = v_sub.payment_order_id;

  update public.payment_transactions
  set status = 'refunded'
  where payment_order_id = v_sub.payment_order_id and status = 'verified';

  if v_sub.listing_id is not null then
    update public.listings
    set status = 'inactive',
        subscription_status = 'refunded',
        payment_status = 'refunded',
        updated_at = now()
    where id = v_sub.listing_id;
    update public.property_units set is_active = false, updated_at = now() where listing_id = v_sub.listing_id;
  end if;

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (
    v_admin_clean, 'admin', 'subscription_refunded', 'subscription', v_sub.id::text,
    jsonb_build_object('refundRef', p_refund_reference, 'refundPaise', v_refund_paise, 'notes', p_notes)
  );

  return jsonb_build_object('ok', true, 'subscriptionId', v_sub.id, 'refundAmountPaise', v_refund_paise);
end;
$$;

-- K. Admin Plan & Campaign Management + Revenue Analytics RPCs
create or replace function public.admin_upsert_subscription_plan(
  p_phone text,
  p_session_token text,
  p_id text,
  p_selling_price_paise integer,
  p_original_price_paise integer,
  p_duration_days integer,
  p_property_limit integer,
  p_is_active boolean,
  p_free_plan_limit integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_plan public.subscription_plans%rowtype;
begin
  if not public.verify_admin_session(v_admin_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  select * into v_plan from public.subscription_plans where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Plan not found.');
  end if;

  update public.subscription_plans
  set selling_price_paise = greatest(0, coalesce(p_selling_price_paise, selling_price_paise)),
      original_price_paise = greatest(0, coalesce(p_original_price_paise, original_price_paise)),
      duration_days = greatest(0, coalesce(p_duration_days, duration_days)),
      property_limit = greatest(0, coalesce(p_property_limit, property_limit)),
      is_active = coalesce(p_is_active, is_active),
      updated_at = now()
  where id = p_id;

  if p_id = 'free' and p_free_plan_limit is not null then
    update public.platform_settings
    set free_plan_property_limit = greatest(0, p_free_plan_limit),
        free_plan_enabled = coalesce(p_is_active, free_plan_enabled),
        updated_at = now()
    where id = 'default';
  end if;

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (v_admin_clean, 'admin', 'plan_updated', 'plan', p_id, jsonb_build_object('sellingPaise', p_selling_price_paise, 'propertyLimit', p_property_limit, 'isActive', p_is_active));

  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;

create or replace function public.admin_manage_campaign(
  p_phone text,
  p_session_token text,
  p_code text default 'HIM25',
  p_is_active boolean default true,
  p_manual_paused boolean default false,
  p_banner_enabled boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_code text := upper(trim(coalesce(p_code, 'HIM25')));
  v_coupon public.coupons%rowtype;
begin
  if not public.verify_admin_session(v_admin_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  -- Preserve historical redemption counts; only toggle active/pause/banner state
  update public.coupons
  set is_active = coalesce(p_is_active, is_active),
      manual_paused = coalesce(p_manual_paused, manual_paused),
      banner_enabled = coalesce(p_banner_enabled, banner_enabled),
      auto_deactivated_at = case when coalesce(p_is_active, false) = true and not coalesce(p_manual_paused, false) then null else auto_deactivated_at end,
      updated_at = now()
  where code = v_code
  returning * into v_coupon;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Coupon campaign not found.');
  end if;

  insert into public.subscription_audit_logs (actor_phone, actor_role, action, entity_type, entity_id, details)
  values (v_admin_clean, 'admin', 'campaign_updated', 'coupon', v_code, jsonb_build_object('isActive', v_coupon.is_active, 'manualPaused', v_coupon.manual_paused, 'bannerEnabled', v_coupon.banner_enabled));

  return jsonb_build_object('ok', true, 'code', v_coupon.code, 'isActive', v_coupon.is_active, 'manualPaused', v_coupon.manual_paused, 'usedCount', v_coupon.used_count);
end;
$$;

create or replace function public.admin_get_revenue_analytics(
  p_phone text,
  p_session_token text,
  p_start_date date default null,
  p_end_date date default null,
  p_plan_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_start timestamptz := coalesce(p_start_date::timestamptz, now() - interval '365 days');
  v_end timestamptz := coalesce((p_end_date + 1)::timestamptz, now() + interval '1 day');
  v_plan_filter text := nullif(trim(coalesce(p_plan_code, '')), '');
  v_summary jsonb;
  v_package_mix jsonb := '[]'::jsonb;
  v_monthly_series jsonb := '[]'::jsonb;
  v_transactions jsonb := '[]'::jsonb;
  v_redemptions jsonb := '[]'::jsonb;
  v_reservations jsonb := '[]'::jsonb;
  v_subscriptions jsonb := '[]'::jsonb;
  v_plans jsonb := '[]'::jsonb;
  v_campaign jsonb;
begin
  if not public.verify_admin_session(v_admin_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  perform public.release_expired_coupon_reservations('HIM25');
  perform public.expire_subscriptions();

  with scoped_txns as (
    select
      pt.*,
      po.plan_id,
      po.coupon_code,
      po.regular_price_paise,
      po.coupon_discount_paise,
      sp.category as plan_category,
      sp.name as plan_name
    from public.payment_transactions pt
    join public.payment_orders po on po.id = pt.payment_order_id
    join public.subscription_plans sp on sp.id = po.plan_id
    where pt.created_at >= v_start
      and pt.created_at < v_end
      and (v_plan_filter is null or po.plan_id = v_plan_filter)
  )
  select jsonb_build_object(
    'grossCollectionsPaise', coalesce(sum(amount_paise) filter (where status in ('verified', 'refunded')), 0),
    'netCollectionsPaise', coalesce(sum(amount_paise) filter (where status = 'verified'), 0),
    'refundsTotalPaise', coalesce((select sum(refund_amount_paise) from public.owner_subscriptions where refund_status = 'refunded' and refunded_at >= v_start and refunded_at < v_end), 0),
    'gatewayFeesPaise', coalesce(sum(gateway_fee_paise) filter (where status = 'verified'), 0),
    'taxesPaise', coalesce(sum(gateway_tax_paise) filter (where status = 'verified'), 0),
    'successfulTxnsCount', count(*) filter (where status = 'verified'),
    'failedTxnsCount', count(*) filter (where status = 'failed'),
    'pendingOrdersCount', (select count(*) from public.payment_orders where status in ('created', 'attempted') and created_at >= v_start and created_at < v_end),
    'avgRevenuePerPurchasePaise', coalesce(round(avg(amount_paise) filter (where status = 'verified')), 0),
    'individualRevenuePaise', coalesce(sum(amount_paise) filter (where status = 'verified' and plan_category = 'individual'), 0),
    'professionalRevenuePaise', coalesce(sum(amount_paise) filter (where status = 'verified' and plan_category = 'professional'), 0),
    'monthlyRevenue30dPaise', coalesce(sum(amount_paise) filter (where status = 'verified' and verified_at >= now() - interval '30 days'), 0),
    'annualRevenue365dPaise', coalesce(sum(amount_paise) filter (where status = 'verified' and verified_at >= now() - interval '365 days'), 0),
    'him25DiscountTotalPaise', coalesce(sum(coupon_discount_paise) filter (where status = 'verified' and coupon_code = 'HIM25'), 0),
    'him25GeneratedPaise', coalesce(sum(amount_paise) filter (where status = 'verified' and coupon_code = 'HIM25'), 0),
    'nonCouponGeneratedPaise', coalesce(sum(amount_paise) filter (where status = 'verified' and coupon_code = ''), 0),
    'activeSubscriptionsCount', (select count(*) from public.owner_subscriptions where status = 'active'),
    'pendingApprovalSubscriptionsCount', (select count(*) from public.owner_subscriptions where status = 'paid_pending_approval'),
    'expiredSubscriptionsCount', (select count(*) from public.owner_subscriptions where status = 'expired'),
    'paidOwnersCount', (select count(distinct owner_phone) from public.owner_subscriptions where amount_paid_paise > 0 and status in ('active', 'paid_pending_approval', 'expired')),
    'freeOwnersCount', (select count(distinct l.created_by_phone) from public.listings l where l.status in ('pending','approved') and (l.listing_plan = 'free' or l.subscription_id is null))
  ) into v_summary
  from scoped_txns;

  select coalesce(jsonb_agg(jsonb_build_object(
    'planCode', pkg.id,
    'planName', pkg.name,
    'category', pkg.category,
    'purchasesCount', pkg.purchases_count,
    'revenuePaise', pkg.revenue_paise,
    'discountPaise', pkg.discount_paise
  ) order by pkg.sort_order asc), '[]'::jsonb)
  into v_package_mix
  from (
    select
      sp.id,
      sp.name,
      sp.category,
      sp.sort_order,
      count(pt.id) filter (where pt.status = 'verified') as purchases_count,
      coalesce(sum(pt.amount_paise) filter (where pt.status = 'verified'), 0) as revenue_paise,
      coalesce(sum(po.coupon_discount_paise) filter (where pt.status = 'verified'), 0) as discount_paise
    from public.subscription_plans sp
    left join public.payment_orders po on po.plan_id = sp.id and po.created_at >= v_start and po.created_at < v_end
    left join public.payment_transactions pt on pt.payment_order_id = po.id
    where sp.is_public = true
    group by sp.id, sp.name, sp.category, sp.sort_order
  ) pkg;

  select coalesce(jsonb_agg(m order by m.month_key asc), '[]'::jsonb)
  into v_monthly_series
  from (
    select
      to_char(date_trunc('month', coalesce(pt.verified_at, pt.created_at)), 'YYYY-MM') as month_key,
      count(*) filter (where pt.status = 'verified') as paid_purchases,
      coalesce(sum(pt.amount_paise) filter (where pt.status = 'verified'), 0) as total_paise,
      coalesce(sum(pt.amount_paise) filter (where pt.status = 'verified' and po.coupon_code = 'HIM25'), 0) as him25_paise,
      coalesce(sum(pt.amount_paise) filter (where pt.status = 'verified' and po.coupon_code = ''), 0) as regular_paise
    from public.payment_transactions pt
    join public.payment_orders po on po.id = pt.payment_order_id
    where pt.created_at >= v_start and pt.created_at < v_end
    group by 1
  ) m;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pt.id,
    'paymentOrderId', pt.payment_order_id,
    'subscriptionId', pt.subscription_id,
    'ownerPhone', pt.owner_phone,
    'planCode', po.plan_id,
    'planName', sp.name,
    'couponCode', po.coupon_code,
    'regularPricePaise', po.regular_price_paise,
    'discountPaise', po.coupon_discount_paise,
    'amountPaise', pt.amount_paise,
    'gateway', pt.gateway,
    'razorpayOrderId', pt.razorpay_order_id,
    'razorpayPaymentId', pt.razorpay_payment_id,
    'status', pt.status,
    'verificationSource', pt.verification_source,
    'failureReason', pt.failure_reason,
    'verifiedAt', pt.verified_at,
    'createdAt', pt.created_at
  ) order by pt.created_at desc), '[]'::jsonb)
  into v_transactions
  from public.payment_transactions pt
  join public.payment_orders po on po.id = pt.payment_order_id
  join public.subscription_plans sp on sp.id = po.plan_id
  where pt.created_at >= v_start and pt.created_at < v_end
    and (v_plan_filter is null or po.plan_id = v_plan_filter);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', os.id,
    'ownerPhone', os.owner_phone,
    'planCode', os.plan_code,
    'planName', sp.name,
    'listingId', os.listing_id,
    'status', os.status,
    'propertyLimit', os.property_limit,
    'regularPricePaise', os.regular_price_paise,
    'discountPaise', os.discount_paise,
    'amountPaidPaise', os.amount_paid_paise,
    'couponCode', os.coupon_code,
    'paymentRef', os.payment_ref,
    'activatedAt', os.activated_at,
    'expiresAt', os.expires_at,
    'refundStatus', os.refund_status,
    'refundReference', os.refund_reference,
    'refundAmountPaise', os.refund_amount_paise,
    'createdAt', os.created_at
  ) order by os.created_at desc), '[]'::jsonb)
  into v_subscriptions
  from public.owner_subscriptions os
  join public.subscription_plans sp on sp.id = os.plan_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', cr.id,
    'couponCode', cr.coupon_code,
    'ownerPhone', cr.owner_phone,
    'ownerName', coalesce(o.owner_name, u.full_name, cr.owner_phone),
    'planCode', cr.plan_code,
    'regularPricePaise', cr.regular_price_paise,
    'discountPaise', cr.discount_paise,
    'finalAmountPaise', cr.final_amount_paise,
    'redeemedAt', cr.redeemed_at
  ) order by cr.redeemed_at desc), '[]'::jsonb)
  into v_redemptions
  from public.coupon_redemptions cr
  left join public.owners o on o.user_phone = cr.owner_phone
  left join public.users u on u.phone = cr.owner_phone;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'couponCode', r.coupon_code,
    'ownerPhone', r.owner_phone,
    'planCode', r.plan_code,
    'razorpayOrderId', r.razorpay_order_id,
    'status', r.status,
    'expiresAt', r.expires_at,
    'releasedReason', r.released_reason,
    'createdAt', r.created_at
  ) order by r.created_at desc), '[]'::jsonb)
  into v_reservations
  from (
    select * from public.coupon_reservations order by created_at desc limit 100
  ) r;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'category', p.category,
    'originalPricePaise', p.original_price_paise,
    'sellingPricePaise', p.selling_price_paise,
    'durationDays', p.duration_days,
    'propertyLimit', p.property_limit,
    'isActive', p.is_active,
    'isPublic', p.is_public
  ) order by p.sort_order asc), '[]'::jsonb)
  into v_plans
  from public.subscription_plans p
  where p.category <> 'enterprise';

  select jsonb_build_object(
    'code', c.code,
    'isActive', c.is_active,
    'manualPaused', c.manual_paused,
    'bannerEnabled', c.banner_enabled,
    'maxUses', c.max_uses,
    'usedCount', c.used_count,
    'remainingSlots', greatest(0, c.max_uses - c.used_count),
    'activeReservations', (select count(*) from public.coupon_reservations cr2 where cr2.coupon_code = c.code and cr2.status = 'reserved' and cr2.expires_at > now()),
    'autoDeactivatedAt', c.auto_deactivated_at
  ) into v_campaign
  from public.coupons c where c.code = 'HIM25';

  return jsonb_build_object(
    'ok', true,
    'summary', v_summary,
    'packageMix', v_package_mix,
    'monthlySeries', v_monthly_series,
    'transactions', v_transactions,
    'subscriptions', v_subscriptions,
    'redemptions', v_redemptions,
    'reservations', v_reservations,
    'plans', v_plans,
    'campaign', v_campaign
  );
end;
$$;

-- L. Owner Subscription History & Dashboard Summary RPC
create or replace function public.owner_get_subscription_summary(
  p_phone text,
  p_session_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_usage jsonb;
  v_subs jsonb := '[]'::jsonb;
  v_txns jsonb := '[]'::jsonb;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login required.');
  end if;

  perform public.expire_subscriptions();
  v_usage := public.get_owner_property_slot_usage(v_clean);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', os.id,
    'planCode', os.plan_code,
    'planName', sp.name,
    'category', sp.category,
    'status', os.status,
    'propertyLimit', os.property_limit,
    'durationDays', os.duration_days,
    'regularPricePaise', os.regular_price_paise,
    'discountPaise', os.discount_paise,
    'amountPaidPaise', os.amount_paid_paise,
    'couponCode', os.coupon_code,
    'paymentRef', os.payment_ref,
    'activatedAt', os.activated_at,
    'expiresAt', os.expires_at,
    'daysRemaining', case
      when os.expires_at is not null then greatest(0, ceil(extract(epoch from (os.expires_at - now())) / 86400.0)::integer)
      else null
    end,
    'rejectionReason', os.rejection_reason,
    'refundStatus', os.refund_status,
    'refundReference', os.refund_reference,
    'refundAmountPaise', os.refund_amount_paise,
    'createdAt', os.created_at
  ) order by os.created_at desc), '[]'::jsonb)
  into v_subs
  from public.owner_subscriptions os
  join public.subscription_plans sp on sp.id = os.plan_id
  where os.owner_phone = v_clean;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pt.id,
    'paymentOrderId', pt.payment_order_id,
    'planCode', po.plan_id,
    'planName', sp.name,
    'regularPricePaise', po.regular_price_paise,
    'discountPaise', po.coupon_discount_paise,
    'amountPaise', pt.amount_paise,
    'couponCode', po.coupon_code,
    'razorpayOrderId', pt.razorpay_order_id,
    'razorpayPaymentId', pt.razorpay_payment_id,
    'status', pt.status,
    'failureReason', pt.failure_reason,
    'verifiedAt', pt.verified_at,
    'createdAt', pt.created_at
  ) order by pt.created_at desc), '[]'::jsonb)
  into v_txns
  from public.payment_transactions pt
  join public.payment_orders po on po.id = pt.payment_order_id
  join public.subscription_plans sp on sp.id = po.plan_id
  where pt.owner_phone = v_clean;

  return jsonb_build_object(
    'ok', true,
    'slotUsage', v_usage,
    'subscriptions', v_subs,
    'transactions', v_txns
  );
end;
$$;

-- M. Expire overdue subscriptions + linked properties + expired coupon reservations
create or replace function public.expire_subscriptions()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer := 0;
begin
  perform public.release_expired_coupon_reservations('HIM25');

  with expired_subs as (
    update public.owner_subscriptions
    set status = 'expired',
        updated_at = now()
    where status = 'active'
      and expires_at is not null
      and expires_at <= now()
    returning id
  ),
  upd_listings as (
    update public.listings l
    set status = 'inactive',
        subscription_status = 'expired',
        updated_at = now()
    from expired_subs es
    where l.subscription_id = es.id
      and l.status = 'approved'
  )
  select count(*) into v_count from expired_subs;

  perform public.expire_overdue_listings();
  return v_count;
end;
$$;

-- Update cron job 1 (if exists) to call expire_subscriptions()
do $$
begin
  if exists (select 1 from cron.job where jobid = 1) then
    perform cron.alter_job(job_id := 1, command := 'SELECT public.expire_subscriptions();');
  end if;
exception when others then
  null;
end $$;

-- N. Service-role permission lockdown on internal functions
revoke all on function public.internal_create_subscription_order_prep(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.internal_create_subscription_order_prep(text, text, text, text, text, text) to service_role;

revoke all on function public.internal_attach_razorpay_order_id(uuid, text) from public, anon, authenticated;
grant execute on function public.internal_attach_razorpay_order_id(uuid, text) to service_role;

revoke all on function public.internal_fail_subscription_payment(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.internal_fail_subscription_payment(text, text, text, text, uuid) to service_role;

revoke all on function public.internal_finalize_subscription_payment(text, text, text, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.internal_finalize_subscription_payment(text, text, text, integer, text, text, jsonb) to service_role;

revoke all on function public.expire_subscriptions() from public, anon, authenticated;
grant execute on function public.expire_subscriptions() to service_role, postgres;


-- O. Submit saved draft property using Free Listing OR an existing active/paid_pending_approval subscription slot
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
  v_used integer := 0;
  v_limit integer := 0;
  v_sub_id uuid;
  v_next_sub_status text := 'pending';
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login session required.');
  end if;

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

  -- Check currently used active/pending slots
  select count(distinct id) into v_used
  from public.listings l
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
    and l.status in ('pending', 'approved');

  if v_plan_code = 'free' then
    if not coalesce(v_cfg.free_plan_enabled, true) then
      return jsonb_build_object('ok', false, 'error', 'Free Listing is currently disabled.');
    end if;
    select * into v_plan from public.subscription_plans where id = 'free';
    v_limit := coalesce(v_cfg.free_plan_property_limit, v_plan.property_limit, 1);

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
      'ok', true,
      'id', v_listing.id,
      'status', 'pending',
      'planCode', 'free',
      'subscriptionId', v_sub_id,
      'message', 'Free listing submitted for admin approval.'
    );
  end if;

  -- Existing active or paid_pending_approval subscription slot path
  select * into v_sub
  from public.owner_subscriptions
  where owner_phone = v_clean
    and status in ('active', 'paid_pending_approval')
    and (expires_at is null or expires_at > now())
  order by case when status = 'active' then 0 else 1 end, property_limit desc, created_at desc
  limit 1
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'No active or paid subscription found. Please complete package payment first.');
  end if;

  if v_used >= v_sub.property_limit then
    return jsonb_build_object('ok', false, 'error', format('Your %s plan limit (%s / %s properties used) is reached. Upgrade your plan to add more properties.', v_sub.plan_code, v_used, v_sub.property_limit));
  end if;

  if v_sub.listing_id is null then
    update public.owner_subscriptions set listing_id = v_listing.id, updated_at = now() where id = v_sub.id;
  end if;

  v_next_sub_status := v_sub.status;

  update public.listings
  set status = 'pending',
      listing_plan = v_sub.plan_code,
      subscription_id = v_sub.id,
      subscription_status = v_next_sub_status,
      payment_status = 'paid',
      plan_expires_at = case when v_sub.status = 'active' then v_sub.expires_at else null end,
      rejection_reason = '',
      updated_at = now()
  where id = v_listing.id;

  return jsonb_build_object(
    'ok', true,
    'id', v_listing.id,
    'status', 'pending',
    'planCode', v_sub.plan_code,
    'subscriptionId', v_sub.id,
    'usedSlots', v_used + 1,
    'propertyLimit', v_sub.property_limit,
    'message', 'Property submitted for Admin approval using your subscription slot.'
  );
end;
$$;

-- P. Enforce property slot limit on owner reactivation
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
  v_next text;
  v_usage jsonb;
  v_used integer := 0;
  v_limit integer := 0;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified owner login session required.');
  end if;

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

  if not p_active then
    v_next := 'inactive';
  else
    if v_row.status = 'pending' or v_row.payment_status = 'pending_verification' or v_row.payment_status = 'rejected' then
      return jsonb_build_object('ok', false, 'error', 'This property is awaiting admin / payment verification.');
    end if;
    if v_row.plan_expires_at is not null and v_row.plan_expires_at <= now() then
      return jsonb_build_object('ok', false, 'error', 'Your listing subscription has expired. Please renew or choose a plan to reactivate.');
    end if;

    v_usage := public.get_owner_property_slot_usage(v_clean);
    v_limit := coalesce((v_usage->>'propertyLimit')::integer, 1);
    select count(distinct id) into v_used
    from public.listings l
    where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
      and l.status in ('pending', 'approved')
      and l.id <> v_row.id;

    if v_used >= v_limit then
      return jsonb_build_object('ok', false, 'error', format('Package limit reached (%s / %s properties active). Upgrade your plan to reactivate.', v_used, v_limit));
    end if;

    v_next := 'approved';
  end if;

  update public.listings
  set status = v_next, updated_at = now()
  where id = p_id;

  update public.property_units
  set is_active = (v_next = 'approved'), updated_at = now()
  where listing_id = p_id;

  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_next);
end;
$$;
