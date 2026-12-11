-- ============================================================================
-- HimNivas Production Backend Schema (Supabase PostgreSQL + Storage + RPC)
-- Applied to Supabase project: titllsdfzctwseikfcnl (ap-south-1)
-- ============================================================================

create table if not exists public.users (
  phone text primary key,
  full_name text not null,
  phone_verified boolean not null default false,
  is_admin boolean not null default false,
  verified_email text,
  session_token text,
  last_login_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.otp_sessions (
  phone text primary key,
  full_name text not null,
  otp_hash text not null,
  expires_at timestamptz not null,
  cooldown_until timestamptz not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.otp_sessions enable row level security;

create or replace function public.validate_indian_mobile(p_phone text)
returns boolean
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_asc text := '0123456789';
  v_desc text := '9876543210';
  v_sub text;
  i integer;
  v_unique integer;
begin
  if v_clean !~ '^[6-9][0-9]{9}$' then
    return false;
  end if;
  if v_clean ~ '(.)\1{4,}' then
    return false;
  end if;
  if v_clean ~ '00000$' then
    return false;
  end if;
  select count(distinct ch) into v_unique
  from regexp_split_to_table(v_clean, '') as ch;
  if v_unique < 3 then
    return false;
  end if;
  for i in 1..4 loop
    v_sub := substr(v_clean, i, 7);
    if position(v_sub in v_asc) > 0 or position(v_sub in v_desc) > 0 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create table if not exists public.listings (
  id text primary key,
  title text not null,
  area text not null,
  nearest_landmark_id text not null,
  lat double precision not null,
  lng double precision not null,
  gender text not null,
  room_type text not null,
  rent integer not null,
  deposit integer not null default 0,
  vacant_beds integer not null default 1,
  electricity text not null,
  gate_rule text not null,
  amenities jsonb not null default '{"geyser":true,"mess":false,"wifi":true,"heaterAllowed":true}'::jsonb,
  photos text[] not null default '{}',
  is_off_maps boolean not null default true,
  is_featured boolean not null default false,
  verified_vacant_today boolean not null default true,
  last_verified_text text not null default 'Verified Live',
  note text not null default '',
  owner_name text not null default '',
  owner_phone text not null default '',
  created_by_phone text not null default '',
  contact_clicks integer not null default 0,
  status text not null default 'approved' check (status in ('pending', 'approved', 'hidden')),
  is_verified boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_listings_created_at on public.listings (created_at desc);
create index if not exists idx_listings_status_created_at on public.listings (status, created_at desc);

create table if not exists public.listing_contacts (
  listing_id text primary key references public.listings(id) on delete cascade,
  owner_name text not null,
  owner_phone text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.student_passes (
  phone text primary key,
  student_name text,
  free_unlocks_used integer not null default 0,
  unlocked_ids text[] not null default '{}',
  pass_active boolean not null default false,
  pass_expires_at timestamptz,
  razorpay_payment_id text,
  updated_at timestamptz not null default now()
);

alter table public.users enable row level security;
alter table public.listings enable row level security;
alter table public.listing_contacts enable row level security;
alter table public.student_passes enable row level security;

create policy "Public read listings"
  on public.listings for select
  to anon, authenticated
  using (status = 'approved');

-- Direct delete on public.listings is intentionally blocked for anon/authenticated.
-- Only owners/creators matching phone can delete via delete_listing_by_owner RPC.

create or replace function public.register_student_login(p_name text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_email text := nullif(coalesce(auth.jwt()->>'email', ''), '');
begin
  if not public.validate_indian_mobile(v_clean) then
    raise exception 'Invalid Indian mobile number. Must be a real 10-digit number starting with 6, 7, 8, or 9.';
  end if;

  if auth.uid() is null then
    raise exception 'Real OTP verification required before registering.';
  end if;

  insert into public.users (phone, full_name, phone_verified, verified_email, last_login_at)
  values (v_clean, trim(p_name), false, v_email, now())
  on conflict (phone) do update
    set full_name = excluded.full_name,
        verified_email = coalesce(excluded.verified_email, public.users.verified_email),
        last_login_at = now();

  return jsonb_build_object('ok', true, 'phone', v_clean, 'name', trim(p_name), 'email', v_email);
end;
$$;

grant execute on function public.register_student_login(text, text) to authenticated;
revoke execute on function public.register_student_login(text, text) from anon;

create table if not exists public.contact_events (
  id bigint generated always as identity primary key,
  listing_id text not null references public.listings(id) on delete cascade,
  channel text not null default 'whatsapp',
  created_at timestamptz not null default now()
);

alter table public.contact_events enable row level security;

create table if not exists public.hp_community_pois (
  id text primary key,
  name text not null,
  cat text not null check (cat in ('university','college','coaching','library','organisation')),
  place text not null,
  lat double precision not null,
  lng double precision not null,
  submitted_by_phone text not null,
  created_at timestamptz not null default now()
);

alter table public.hp_community_pois enable row level security;

create policy "Public read community pois"
  on public.hp_community_pois for select
  to anon, authenticated
  using (true);

create or replace function public.verify_user_session(p_phone text, p_session_token text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_tok text := trim(coalesce(p_session_token, ''));
begin
  if v_clean = '' or v_tok = '' then
    return false;
  end if;
  return exists (
    select 1
    from public.users u
    where u.phone = v_clean
      and u.phone_verified = true
      and u.session_token = v_tok
  );
end;
$$;

revoke all on function public.verify_user_session(text, text) from public, anon, authenticated;

create or replace function public.create_listing_with_contact(
  p_id text,
  p_title text,
  p_area text,
  p_nearest_landmark_id text,
  p_lat double precision,
  p_lng double precision,
  p_gender text,
  p_room_type text,
  p_rent integer,
  p_deposit integer,
  p_vacant_beds integer,
  p_electricity text,
  p_gate_rule text,
  p_amenities jsonb,
  p_owner_name text,
  p_owner_phone text,
  p_photos text[],
  p_is_off_maps boolean,
  p_is_featured boolean,
  p_verified_vacant_today boolean,
  p_last_verified_text text,
  p_note text,
  p_created_by_phone text default '',
  p_session_token text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner_clean text := regexp_replace(coalesce(p_owner_phone, ''), '\D', '', 'g');
  v_creator_clean text := coalesce(nullif(regexp_replace(coalesce(p_created_by_phone, ''), '\D', '', 'g'), ''), v_owner_clean);
  v_auto_approve boolean := true;
  v_status text := 'approved';
begin
  if not public.validate_indian_mobile(v_owner_clean) then
    raise exception 'Invalid owner WhatsApp/mobile number. Must be a real 10-digit Indian mobile number.';
  end if;

  if not public.verify_user_session(v_creator_clean, p_session_token) then
    raise exception 'Verified mobile login session required to publish a property.';
  end if;

  if p_lat < 30.25 or p_lat > 33.45 or p_lng < 75.45 or p_lng > 79.15 then
    raise exception 'HimNivas currently accepts properties inside Himachal Pradesh only.';
  end if;

  select coalesce(auto_approve_listings, true)
  into v_auto_approve
  from public.platform_settings
  where id = 'default';

  v_status := case when coalesce(v_auto_approve, true) then 'approved' else 'pending' end;

  insert into public.listings (
    id, title, area, nearest_landmark_id, lat, lng, gender, room_type,
    rent, deposit, vacant_beds, electricity, gate_rule, amenities,
    owner_name, owner_phone, created_by_phone,
    photos, is_off_maps, is_featured, verified_vacant_today, last_verified_text, note,
    status, is_verified
  ) values (
    p_id, trim(p_title), trim(p_area), coalesce(p_nearest_landmark_id, 'custom'), p_lat, p_lng, p_gender, p_room_type,
    p_rent, p_deposit, p_vacant_beds, trim(p_electricity), trim(p_gate_rule), coalesce(p_amenities, '{}'::jsonb),
    trim(p_owner_name), v_owner_clean, v_creator_clean,
    coalesce(p_photos, '{}'::text[]), coalesce(p_is_off_maps, true), false,
    (p_vacant_beds > 0), coalesce(p_last_verified_text, 'Verified Live'), coalesce(p_note, ''),
    v_status, false
  );

  insert into public.listing_contacts (listing_id, owner_name, owner_phone)
  values (p_id, trim(p_owner_name), v_owner_clean)
  on conflict (listing_id) do update
    set owner_name = excluded.owner_name,
        owner_phone = excluded.owner_phone;

  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_status);
end;
$$;

grant execute on function public.create_listing_with_contact(
  text, text, text, text, double precision, double precision, text, text,
  integer, integer, integer, text, text, jsonb, text, text, text[],
  boolean, boolean, boolean, text, text, text, text
) to anon, authenticated;

create or replace function public.delete_listing_by_owner(p_id text, p_phone text, p_session_token text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_deleted integer := 0;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('deleted', false, 'error', 'Verified owner login session required.');
  end if;

  delete from public.listings
  where id = p_id
    and (created_by_phone = v_clean or owner_phone = v_clean);

  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    return jsonb_build_object('deleted', false, 'error', 'Only the verified owner who listed this property can remove it.');
  end if;

  return jsonb_build_object('deleted', true, 'id', p_id);
end;
$$;

grant execute on function public.delete_listing_by_owner(text, text, text) to anon, authenticated;

create or replace function public.update_listing_by_owner(
  p_id text,
  p_phone text,
  p_session_token text,
  p_rent integer,
  p_vacant_beds integer,
  p_electricity text,
  p_gate_rule text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_row public.listings%rowtype;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('updated', false, 'error', 'Verified owner login session required.');
  end if;

  if p_rent < 1000 or p_rent > 100000 then
    return jsonb_build_object('updated', false, 'error', 'Rent must be between ₹1,000 and ₹1,00,000.');
  end if;

  if p_vacant_beds < 0 or p_vacant_beds > 100 then
    return jsonb_build_object('updated', false, 'error', 'Vacant beds must be 0 or higher.');
  end if;

  update public.listings
  set
    rent = p_rent,
    vacant_beds = p_vacant_beds,
    electricity = coalesce(nullif(trim(p_electricity), ''), electricity),
    gate_rule = coalesce(nullif(trim(p_gate_rule), ''), gate_rule),
    verified_vacant_today = (p_vacant_beds > 0),
    last_verified_text = case
      when p_vacant_beds > 0 then 'Verified Vacant · Updated Today'
      else 'Waitlist / Full · Updated Today'
    end
  where id = p_id
    and (created_by_phone = v_clean or owner_phone = v_clean)
  returning * into v_row;

  if not found then
    return jsonb_build_object('updated', false, 'error', 'Only the verified owner who listed this property can edit it.');
  end if;

  return jsonb_build_object(
    'updated', true,
    'id', v_row.id,
    'rent', v_row.rent,
    'vacantBeds', v_row.vacant_beds,
    'electricity', v_row.electricity,
    'gateRule', v_row.gate_rule,
    'verifiedVacantToday', v_row.verified_vacant_today,
    'lastVerifiedText', v_row.last_verified_text
  );
end;
$$;

grant execute on function public.update_listing_by_owner(text, text, text, integer, integer, text, text) to anon, authenticated;

create or replace function public.record_listing_contact_click(
  p_listing_id text,
  p_channel text default 'whatsapp'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clicks integer := 0;
  v_chan text := case when lower(coalesce(p_channel, '')) = 'call' then 'call' else 'whatsapp' end;
begin
  update public.listings
  set contact_clicks = contact_clicks + 1
  where id = p_listing_id
  returning contact_clicks into v_clicks;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Listing not found');
  end if;

  insert into public.contact_events (listing_id, channel)
  values (p_listing_id, v_chan);

  return jsonb_build_object('ok', true, 'contactClicks', v_clicks);
end;
$$;

grant execute on function public.record_listing_contact_click(text, text) to anon, authenticated;

create or replace function public.add_hp_community_poi(
  p_name text,
  p_cat text,
  p_place text,
  p_lat double precision,
  p_lng double precision,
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
  v_cat text := lower(trim(coalesce(p_cat, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_place text := trim(coalesce(p_place, ''));
  v_id text := 'hp-user-' || floor(extract(epoch from now()) * 1000)::bigint::text;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Please sign in with Mobile OTP to add a missing coaching or library.');
  end if;

  if length(v_name) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid institute/library name (min 3 chars).');
  end if;

  if v_cat not in ('university','college','coaching','library','organisation') then
    return jsonb_build_object('ok', false, 'error', 'Invalid category.');
  end if;

  if p_lat < 30.25 or p_lat > 33.45 or p_lng < 75.45 or p_lng > 79.15 then
    return jsonb_build_object('ok', false, 'error', 'Location must be inside Himachal Pradesh.');
  end if;

  insert into public.hp_community_pois (id, name, cat, place, lat, lng, submitted_by_phone)
  values (v_id, v_name, v_cat, v_place, round(p_lat::numeric, 5)::double precision, round(p_lng::numeric, 5)::double precision, v_clean);

  return jsonb_build_object(
    'ok', true,
    'poi', jsonb_build_object(
      'id', v_id,
      'name', v_name,
      'cat', v_cat,
      'place', v_place,
      'lat', round(p_lat::numeric, 5)::double precision,
      'lng', round(p_lng::numeric, 5)::double precision
    )
  );
end;
$$;

grant execute on function public.add_hp_community_poi(text, text, text, double precision, double precision, text, text) to anon, authenticated;

create or replace function public.unlock_owner_contact(p_listing_id text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pass public.student_passes%rowtype;
  v_contact public.listing_contacts%rowtype;
  v_pass_valid boolean := false;
begin
  select * into v_contact from public.listing_contacts where listing_id = p_listing_id;
  if not found then
    return jsonb_build_object('granted', false, 'error', 'Listing contact not found');
  end if;

  insert into public.student_passes (phone)
  values (p_phone)
  on conflict (phone) do nothing;

  select * into v_pass from public.student_passes where phone = p_phone for update;

  if v_pass.pass_active and v_pass.pass_expires_at is not null and v_pass.pass_expires_at > now() then
    v_pass_valid := true;
  elsif v_pass.pass_active and (v_pass.pass_expires_at is null or v_pass.pass_expires_at <= now()) then
    update public.student_passes set pass_active = false, pass_expires_at = null where phone = p_phone;
    v_pass.pass_active := false;
  end if;

  if v_pass_valid or (p_listing_id = any(v_pass.unlocked_ids)) then
    return jsonb_build_object(
      'granted', true,
      'mode', 'already_unlocked',
      'ownerName', v_contact.owner_name,
      'ownerPhone', v_contact.owner_phone,
      'passState', jsonb_build_object(
        'freeUnlocksUsed', v_pass.free_unlocks_used,
        'unlockedIds', to_jsonb(v_pass.unlocked_ids),
        'passActive', v_pass_valid,
        'passExpiresAt', case when v_pass_valid then extract(epoch from v_pass.pass_expires_at) * 1000 else null end
      )
    );
  end if;

  if v_pass.free_unlocks_used < 1 then
    update public.student_passes
    set
      free_unlocks_used = free_unlocks_used + 1,
      unlocked_ids = array_append(unlocked_ids, p_listing_id),
      updated_at = now()
    where phone = p_phone
    returning * into v_pass;

    return jsonb_build_object(
      'granted', true,
      'mode', 'free_unlock',
      'ownerName', v_contact.owner_name,
      'ownerPhone', v_contact.owner_phone,
      'passState', jsonb_build_object(
        'freeUnlocksUsed', v_pass.free_unlocks_used,
        'unlockedIds', to_jsonb(v_pass.unlocked_ids),
        'passActive', false,
        'passExpiresAt', null
      )
    );
  end if;

  return jsonb_build_object(
    'granted', false,
    'mode', 'requires_pass',
    'passState', jsonb_build_object(
      'freeUnlocksUsed', v_pass.free_unlocks_used,
      'unlockedIds', to_jsonb(v_pass.unlocked_ids),
      'passActive', false,
      'passExpiresAt', null
    )
  );
end;
$$;

grant execute on function public.unlock_owner_contact(text, text) to anon, authenticated;

create or replace function public.get_student_state(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pass public.student_passes%rowtype;
  v_pass_valid boolean := false;
  v_contacts jsonb := '{}'::jsonb;
begin
  select * into v_pass from public.student_passes where phone = p_phone;
  if not found then
    return jsonb_build_object(
      'freeUnlocksUsed', 0,
      'unlockedIds', '[]'::jsonb,
      'passActive', false,
      'passExpiresAt', null,
      'contacts', '{}'::jsonb
    );
  end if;

  if v_pass.pass_active and v_pass.pass_expires_at is not null and v_pass.pass_expires_at > now() then
    v_pass_valid := true;
    select coalesce(jsonb_object_agg(listing_id, jsonb_build_object('ownerName', owner_name, 'ownerPhone', owner_phone)), '{}'::jsonb)
    into v_contacts
    from public.listing_contacts;
  else
    select coalesce(jsonb_object_agg(listing_id, jsonb_build_object('ownerName', owner_name, 'ownerPhone', owner_phone)), '{}'::jsonb)
    into v_contacts
    from public.listing_contacts
    where listing_id = any(v_pass.unlocked_ids);
  end if;

  return jsonb_build_object(
    'freeUnlocksUsed', v_pass.free_unlocks_used,
    'unlockedIds', to_jsonb(v_pass.unlocked_ids),
    'passActive', v_pass_valid,
    'passExpiresAt', case when v_pass_valid then extract(epoch from v_pass.pass_expires_at) * 1000 else null end,
    'contacts', v_contacts
  );
end;
$$;

grant execute on function public.get_student_state(text) to anon, authenticated;

create or replace function public.activate_student_pass(p_phone text, p_payment_id text default 'upi_direct')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_exp timestamptz := now() + interval '7 days';
  v_pass public.student_passes%rowtype;
begin
  insert into public.student_passes (phone, pass_active, pass_expires_at, razorpay_payment_id, updated_at)
  values (p_phone, true, v_exp, p_payment_id, now())
  on conflict (phone) do update
    set pass_active = true,
        pass_expires_at = v_exp,
        razorpay_payment_id = excluded.razorpay_payment_id,
        updated_at = now()
  returning * into v_pass;

  return jsonb_build_object(
    'freeUnlocksUsed', v_pass.free_unlocks_used,
    'unlockedIds', to_jsonb(v_pass.unlocked_ids),
    'passActive', true,
    'passExpiresAt', extract(epoch from v_pass.pass_expires_at) * 1000
  );
end;
$$;

grant execute on function public.activate_student_pass(text, text) to anon, authenticated;

insert into storage.buckets (id, name, public)
values ('room-photos', 'room-photos', true)
on conflict (id) do nothing;

create policy "Public read room photos"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'room-photos');

create policy "Public upload room photos"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'room-photos');

create policy "Public update room photos"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'room-photos')
  with check (bucket_id = 'room-photos');

-- ============================================================================
-- Founder Admin Panel: Settings, RLS Indexes & Secure Admin RPCs
-- ============================================================================

create index if not exists idx_contact_events_listing_id
  on public.contact_events (listing_id);

create table if not exists public.platform_settings (
  id text primary key,
  auto_approve_listings boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

insert into public.platform_settings (id, auto_approve_listings)
values ('default', true)
on conflict (id) do nothing;

create or replace function public.verify_admin_session(p_phone text, p_session_token text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_tok text := trim(coalesce(p_session_token, ''));
begin
  if v_clean = '' or v_tok = '' then
    return false;
  end if;
  return exists (
    select 1
    from public.users u
    where u.phone = v_clean
      and u.phone_verified = true
      and u.session_token = v_tok
      and u.is_admin = true
  );
end;
$$;

revoke all on function public.verify_admin_session(text, text) from public, anon, authenticated;

create or replace function public.admin_get_dashboard(p_phone text, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_auto_approve boolean := true;
  v_updated_at timestamptz;
  v_total_users integer := 0;
  v_verified_users integer := 0;
  v_pg_owners integer := 0;
  v_students integer := 0;
  v_total_listings integer := 0;
  v_approved_listings integer := 0;
  v_pending_listings integer := 0;
  v_hidden_listings integer := 0;
  v_featured_listings integer := 0;
  v_full_listings integer := 0;
  v_total_clicks integer := 0;
  v_whatsapp_clicks integer := 0;
  v_call_clicks integer := 0;
  v_pois_count integer := 0;
  v_listings jsonb := '[]'::jsonb;
  v_users jsonb := '[]'::jsonb;
  v_pois jsonb := '[]'::jsonb;
  v_leads jsonb := '[]'::jsonb;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized. Founder mobile verification required.');
  end if;

  select auto_approve_listings, updated_at
  into v_auto_approve, v_updated_at
  from public.platform_settings
  where id = 'default';

  select count(*), count(*) filter (where phone_verified = true)
  into v_total_users, v_verified_users
  from public.users;

  with owner_phones as (
    select distinct nullif(trim(created_by_phone), '') as phone from public.listings
    union
    select distinct nullif(trim(owner_phone), '') as phone from public.listings
  )
  select count(*) filter (where phone is not null)
  into v_pg_owners
  from owner_phones;

  with owner_phones as (
    select distinct nullif(trim(created_by_phone), '') as phone from public.listings
    union
    select distinct nullif(trim(owner_phone), '') as phone from public.listings
  )
  select count(*)
  into v_students
  from public.users u
  where u.is_admin = false
    and not exists (select 1 from owner_phones o where o.phone = u.phone);

  select
    count(*),
    count(*) filter (where status = 'approved'),
    count(*) filter (where status = 'pending'),
    count(*) filter (where status = 'hidden'),
    count(*) filter (where is_featured = true),
    count(*) filter (where vacant_beds <= 0),
    coalesce(sum(contact_clicks), 0)
  into
    v_total_listings,
    v_approved_listings,
    v_pending_listings,
    v_hidden_listings,
    v_featured_listings,
    v_full_listings,
    v_total_clicks
  from public.listings;

  select
    count(*) filter (where channel = 'whatsapp'),
    count(*) filter (where channel = 'call')
  into v_whatsapp_clicks, v_call_clicks
  from public.contact_events;

  select count(*) into v_pois_count from public.hp_community_pois;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id,
    'title', l.title,
    'area', l.area,
    'gender', l.gender,
    'roomType', l.room_type,
    'rent', l.rent,
    'deposit', l.deposit,
    'vacantBeds', l.vacant_beds,
    'electricity', l.electricity,
    'gateRule', l.gate_rule,
    'ownerName', l.owner_name,
    'ownerPhone', l.owner_phone,
    'createdByPhone', l.created_by_phone,
    'status', l.status,
    'isFeatured', l.is_featured,
    'isVerified', l.is_verified,
    'isOffMaps', l.is_off_maps,
    'contactClicks', l.contact_clicks,
    'photos', to_jsonb(l.photos),
    'createdAt', l.created_at
  ) order by l.created_at desc), '[]'::jsonb)
  into v_listings
  from public.listings l;

  select coalesce(jsonb_agg(jsonb_build_object(
    'phone', u.phone,
    'fullName', u.full_name,
    'phoneVerified', u.phone_verified,
    'isAdmin', u.is_admin,
    'lastLoginAt', u.last_login_at,
    'createdAt', u.created_at,
    'listingsCount', (
      select count(*) from public.listings l
      where l.created_by_phone = u.phone or l.owner_phone = u.phone
    )
  ) order by u.last_login_at desc), '[]'::jsonb)
  into v_users
  from public.users u;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'cat', p.cat,
    'place', p.place,
    'lat', p.lat,
    'lng', p.lng,
    'submittedByPhone', p.submitted_by_phone,
    'createdAt', p.created_at
  ) order by p.created_at desc), '[]'::jsonb)
  into v_pois
  from public.hp_community_pois p;

  select coalesce(jsonb_agg(lead_row), '[]'::jsonb)
  into v_leads
  from (
    select jsonb_build_object(
      'id', ce.id,
      'listingId', ce.listing_id,
      'listingTitle', coalesce(l.title, ce.listing_id),
      'area', coalesce(l.area, ''),
      'ownerPhone', coalesce(l.owner_phone, ''),
      'channel', ce.channel,
      'createdAt', ce.created_at
    ) as lead_row
    from public.contact_events ce
    left join public.listings l on l.id = ce.listing_id
    order by ce.created_at desc
    limit 50
  ) sub;

  return jsonb_build_object(
    'ok', true,
    'settings', jsonb_build_object(
      'autoApproveListings', coalesce(v_auto_approve, true),
      'updatedAt', v_updated_at
    ),
    'stats', jsonb_build_object(
      'totalUsers', v_total_users,
      'verifiedUsers', v_verified_users,
      'pgOwnersCount', v_pg_owners,
      'studentsCount', v_students,
      'totalListings', v_total_listings,
      'approvedListings', v_approved_listings,
      'pendingListings', v_pending_listings,
      'hiddenListings', v_hidden_listings,
      'featuredListings', v_featured_listings,
      'fullListings', v_full_listings,
      'totalContactClicks', v_total_clicks,
      'whatsappClicks', v_whatsapp_clicks,
      'callClicks', v_call_clicks,
      'communityPoisCount', v_pois_count
    ),
    'listings', v_listings,
    'users', v_users,
    'communityPois', v_pois,
    'recentLeads', v_leads
  );
end;
$$;

grant execute on function public.admin_get_dashboard(text, text) to anon, authenticated;

create or replace function public.admin_set_auto_approve(
  p_phone text,
  p_session_token text,
  p_auto_approve boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  insert into public.platform_settings (id, auto_approve_listings, updated_at)
  values ('default', coalesce(p_auto_approve, true), now())
  on conflict (id) do update
    set auto_approve_listings = coalesce(p_auto_approve, true),
        updated_at = now();

  return jsonb_build_object('ok', true, 'autoApproveListings', coalesce(p_auto_approve, true));
end;
$$;

grant execute on function public.admin_set_auto_approve(text, text, boolean) to anon, authenticated;

create or replace function public.admin_update_listing(
  p_phone text,
  p_session_token text,
  p_listing_id text,
  p_status text default null,
  p_is_featured boolean default null,
  p_is_verified boolean default null,
  p_rent integer default null,
  p_vacant_beds integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.listings%rowtype;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  if p_status is not null and p_status not in ('pending', 'approved', 'hidden') then
    return jsonb_build_object('ok', false, 'error', 'Invalid status.');
  end if;

  if p_rent is not null and (p_rent < 500 or p_rent > 100000) then
    return jsonb_build_object('ok', false, 'error', 'Rent must be between ₹500 and ₹1,00,000.');
  end if;

  if p_vacant_beds is not null and (p_vacant_beds < 0 or p_vacant_beds > 100) then
    return jsonb_build_object('ok', false, 'error', 'Vacant beds must be between 0 and 100.');
  end if;

  update public.listings
  set
    status = coalesce(p_status, status),
    is_featured = coalesce(p_is_featured, is_featured),
    is_verified = coalesce(p_is_verified, is_verified),
    rent = coalesce(p_rent, rent),
    vacant_beds = coalesce(p_vacant_beds, vacant_beds),
    verified_vacant_today = case
      when p_vacant_beds is not null then (p_vacant_beds > 0)
      else verified_vacant_today
    end,
    last_verified_text = case
      when p_vacant_beds is not null and p_vacant_beds <= 0 then 'Waitlist / Full · Updated by Admin'
      when p_vacant_beds is not null and p_vacant_beds > 0 then 'Verified Vacant · Updated by Admin'
      else last_verified_text
    end
  where id = p_listing_id
  returning * into v_row;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Listing not found.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'status', v_row.status,
    'isFeatured', v_row.is_featured,
    'isVerified', v_row.is_verified,
    'rent', v_row.rent,
    'vacantBeds', v_row.vacant_beds
  );
end;
$$;

grant execute on function public.admin_update_listing(text, text, text, text, boolean, boolean, integer, integer) to anon, authenticated;

create or replace function public.admin_approve_all_pending(p_phone text, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer := 0;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  update public.listings
  set status = 'approved'
  where status = 'pending';

  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'approvedCount', v_count);
end;
$$;

grant execute on function public.admin_approve_all_pending(text, text) to anon, authenticated;

create or replace function public.admin_delete_listing(p_phone text, p_session_token text, p_listing_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_deleted integer := 0;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  delete from public.listings where id = p_listing_id;
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    return jsonb_build_object('ok', false, 'error', 'Listing not found.');
  end if;

  return jsonb_build_object('ok', true, 'deleted', true, 'id', p_listing_id);
end;
$$;

grant execute on function public.admin_delete_listing(text, text, text) to anon, authenticated;

create or replace function public.admin_delete_poi(p_phone text, p_session_token text, p_poi_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_deleted integer := 0;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  delete from public.hp_community_pois where id = p_poi_id;
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    return jsonb_build_object('ok', false, 'error', 'Community pin not found.');
  end if;

  return jsonb_build_object('ok', true, 'deleted', true, 'id', p_poi_id);
end;
$$;

grant execute on function public.admin_delete_poi(text, text, text) to anon, authenticated;
