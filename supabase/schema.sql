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

alter table public.users enable row level security;
alter table public.listings enable row level security;
alter table public.listing_contacts enable row level security;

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

-- ============================================================================
-- Listing Plans (₹99 One-Time / ₹69 Monthly), UPI Payments & First-25 Coupons
-- ============================================================================

alter table public.platform_settings
  add column if not exists listing_fee_enabled boolean not null default true,
  add column if not exists one_time_price_inr integer not null default 99,
  add column if not exists monthly_price_inr integer not null default 69,
  add column if not exists upi_id text not null default '',
  add column if not exists upi_payee_name text not null default 'HimNivas',
  add column if not exists razorpay_key_id text not null default '';

alter table public.listings
  add column if not exists listing_plan text not null default 'free',
  add column if not exists plan_expires_at timestamptz,
  add column if not exists payment_status text not null default 'paid',
  add column if not exists coupon_used text not null default '';

create table if not exists public.coupons (
  code text primary key,
  description text not null default '',
  free_months integer not null default 2,
  max_uses integer not null default 25,
  used_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.coupons enable row level security;

insert into public.coupons (code, description, free_months, max_uses, used_count, is_active)
values (
  'HIMFREE25',
  'First 25 Owners: Free listing + 2 months zero listing pay',
  2,
  25,
  0,
  true
)
on conflict (code) do nothing;

create table if not exists public.coupon_redemptions (
  id bigint generated always as identity primary key,
  coupon_code text not null references public.coupons(code) on delete cascade,
  owner_phone text not null,
  listing_id text not null,
  redeemed_at timestamptz not null default now(),
  unique (coupon_code, owner_phone)
);

alter table public.coupon_redemptions enable row level security;

create table if not exists public.listing_payments (
  id text primary key,
  listing_id text not null references public.listings(id) on delete cascade,
  owner_phone text not null,
  plan_type text not null check (plan_type in ('initial_99', 'renewal_69', 'one_time_99', 'monthly_69', 'coupon_free_2m', 'free')),
  amount_inr integer not null default 0,
  coupon_code text not null default '',
  payment_method text not null default 'upi',
  payment_ref text not null default '',
  payment_status text not null default 'pending_verification' check (payment_status in ('paid', 'pending_verification', 'free_coupon', 'rejected')),
  valid_until timestamptz,
  created_at timestamptz not null default now()
);

alter table public.listing_payments enable row level security;

create index if not exists idx_listing_payments_listing_id on public.listing_payments (listing_id);
create index if not exists idx_listing_payments_created_at on public.listing_payments (created_at desc);
create index if not exists idx_coupon_redemptions_coupon_code on public.coupon_redemptions (coupon_code);

drop function if exists public.get_listing_pricing_config();

create or replace function public.get_listing_pricing_config(
  p_phone text default '',
  p_session_token text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cfg public.platform_settings%rowtype;
  v_coupon public.coupons%rowtype;
  v_founder boolean := false;
  v_session_valid boolean := false;
begin
  select * into v_cfg from public.platform_settings where id = 'default';
  select * into v_coupon from public.coupons where code = 'HIMFREE25' and is_active = true;
  v_session_valid := public.verify_user_session(p_phone, p_session_token);
  v_founder := public.verify_admin_session(p_phone, p_session_token);

  return jsonb_build_object(
    'listingFeeEnabled', coalesce(v_cfg.listing_fee_enabled, true),
    'isFounderBypass', v_founder,
    'sessionValid', v_session_valid,
    'oneTimePriceInr', coalesce(v_cfg.one_time_price_inr, 99),
    'monthlyPriceInr', coalesce(v_cfg.monthly_price_inr, 69),
    'upiId', coalesce(v_cfg.upi_id, ''),
    'upiPayeeName', coalesce(nullif(v_cfg.upi_payee_name, ''), 'HimNivas'),
    'razorpayKeyId', coalesce(v_cfg.razorpay_key_id, ''),
    'defaultCouponCode', case when v_coupon.code is not null then v_coupon.code else '' end,
    'couponSlotsLeft', case when v_coupon.code is not null then greatest(0, v_coupon.max_uses - v_coupon.used_count) else 0 end,
    'couponMaxUses', coalesce(v_coupon.max_uses, 25),
    'couponFreeMonths', coalesce(v_coupon.free_months, 2)
  );
end;
$$;
grant execute on function public.get_listing_pricing_config(text, text) to anon, authenticated;

create or replace function public.validate_listing_coupon(p_code text, p_phone text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_coupon public.coupons%rowtype;
  v_already boolean := false;
begin
  if v_code = '' then
    return jsonb_build_object('valid', false, 'error', 'Enter a coupon code.');
  end if;

  select * into v_coupon from public.coupons where code = v_code;
  if not found or not v_coupon.is_active then
    return jsonb_build_object('valid', false, 'error', 'Invalid or inactive coupon code.');
  end if;

  if v_coupon.used_count >= v_coupon.max_uses then
    return jsonb_build_object('valid', false, 'error', format('Coupon %s has reached all %s free slots.', v_code, v_coupon.max_uses));
  end if;

  if v_phone <> '' then
    select exists (
      select 1 from public.coupon_redemptions
      where coupon_code = v_code and owner_phone = v_phone
    ) into v_already;
    if v_already then
      return jsonb_build_object('valid', false, 'error', 'You have already used this launch coupon on your mobile number.');
    end if;
  end if;

  return jsonb_build_object(
    'valid', true,
    'code', v_coupon.code,
    'description', v_coupon.description,
    'freeMonths', v_coupon.free_months,
    'maxUses', v_coupon.max_uses,
    'usedCount', v_coupon.used_count,
    'remainingSlots', greatest(0, v_coupon.max_uses - v_coupon.used_count)
  );
end;
$$;
grant execute on function public.validate_listing_coupon(text, text) to anon, authenticated;

drop function if exists public.create_listing_with_contact(
  text, text, text, text, double precision, double precision, text, text,
  integer, integer, integer, text, text, jsonb, text, text, text[],
  boolean, boolean, boolean, text, text, text, text
);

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
  p_session_token text default '',
  p_plan_type text default 'initial_99',
  p_coupon_code text default '',
  p_payment_method text default 'upi',
  p_payment_ref text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner_clean text := regexp_replace(coalesce(p_owner_phone, ''), '\D', '', 'g');
  v_creator_clean text := coalesce(nullif(regexp_replace(coalesce(p_created_by_phone, ''), '\D', '', 'g'), ''), v_owner_clean);
  v_cfg public.platform_settings%rowtype;
  v_auto_approve boolean := true;
  v_fee_enabled boolean := true;
  v_is_admin boolean := false;
  v_coupon_code text := upper(trim(coalesce(p_coupon_code, '')));
  v_coupon public.coupons%rowtype;
  v_plan text := 'initial_99';
  v_method text := lower(coalesce(nullif(trim(p_payment_method), ''), 'upi'));
  v_ref text := trim(coalesce(p_payment_ref, ''));
  v_amount integer := 0;
  v_pay_status text := 'paid';
  v_list_status text := 'approved';
  v_expires_at timestamptz := null;
  v_pay_id text := 'pay-' || floor(extract(epoch from now()) * 1000)::bigint::text;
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

  select * into v_cfg from public.platform_settings where id = 'default';
  v_auto_approve := coalesce(v_cfg.auto_approve_listings, true);
  v_fee_enabled := coalesce(v_cfg.listing_fee_enabled, true);
  v_is_admin := public.verify_admin_session(v_creator_clean, p_session_token);

  if not v_fee_enabled or v_is_admin then
    v_plan := 'free';
    v_amount := 0;
    v_method := case when v_is_admin then 'founder_free' else 'free' end;
    v_pay_status := 'paid';
    v_list_status := case when v_is_admin or v_auto_approve then 'approved' else 'pending' end;
  elsif v_coupon_code <> '' then
    select * into v_coupon from public.coupons where code = v_coupon_code for update;
    if not found or not v_coupon.is_active then
      raise exception 'Invalid or inactive coupon code.';
    end if;
    if v_coupon.used_count >= v_coupon.max_uses then
      raise exception 'Coupon % has reached its limit of % users.', v_coupon_code, v_coupon.max_uses;
    end if;
    if exists (select 1 from public.coupon_redemptions where coupon_code = v_coupon_code and owner_phone = v_creator_clean) then
      raise exception 'You have already used coupon % on your mobile number.', v_coupon_code;
    end if;

    update public.coupons set used_count = used_count + 1 where code = v_coupon_code;
    insert into public.coupon_redemptions (coupon_code, owner_phone, listing_id)
    values (v_coupon_code, v_creator_clean, p_id);

    v_plan := 'coupon_free_2m';
    v_amount := 0;
    v_method := 'coupon';
    v_ref := v_coupon_code;
    v_pay_status := 'free_coupon';
    v_expires_at := now() + make_interval(months => v_coupon.free_months);
    v_list_status := case when v_auto_approve then 'approved' else 'pending' end;
  else
    if length(v_ref) < 6 then
      raise exception 'Please enter a valid UPI UTR / Payment Reference ID (min 6 characters).';
    end if;

    v_plan := 'initial_99';
    v_amount := coalesce(v_cfg.one_time_price_inr, 99);
    v_expires_at := now() + interval '30 days';
    v_method := case when v_method = 'razorpay' then 'razorpay' else 'upi' end;
    v_pay_status := 'pending_verification';
    v_list_status := 'pending';
  end if;

  insert into public.listings (
    id, title, area, nearest_landmark_id, lat, lng, gender, room_type,
    rent, deposit, vacant_beds, electricity, gate_rule, amenities,
    owner_name, owner_phone, created_by_phone,
    photos, is_off_maps, is_featured, verified_vacant_today, last_verified_text, note,
    status, is_verified, listing_plan, plan_expires_at, payment_status, coupon_used
  ) values (
    p_id, trim(p_title), trim(p_area), coalesce(p_nearest_landmark_id, 'custom'), p_lat, p_lng, p_gender, p_room_type,
    p_rent, p_deposit, p_vacant_beds, trim(p_electricity), trim(p_gate_rule), coalesce(p_amenities, '{}'::jsonb),
    trim(p_owner_name), v_owner_clean, v_creator_clean,
    coalesce(p_photos, '{}'::text[]), coalesce(p_is_off_maps, true), false,
    (p_vacant_beds > 0), coalesce(p_last_verified_text, 'Verified Live'), coalesce(p_note, ''),
    v_list_status, false, v_plan, v_expires_at, v_pay_status, v_coupon_code
  );

  insert into public.listing_contacts (listing_id, owner_name, owner_phone)
  values (p_id, trim(p_owner_name), v_owner_clean)
  on conflict (listing_id) do update
    set owner_name = excluded.owner_name,
        owner_phone = excluded.owner_phone;

  insert into public.listing_payments (
    id, listing_id, owner_phone, plan_type, amount_inr, coupon_code, payment_method, payment_ref, payment_status, valid_until
  ) values (
    v_pay_id, p_id, v_creator_clean, v_plan, v_amount, v_coupon_code, v_method, v_ref, v_pay_status, v_expires_at
  );

  return jsonb_build_object(
    'ok', true,
    'id', p_id,
    'status', v_list_status,
    'plan', v_plan,
    'amountInr', v_amount,
    'paymentStatus', v_pay_status,
    'validUntil', v_expires_at
  );
end;
$$;
grant execute on function public.create_listing_with_contact(
  text, text, text, text, double precision, double precision, text, text,
  integer, integer, integer, text, text, jsonb, text, text, text[],
  boolean, boolean, boolean, text, text, text, text, text, text, text, text
) to anon, authenticated;

create or replace function public.admin_update_pricing_settings(
  p_phone text,
  p_session_token text,
  p_listing_fee_enabled boolean,
  p_one_time_price_inr integer,
  p_monthly_price_inr integer,
  p_upi_id text,
  p_upi_payee_name text,
  p_razorpay_key_id text default ''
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

  if p_one_time_price_inr < 0 or p_monthly_price_inr < 0 then
    return jsonb_build_object('ok', false, 'error', 'Prices cannot be negative.');
  end if;

  update public.platform_settings
  set
    listing_fee_enabled = coalesce(p_listing_fee_enabled, true),
    one_time_price_inr = p_one_time_price_inr,
    monthly_price_inr = p_monthly_price_inr,
    upi_id = trim(coalesce(p_upi_id, '')),
    upi_payee_name = coalesce(nullif(trim(coalesce(p_upi_payee_name, '')), ''), 'HimNivas'),
    razorpay_key_id = trim(coalesce(p_razorpay_key_id, '')),
    updated_at = now()
  where id = 'default';

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_update_pricing_settings(text, text, boolean, integer, integer, text, text, text) to anon, authenticated;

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
  v_pay public.listing_payments%rowtype;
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

  if p_action = 'verify' then
    update public.listing_payments set payment_status = 'paid' where id = p_payment_id;
    update public.listings
    set payment_status = 'paid',
        listing_plan = v_pay.plan_type,
        plan_expires_at = coalesce(v_pay.valid_until, plan_expires_at),
        status = 'approved'
    where id = v_pay.listing_id;
  else
    update public.listing_payments set payment_status = 'rejected' where id = p_payment_id;
    update public.listings
    set payment_status = 'rejected',
        status = 'hidden'
    where id = v_pay.listing_id;
  end if;

  return jsonb_build_object('ok', true, 'id', p_payment_id, 'action', p_action);
end;
$$;

grant execute on function public.admin_review_payment(text, text, text, text) to anon, authenticated;

create or replace function public.admin_upsert_coupon(
  p_phone text,
  p_session_token text,
  p_code text,
  p_description text,
  p_free_months integer,
  p_max_uses integer,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  if length(v_code) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Coupon code must be at least 3 characters.');
  end if;

  insert into public.coupons (code, description, free_months, max_uses, is_active)
  values (
    v_code,
    trim(coalesce(p_description, '')),
    greatest(1, coalesce(p_free_months, 2)),
    greatest(1, coalesce(p_max_uses, 25)),
    coalesce(p_is_active, true)
  )
  on conflict (code) do update
    set description = excluded.description,
        free_months = excluded.free_months,
        max_uses = excluded.max_uses,
        is_active = excluded.is_active;

  return jsonb_build_object('ok', true, 'code', v_code);
end;
$$;

grant execute on function public.admin_upsert_coupon(text, text, text, text, integer, integer, boolean) to anon, authenticated;

create or replace function public.renew_listing_with_payment(
  p_listing_id text,
  p_phone text,
  p_session_token text,
  p_payment_method text default 'upi',
  p_payment_ref text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_cfg public.platform_settings%rowtype;
  v_row public.listings%rowtype;
  v_method text := lower(coalesce(nullif(trim(p_payment_method), ''), 'upi'));
  v_ref text := trim(coalesce(p_payment_ref, ''));
  v_amount integer := 69;
  v_pay_status text := 'pending_verification';
  v_new_expiry timestamptz;
  v_pay_id text := 'ren-' || floor(extract(epoch from now()) * 1000)::bigint::text;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login required.');
  end if;

  if length(v_ref) < 6 then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid UPI UTR / Payment Reference (min 6 chars).');
  end if;

  select * into v_row
  from public.listings
  where id = p_listing_id
    and (created_by_phone = v_clean or owner_phone = v_clean)
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Listing not found or not owned by your mobile.');
  end if;

  select * into v_cfg from public.platform_settings where id = 'default';
  v_amount := coalesce(v_cfg.monthly_price_inr, 69);
  v_new_expiry := greatest(coalesce(v_row.plan_expires_at, now()), now()) + interval '30 days';

  v_method := case when v_method = 'razorpay' then 'razorpay' else 'upi' end;
  v_pay_status := 'pending_verification';
  update public.listings
  set payment_status = 'pending_verification'
  where id = p_listing_id;

  insert into public.listing_payments (
    id, listing_id, owner_phone, plan_type, amount_inr, coupon_code, payment_method, payment_ref, payment_status, valid_until
  ) values (
    v_pay_id, p_listing_id, v_clean, 'renewal_69', v_amount, '', v_method, v_ref, v_pay_status, v_new_expiry
  );

  return jsonb_build_object(
    'ok', true,
    'id', p_listing_id,
    'paymentStatus', v_pay_status,
    'amountInr', v_amount,
    'validUntil', v_new_expiry
  );
end;
$$;
grant execute on function public.renew_listing_with_payment(text, text, text, text, text) to anon, authenticated;

create or replace function public.admin_add_poi(
  p_phone text,
  p_session_token text,
  p_name text,
  p_cat text,
  p_place text,
  p_lat double precision,
  p_lng double precision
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
  v_id text := 'hp-admin-' || floor(extract(epoch from now()) * 1000)::bigint::text;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  if length(v_name) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid name (min 3 characters).');
  end if;

  if v_cat not in ('university', 'college', 'coaching', 'library', 'organisation') then
    return jsonb_build_object('ok', false, 'error', 'Invalid category.');
  end if;

  if p_lat < 30.25 or p_lat > 33.45 or p_lng < 75.45 or p_lng > 79.15 then
    return jsonb_build_object('ok', false, 'error', 'Coordinates must be inside Himachal Pradesh.');
  end if;

  insert into public.hp_community_pois (id, name, cat, place, lat, lng, submitted_by_phone)
  values (v_id, v_name, v_cat, v_place, round(p_lat::numeric, 5)::double precision, round(p_lng::numeric, 5)::double precision, v_clean);

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

grant execute on function public.admin_add_poi(text, text, text, text, text, double precision, double precision) to anon, authenticated;

create or replace function public.admin_delete_user(
  p_phone text,
  p_session_token text,
  p_target_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target text := regexp_replace(coalesce(p_target_phone, ''), '\D', '', 'g');
  v_deleted integer := 0;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  if exists (select 1 from public.users where phone = v_target and is_admin = true) then
    return jsonb_build_object('ok', false, 'error', 'Cannot delete Founder Admin account.');
  end if;

  delete from public.users where phone = v_target;
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    return jsonb_build_object('ok', false, 'error', 'User not found.');
  end if;

  return jsonb_build_object('ok', true, 'deleted', true, 'phone', v_target);
end;
$$;

grant execute on function public.admin_delete_user(text, text, text) to anon, authenticated;


-- ============================================================================
-- Multi-Category Property Listing Upgrade, Separate Owners & Future Booking Schema
-- ============================================================================

create table if not exists public.owners (
  id uuid primary key default gen_random_uuid(),
  user_phone text unique not null references public.users(phone) on delete cascade,
  owner_name text not null,
  mobile_number text not null,
  whatsapp_number text not null default '',
  email text not null default '',
  owner_type text not null default 'Individual' check (owner_type in ('Individual', 'Property Manager', 'Dealer')),
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.owners enable row level security;

alter table public.listings drop constraint if exists listings_status_check;
alter table public.listings add constraint listings_status_check
  check (status in ('draft', 'pending', 'approved', 'rejected', 'inactive', 'hidden'));

alter table public.listings
  add column if not exists owner_id uuid references public.owners(id) on delete set null,
  add column if not exists property_code text,
  add column if not exists property_category text not null default 'pg',
  add column if not exists description text not null default '',
  add column if not exists district text not null default '',
  add column if not exists city text not null default '',
  add column if not exists locality text not null default '',
  add column if not exists nearby_landmark text not null default '',
  add column if not exists nearby_college text not null default '',
  add column if not exists price_unit text not null default 'month',
  add column if not exists total_units integer not null default 1,
  add column if not exists available_from date,
  add column if not exists availability_status text not null default 'available',
  add column if not exists min_stay text not null default '1 Month',
  add column if not exists category_details jsonb not null default '{}'::jsonb,
  add column if not exists photo_meta jsonb not null default '[]'::jsonb,
  add column if not exists owner_type text not null default 'Individual',
  add column if not exists whatsapp_number text not null default '',
  add column if not exists authorization_confirmed boolean not null default false,
  add column if not exists rejection_reason text not null default '',
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists idx_listings_property_code on public.listings (property_code) where property_code is not null;
create index if not exists idx_listings_owner_id on public.listings (owner_id);
create index if not exists idx_listings_category on public.listings (property_category);

alter table public.listing_contacts
  add column if not exists owner_id uuid references public.owners(id) on delete set null,
  add column if not exists full_address text not null default '',
  add column if not exists owner_email text not null default '',
  add column if not exists whatsapp_number text not null default '',
  add column if not exists owner_type text not null default 'Individual';

create index if not exists idx_listing_contacts_owner_id on public.listing_contacts (owner_id);

create table if not exists public.property_units (
  id text primary key,
  listing_id text not null references public.listings(id) on delete cascade,
  unit_label text not null default 'Primary Unit',
  unit_category text not null default 'pg',
  sharing_type text not null default '',
  total_capacity integer not null default 1,
  available_capacity integer not null default 1,
  price_per_month integer not null default 0,
  price_per_night integer not null default 0,
  deposit_amount integer not null default 0,
  availability_status text not null default 'available',
  available_from date,
  min_stay text not null default '1 Month',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_property_units_listing_id on public.property_units (listing_id);
alter table public.property_units enable row level security;

create policy "Public read active units of approved listings"
  on public.property_units for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1 from public.listings l
      where l.id = listing_id and l.status = 'approved'
    )
  );

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  listing_id text not null references public.listings(id) on delete cascade,
  unit_id text references public.property_units(id) on delete set null,
  guest_phone text references public.users(phone) on delete set null,
  check_in_date date,
  check_out_date date,
  units_requested integer not null default 1,
  quoted_amount_inr integer not null default 0,
  booking_status text not null default 'inquiry' check (booking_status in ('inquiry', 'pending', 'confirmed', 'cancelled', 'completed')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bookings_listing_id on public.bookings (listing_id);
create index if not exists idx_bookings_guest_phone on public.bookings (guest_phone);
create index if not exists idx_bookings_unit_id on public.bookings (unit_id);
alter table public.bookings enable row level security;


-- ============================================================================
-- Synced Live RPCs, Security Hardening, Session Expiry, Storage Lockdown & Reports
-- ============================================================================

alter table public.users
  add column if not exists session_expires_at timestamptz;

create or replace function public.generate_property_code(p_category text default 'pg')
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prefix text;
  v_code text;
begin
  v_prefix := case coalesce(p_category, 'pg')
    when 'individual_room' then 'IR'
    when 'pg' then 'PG'
    when 'hostel' then 'HS'
    when 'flat' then 'FL'
    when 'independent_house' then 'IH'
    when 'homestay' then 'HM'
    else 'PR'
  end;
  loop
    v_code := 'HN-' || v_prefix || '-' || lpad(floor(random() * 900000 + 100000)::bigint::text, 6, '0');
    exit when not exists (select 1 from public.listings where property_code = v_code);
  end loop;
  return v_code;
end;
$$;

revoke all on function public.generate_property_code(text) from public, anon, authenticated;

create or replace function public.is_listing_owner(
  p_created_by_phone text,
  p_owner_phone text,
  p_caller_phone text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_caller_phone = '' then
    return false;
  end if;
  if p_created_by_phone = p_caller_phone then
    return true;
  end if;
  if p_owner_phone = p_caller_phone and exists (
    select 1 from public.users u
    where u.phone = p_created_by_phone and u.is_admin = true
  ) then
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.is_listing_owner(text, text, text) from public, anon, authenticated;

drop policy if exists "Public upload room photos" on storage.objects;
drop policy if exists "Public update room photos" on storage.objects;

create table if not exists public.listing_reports (
  id bigint generated always as identity primary key,
  listing_id text not null references public.listings(id) on delete cascade,
  reason text not null,
  details text not null default '',
  reporter_phone text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_listing_reports_listing_id on public.listing_reports (listing_id);
alter table public.listing_reports enable row level security;

create or replace function public.report_listing(
  p_listing_id text,
  p_reason text,
  p_details text default '',
  p_reporter_phone text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_details text := left(trim(coalesce(p_details, '')), 500);
  v_phone text := regexp_replace(coalesce(p_reporter_phone, ''), '\D', '', 'g');
begin
  if length(v_reason) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Please select a reason for reporting.');
  end if;
  if not exists (select 1 from public.listings where id = p_listing_id and status = 'approved') then
    return jsonb_build_object('ok', false, 'error', 'Listing not found.');
  end if;
  insert into public.listing_reports (listing_id, reason, details, reporter_phone)
  values (p_listing_id, v_reason, v_details, v_phone);
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.report_listing(text, text, text, text) to anon, authenticated;

-- ============================================================================
-- Synced Production Payment, Subscription Expiry & Razorpay Hardening
-- ============================================================================

alter table public.listing_payments
  alter column listing_id drop not null,
  add column if not exists property_code text not null default '',
  add column if not exists listing_title text not null default '',
  add column if not exists razorpay_order_id text not null default '',
  add column if not exists razorpay_signature text not null default '',
  add column if not exists failure_reason text not null default '',
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by text not null default '';

alter table public.listing_payments drop constraint if exists listing_payments_listing_id_fkey;
alter table public.listing_payments add constraint listing_payments_listing_id_fkey
  foreign key (listing_id) references public.listings(id) on delete set null;

alter table public.listing_payments drop constraint if exists listing_payments_payment_status_check;
alter table public.listing_payments add constraint listing_payments_payment_status_check
  check (payment_status in ('created', 'paid', 'pending_verification', 'free_coupon', 'failed', 'rejected'));

create unique index if not exists idx_listing_payments_unique_ref
  on public.listing_payments (payment_ref)
  where payment_ref <> '' and payment_method in ('upi', 'razorpay') and payment_status in ('paid', 'pending_verification');

create unique index if not exists idx_listing_payments_unique_order
  on public.listing_payments (razorpay_order_id)
  where razorpay_order_id <> '';

create index if not exists idx_listing_payments_owner_phone
  on public.listing_payments (owner_phone, created_at desc);

create index if not exists idx_listings_plan_expires_at
  on public.listings (plan_expires_at)
  where status = 'approved' and plan_expires_at is not null;

drop policy if exists "Public read listings" on public.listings;
create policy "Public read listings"
  on public.listings for select
  to anon, authenticated
  using (
    status = 'approved'
    and (plan_expires_at is null or plan_expires_at > now())
  );

drop policy if exists "Public read active units of approved listings" on public.property_units;
create policy "Public read active units of approved listings"
  on public.property_units for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.status = 'approved'
        and (l.plan_expires_at is null or l.plan_expires_at > now())
    )
  );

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
    set status = 'inactive',
        updated_at = now()
    where status = 'approved'
      and plan_expires_at is not null
      and plan_expires_at <= now()
    returning id
  ),
  deact_units as (
    update public.property_units pu
    set is_active = false,
        updated_at = now()
    from expired e
    where pu.listing_id = e.id
      and pu.is_active = true
  )
  select count(*) into v_count from expired;

  return v_count;
end;
$$;

revoke all on function public.expire_overdue_listings() from public, anon, authenticated;


-- ============================================================================
-- Booking Management System, Property Views Analytics & Notifications
-- ============================================================================

alter table public.platform_settings
  add column if not exists booking_code_expiry_hours integer not null default 72;

alter table public.listings
  add column if not exists views_count integer not null default 0;

create table if not exists public.property_views (
  id bigint generated always as identity primary key,
  listing_id text not null references public.listings(id) on delete cascade,
  visitor_id text not null,
  viewer_phone text not null default '',
  source text not null default 'detail_modal',
  created_at timestamptz not null default now()
);

create index if not exists idx_property_views_listing_created
  on public.property_views (listing_id, created_at desc);
create index if not exists idx_property_views_listing_visitor
  on public.property_views (listing_id, visitor_id, created_at desc);

alter table public.property_views enable row level security;

create sequence if not exists public.booking_code_seq start 1;

alter table public.bookings drop constraint if exists bookings_booking_status_check;

alter table public.bookings
  add column if not exists booking_code text,
  add column if not exists user_phone text references public.users(phone) on delete cascade,
  add column if not exists owner_id uuid references public.owners(id) on delete set null,
  add column if not exists owner_phone text not null default '',
  add column if not exists property_code text not null default '',
  add column if not exists guest_name text not null default '',
  add column if not exists guest_mobile text not null default '',
  add column if not exists guest_email text not null default '',
  add column if not exists duration_of_stay text not null default '1 Month',
  add column if not exists guests_count integer not null default 1,
  add column if not exists additional_requirements text not null default '',
  add column if not exists owner_note text not null default '',
  add column if not exists visit_scheduled_at timestamptz,
  add column if not exists rejection_reason text not null default '',
  add column if not exists cancellation_reason text not null default '',
  add column if not exists cancelled_by text not null default '',
  add column if not exists accepted_at timestamptz,
  add column if not exists confirmed_at timestamptz;

alter table public.bookings
  alter column booking_status set default 'Request Submitted';

alter table public.bookings
  add constraint bookings_booking_status_check
  check (booking_status in (
    'Request Submitted',
    'Pending Owner Approval',
    'Accepted',
    'Rejected',
    'Visit Scheduled',
    'Booking Confirmed',
    'Cancelled'
  ));

create unique index if not exists idx_bookings_booking_code
  on public.bookings (booking_code) where booking_code is not null;
create index if not exists idx_bookings_user_phone_created
  on public.bookings (user_phone, created_at desc);
create index if not exists idx_bookings_owner_phone_created
  on public.bookings (owner_phone, created_at desc);
create index if not exists idx_bookings_owner_id_created
  on public.bookings (owner_id, created_at desc);
create index if not exists idx_bookings_status
  on public.bookings (booking_status);

create table if not exists public.booking_verification_records (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid unique not null references public.bookings(id) on delete cascade,
  booking_code text not null,
  code_salt text not null,
  code_hash text not null,
  user_visible_code text not null default '',
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  is_verified boolean not null default false,
  verified_at timestamptz,
  verified_by_phone text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_booking_verif_booking_id
  on public.booking_verification_records (booking_id);

alter table public.booking_verification_records enable row level security;

create table if not exists public.booking_activity_logs (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  booking_code text not null,
  actor_phone text not null,
  actor_role text not null check (actor_role in ('user', 'owner', 'admin', 'system')),
  action text not null,
  from_status text not null default '',
  to_status text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_booking_activity_booking_created
  on public.booking_activity_logs (booking_id, created_at asc);

alter table public.booking_activity_logs enable row level security;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_phone text not null references public.users(phone) on delete cascade,
  role_scope text not null default 'user' check (role_scope in ('user', 'owner', 'admin')),
  type text not null,
  title text not null,
  message text not null,
  booking_id uuid references public.bookings(id) on delete cascade,
  listing_id text references public.listings(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient_created
  on public.notifications (recipient_phone, is_read, created_at desc);

alter table public.notifications enable row level security;

create table if not exists public.booking_issues (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  booking_code text not null,
  listing_id text not null references public.listings(id) on delete cascade,
  reporter_phone text not null references public.users(phone) on delete cascade,
  reason text not null,
  details text not null default '',
  issue_status text not null default 'open' check (issue_status in ('open', 'investigating', 'resolved')),
  admin_note text not null default '',
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_booking_issues_booking_id on public.booking_issues (booking_id);
create index if not exists idx_booking_issues_status on public.booking_issues (issue_status, created_at desc);

alter table public.booking_issues enable row level security;


-- ============================================================================
-- PAN-INDIA EXPANSION MIGRATIONS (2026-12-17)
-- ============================================================================

-- ============================================================================
-- Migration 1: Pan-India Location Columns, Directory & Server Normalization
-- Backward-compatible, additive-only migration. Preserves all existing rows,
-- IDs, ownership, payments, coupons, bookings, and RLS policies.
-- ============================================================================

-- 1. Add country & state to listings and community POIs (safe defaults preserve HP rows)
alter table public.listings
  add column if not exists country text not null default 'India',
  add column if not exists state text not null default 'Himachal Pradesh';

alter table public.hp_community_pois
  add column if not exists country text not null default 'India',
  add column if not exists state text not null default 'Himachal Pradesh';

create index if not exists idx_listings_state_city
  on public.listings (state, city)
  where status = 'approved';

create index if not exists idx_community_pois_state
  on public.hp_community_pois (state);

-- 2. Maintainable, dynamically manageable India States/UTs & Districts directory
create table if not exists public.india_locations (
  id text primary key,
  country text not null default 'India',
  state_name text unique not null,
  state_type text not null check (state_type in ('State', 'Union Territory')),
  state_code text not null,
  center_lat double precision not null,
  center_lng double precision not null,
  districts text[] not null default '{}',
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.india_locations enable row level security;

drop policy if exists "Public read active india locations" on public.india_locations;
create policy "Public read active india locations"
  on public.india_locations for select
  to anon, authenticated
  using (is_active = true);

-- Seed all 28 States and 8 Union Territories with official districts
insert into public.india_locations (id, country, state_name, state_type, state_code, center_lat, center_lng, districts)
values
  ('andhra-pradesh', 'India', 'Andhra Pradesh', 'State', 'AP', 15.9129, 79.7400, array[
    'Alluri Sitharama Raju', 'Anakapalli', 'Ananthapuramu', 'Annamayya', 'Bapatla',
    'Chittoor', 'Dr. B.R. Ambedkar Konaseema', 'East Godavari', 'Eluru', 'Guntur',
    'Kakinada', 'Krishna', 'Kurnool', 'Nandyal', 'NTR', 'Palnadu',
    'Parvathipuram Manyam', 'Prakasam', 'Sri Potti Sriramulu Nellore', 'Sri Sathya Sai',
    'Srikakulam', 'Tirupati', 'Visakhapatnam', 'Vizianagaram', 'West Godavari', 'YSR Kadapa'
  ]),
  ('arunachal-pradesh', 'India', 'Arunachal Pradesh', 'State', 'AR', 28.2180, 94.7278, array[
    'Anjaw', 'Bichom', 'Changlang', 'Dibang Valley', 'East Kameng', 'East Siang',
    'Itanagar Capital Complex', 'Kamle', 'Keyi Panyor', 'Kra Daadi', 'Kurung Kumey',
    'Lepa Rada', 'Lohit', 'Longding', 'Lower Dibang Valley', 'Lower Siang',
    'Lower Subansiri', 'Namsai', 'Pakke-Kessang', 'Papum Pare', 'Shi-Yomi',
    'Siang', 'Tawang', 'Tirap', 'Upper Siang', 'Upper Subansiri', 'West Kameng', 'West Siang'
  ]),
  ('assam', 'India', 'Assam', 'State', 'AS', 26.2006, 92.9376, array[
    'Bajali', 'Baksa', 'Barpeta', 'Biswanath', 'Bongaigaon', 'Cachar',
    'Charaideo', 'Chirang', 'Darrang', 'Dhemaji', 'Dhubri', 'Dibrugarh',
    'Dima Hasao', 'Goalpara', 'Golaghat', 'Hailakandi', 'Hojai', 'Jorhat',
    'Kamrup', 'Kamrup Metropolitan', 'Karbi Anglong', 'Karimganj', 'Kokrajhar',
    'Lakhimpur', 'Majuli', 'Morigaon', 'Nagaon', 'Nalbari', 'Sivasagar',
    'Sonitpur', 'South Salmara-Mankachar', 'Tamulpur', 'Tinsukia', 'Udalguri', 'West Karbi Anglong'
  ]),
  ('bihar', 'India', 'Bihar', 'State', 'BR', 25.0961, 85.3131, array[
    'Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur',
    'Bhojpur', 'Buxar', 'Darbhanga', 'East Champaran', 'Gaya', 'Gopalganj',
    'Jamui', 'Jehanabad', 'Kaimur', 'Katihar', 'Khagaria', 'Kishanganj',
    'Lakhisarai', 'Madhepura', 'Madhubani', 'Munger', 'Muzaffarpur', 'Nalanda',
    'Nawada', 'Patna', 'Purnia', 'Rohtas', 'Saharsa', 'Samastipur', 'Saran',
    'Sheikhpura', 'Sheohar', 'Sitamarhi', 'Siwan', 'Supaul', 'Vaishali', 'West Champaran'
  ]),
  ('chhattisgarh', 'India', 'Chhattisgarh', 'State', 'CG', 21.2787, 81.8661, array[
    'Balod', 'Baloda Bazar', 'Balrampur', 'Bastar', 'Bemetara', 'Bijapur',
    'Bilaspur', 'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Gaurela-Pendra-Marwahi',
    'Janjgir-Champa', 'Jashpur', 'Kabirdham', 'Kanker', 'Khairagarh-Chhuikhadan-Gandai',
    'Kondagaon', 'Korba', 'Koriya', 'Mahasamund', 'Manendragarh-Chirmiri-Bharatpur',
    'Mohla-Manpur-Ambagarh Chowki', 'Mungeli', 'Narayanpur', 'Raigarh', 'Raipur',
    'Rajnandgaon', 'Sakti', 'Sarangarh-Bilaigarh', 'Sukma', 'Surajpur', 'Surguja'
  ]),
  ('goa', 'India', 'Goa', 'State', 'GA', 15.2993, 74.1240, array[
    'North Goa', 'South Goa'
  ]),
  ('gujarat', 'India', 'Gujarat', 'State', 'GJ', 22.2587, 71.1924, array[
    'Ahmedabad', 'Amreli', 'Anand', 'Aravalli', 'Banaskantha', 'Bharuch',
    'Bhavnagar', 'Botad', 'Chhota Udaipur', 'Dahod', 'Dang', 'Devbhoomi Dwarka',
    'Gandhinagar', 'Gir Somnath', 'Jamnagar', 'Junagadh', 'Kheda', 'Kutch',
    'Mahisagar', 'Mehsana', 'Morbi', 'Narmada', 'Navsari', 'Panchmahal',
    'Patan', 'Porbandar', 'Rajkot', 'Sabarkantha', 'Surat', 'Surendranagar',
    'Tapi', 'Vadodara', 'Valsad'
  ]),
  ('haryana', 'India', 'Haryana', 'State', 'HR', 29.0588, 76.0856, array[
    'Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram',
    'Hisar', 'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh',
    'Nuh', 'Palwal', 'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa',
    'Sonipat', 'Yamunanagar'
  ]),
  ('himachal-pradesh', 'India', 'Himachal Pradesh', 'State', 'HP', 31.8500, 77.1500, array[
    'Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu',
    'Lahaul and Spiti', 'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una'
  ]),
  ('jharkhand', 'India', 'Jharkhand', 'State', 'JH', 23.6102, 85.2799, array[
    'Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum',
    'Garhwa', 'Giridih', 'Godda', 'Gumla', 'Hazaribagh', 'Jamtara',
    'Khunti', 'Koderma', 'Latehar', 'Lohardaga', 'Pakur', 'Palamu',
    'Ramgarh', 'Ranchi', 'Sahibganj', 'Seraikela Kharsawan', 'Simdega', 'West Singhbhum'
  ]),
  ('karnataka', 'India', 'Karnataka', 'State', 'KA', 15.3173, 75.7139, array[
    'Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban',
    'Bidar', 'Chamarajanagar', 'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga',
    'Dakshina Kannada', 'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri',
    'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal', 'Mandya', 'Mysuru', 'Raichur',
    'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi', 'Uttara Kannada',
    'Vijayanagara', 'Vijayapura', 'Yadgir'
  ]),
  ('kerala', 'India', 'Kerala', 'State', 'KL', 10.8505, 76.2711, array[
    'Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam',
    'Kottayam', 'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta',
    'Thiruvananthapuram', 'Thrissur', 'Wayanad'
  ]),
  ('madhya-pradesh', 'India', 'Madhya Pradesh', 'State', 'MP', 22.9734, 78.6569, array[
    'Agar Malwa', 'Alirajpur', 'Anuppur', 'Ashoknagar', 'Balaghat', 'Barwani',
    'Betul', 'Bhind', 'Bhopal', 'Burhanpur', 'Chhatarpur', 'Chhindwara',
    'Damoh', 'Datia', 'Dewas', 'Dhar', 'Dindori', 'Guna', 'Gwalior',
    'Harda', 'Indore', 'Jabalpur', 'Jhabua', 'Katni', 'Khandwa', 'Khargone',
    'Maihar', 'Mandla', 'Mandsaur', 'Mauganj', 'Morena', 'Narmadapuram',
    'Narsinghpur', 'Neemuch', 'Niwari', 'Pandhurna', 'Panna', 'Raisen',
    'Rajgarh', 'Ratlam', 'Rewa', 'Sagar', 'Satna', 'Sehore', 'Seoni',
    'Shahdol', 'Shajapur', 'Sheopur', 'Shivpuri', 'Sidhi', 'Singrauli',
    'Tikamgarh', 'Ujjain', 'Umaria', 'Vidisha'
  ]),
  ('maharashtra', 'India', 'Maharashtra', 'State', 'MH', 19.7515, 75.7139, array[
    'Ahilyanagar', 'Akola', 'Amravati', 'Beed', 'Bhandara', 'Buldhana',
    'Chandrapur', 'Chhatrapati Sambhajinagar', 'Dharashiv', 'Dhule', 'Gadchiroli',
    'Gondia', 'Hingoli', 'Jalgaon', 'Jalna', 'Kolhapur', 'Latur', 'Mumbai City',
    'Mumbai Suburban', 'Nagpur', 'Nanded', 'Nandurbar', 'Nashik', 'Palghar',
    'Parbhani', 'Pune', 'Raigad', 'Ratnagiri', 'Sangli', 'Satara',
    'Sindhudurg', 'Solapur', 'Thane', 'Wardha', 'Washim', 'Yavatmal'
  ]),
  ('manipur', 'India', 'Manipur', 'State', 'MN', 24.6637, 93.9063, array[
    'Bishnupur', 'Chandel', 'Churachandpur', 'Imphal East', 'Imphal West',
    'Jiribam', 'Kakching', 'Kamjong', 'Kangpokpi', 'Noney', 'Pherzawl',
    'Senapati', 'Tamenglong', 'Tengnoupal', 'Thoubal', 'Ukhrul'
  ]),
  ('meghalaya', 'India', 'Meghalaya', 'State', 'ML', 25.4670, 91.3662, array[
    'East Garo Hills', 'East Jaintia Hills', 'East Khasi Hills', 'Eastern West Khasi Hills',
    'North Garo Hills', 'Ri Bhoi', 'South Garo Hills', 'South West Garo Hills',
    'South West Khasi Hills', 'West Garo Hills', 'West Jaintia Hills', 'West Khasi Hills'
  ]),
  ('mizoram', 'India', 'Mizoram', 'State', 'MZ', 23.1645, 92.9376, array[
    'Aizawl', 'Champhai', 'Hnahthial', 'Khawzawl', 'Kolasib', 'Lawngtlai',
    'Lunglei', 'Mamit', 'Saiha', 'Saitual', 'Serchhip'
  ]),
  ('nagaland', 'India', 'Nagaland', 'State', 'NL', 26.1584, 94.5624, array[
    'Chümoukedima', 'Dimapur', 'Kiphire', 'Kohima', 'Longleng', 'Mokokchung',
    'Mon', 'Niuland', 'Noklak', 'Peren', 'Phek', 'Shamator', 'Tseminyü',
    'Tuensang', 'Wokha', 'Zünheboto'
  ]),
  ('odisha', 'India', 'Odisha', 'State', 'OD', 20.9517, 85.0985, array[
    'Angul', 'Balangir', 'Balasore', 'Bargarh', 'Bhadrak', 'Boudh',
    'Cuttack', 'Deogarh', 'Dhenkanal', 'Gajapati', 'Ganjam', 'Jagatsinghpur',
    'Jajpur', 'Jharsuguda', 'Kalahandi', 'Kandhamal', 'Kendrapara', 'Kendujhar',
    'Khordha', 'Koraput', 'Malkangiri', 'Mayurbhanj', 'Nabarangpur', 'Nayagarh',
    'Nuapada', 'Puri', 'Rayagada', 'Sambalpur', 'Subarnapur', 'Sundargarh'
  ]),
  ('punjab', 'India', 'Punjab', 'State', 'PB', 31.1471, 75.3412, array[
    'Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka',
    'Ferozepur', 'Gurdaspur', 'Hoshiarpur', 'Jalandhar', 'Kapurthala', 'Ludhiana',
    'Malerkotla', 'Mansa', 'Moga', 'Pathankot', 'Patiala', 'Rupnagar',
    'Sahibzada Ajit Singh Nagar', 'Sangrur', 'Shaheed Bhagat Singh Nagar',
    'Sri Muktsar Sahib', 'Tarn Taran'
  ]),
  ('rajasthan', 'India', 'Rajasthan', 'State', 'RJ', 27.0238, 74.2179, array[
    'Ajmer', 'Alwar', 'Anupgarh', 'Balotra', 'Banswara', 'Baran', 'Barmer',
    'Beawar', 'Bharatpur', 'Bhilwara', 'Bikaner', 'Bundi', 'Chittorgarh',
    'Churu', 'Dausa', 'Deeg', 'Dholpur', 'Didwana-Kuchaman', 'Dudu', 'Dungarpur',
    'Gangapur City', 'Hanumangarh', 'Jaipur', 'Jaipur Rural', 'Jaisalmer',
    'Jalore', 'Jhalawar', 'Jhunjhunu', 'Jodhpur', 'Jodhpur Rural', 'Karauli',
    'Kekri', 'Khairthal-Tijara', 'Kota', 'Kotputli-Behror', 'Nagaur', 'Neem Ka Thana',
    'Pali', 'Phalodi', 'Pratapgarh', 'Rajsamand', 'Salumbar', 'Sanchore',
    'Sawai Madhopur', 'Shahpura', 'Sikar', 'Sirohi', 'Sri Ganganagar', 'Tonk', 'Udaipur'
  ]),
  ('sikkim', 'India', 'Sikkim', 'State', 'SK', 27.5330, 88.5122, array[
    'Gangtok', 'Gyalshing', 'Mangan', 'Namchi', 'Pakyong', 'Soreng'
  ]),
  ('tamil-nadu', 'India', 'Tamil Nadu', 'State', 'TN', 11.1271, 78.6569, array[
    'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore',
    'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kanchipuram',
    'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
    'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai',
    'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur',
    'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tirupathur',
    'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore',
    'Viluppuram', 'Virudhunagar'
  ]),
  ('telangana', 'India', 'Telangana', 'State', 'TS', 18.1124, 79.0193, array[
    'Adilabad', 'Bhadradri Kothagudem', 'Hanumakonda', 'Hyderabad', 'Jagtial',
    'Jangaon', 'Jayashankar Bhupalpally', 'Jogulamba Gadwal', 'Kamareddy',
    'Karimnagar', 'Khammam', 'Kumuram Bheem Asifabad', 'Mahabubabad',
    'Mahabubnagar', 'Mancherial', 'Medak', 'Medchal-Malkajgiri', 'Mulugu',
    'Nagarkurnool', 'Nalgonda', 'Narayanpet', 'Nirmal', 'Nizamabad',
    'Peddapalli', 'Rajanna Sircilla', 'Rangareddy', 'Sangareddy', 'Siddipet',
    'Suryapet', 'Vikarabad', 'Wanaparthy', 'Warangal', 'Yadadri Bhuvanagiri'
  ]),
  ('tripura', 'India', 'Tripura', 'State', 'TR', 23.9408, 91.9882, array[
    'Dhalai', 'Gomati', 'Khowai', 'North Tripura', 'Sepahijala',
    'South Tripura', 'Unakoti', 'West Tripura'
  ]),
  ('uttar-pradesh', 'India', 'Uttar Pradesh', 'State', 'UP', 26.8467, 80.9462, array[
    'Agra', 'Aligarh', 'Ambedkar Nagar', 'Amethi', 'Amroha', 'Auraiya',
    'Ayodhya', 'Azamgarh', 'Baghpat', 'Bahraich', 'Ballia', 'Balrampur',
    'Banda', 'Barabanki', 'Bareilly', 'Basti', 'Bhadohi', 'Bijnor', 'Budaun',
    'Bulandshahr', 'Chandauli', 'Chitrakoot', 'Deoria', 'Etah', 'Etawah',
    'Farrukhabad', 'Fatehpur', 'Firozabad', 'Gautam Buddha Nagar', 'Ghaziabad',
    'Ghazipur', 'Gonda', 'Gorakhpur', 'Hamirpur', 'Hapur', 'Hardoi', 'Hathras',
    'Jalaun', 'Jaunpur', 'Jhansi', 'Kannauj', 'Kanpur Dehat', 'Kanpur Nagar',
    'Kasganj', 'Kaushambi', 'Kheri', 'Kushinagar', 'Lalitpur', 'Lucknow',
    'Maharajganj', 'Mahoba', 'Mainpuri', 'Mathura', 'Mau', 'Meerut', 'Mirzapur',
    'Moradabad', 'Muzaffarnagar', 'Pilibhit', 'Pratapgarh', 'Prayagraj',
    'Raebareli', 'Rampur', 'Saharanpur', 'Sambhal', 'Sant Kabir Nagar',
    'Shahjahanpur', 'Shamli', 'Shravasti', 'Siddharthnagar', 'Sitapur',
    'Sonbhadra', 'Sultanpur', 'Unnao', 'Varanasi'
  ]),
  ('uttarakhand', 'India', 'Uttarakhand', 'State', 'UK', 30.0668, 79.0193, array[
    'Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar',
    'Nainital', 'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag', 'Tehri Garhwal',
    'Udham Singh Nagar', 'Uttarkashi'
  ]),
  ('west-bengal', 'India', 'West Bengal', 'State', 'WB', 22.9868, 87.8550, array[
    'Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Dakshin Dinajpur',
    'Darjeeling', 'Hooghly', 'Howrah', 'Jalpaiguri', 'Jhargram', 'Kalimpong',
    'Kolkata', 'Malda', 'Murshidabad', 'Nadia', 'North 24 Parganas',
    'Paschim Bardhaman', 'Paschim Medinipur', 'Purba Bardhaman', 'Purba Medinipur',
    'Purulia', 'South 24 Parganas', 'Uttar Dinajpur'
  ]),
  ('andaman-and-nicobar-islands', 'India', 'Andaman and Nicobar Islands', 'Union Territory', 'AN', 11.7401, 92.6586, array[
    'Nicobar', 'North and Middle Andaman', 'South Andaman'
  ]),
  ('chandigarh', 'India', 'Chandigarh', 'Union Territory', 'CH', 30.7333, 76.7794, array[
    'Chandigarh'
  ]),
  ('dadra-and-nagar-haveli-and-daman-and-diu', 'India', 'Dadra and Nagar Haveli and Daman and Diu', 'Union Territory', 'DN', 20.3974, 72.8328, array[
    'Dadra and Nagar Haveli', 'Daman', 'Diu'
  ]),
  ('delhi', 'India', 'Delhi', 'Union Territory', 'DL', 28.6139, 77.2090, array[
    'Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North East Delhi',
    'North West Delhi', 'Shahdara', 'South Delhi', 'South East Delhi',
    'South West Delhi', 'West Delhi'
  ]),
  ('jammu-and-kashmir', 'India', 'Jammu and Kashmir', 'Union Territory', 'JK', 33.7782, 76.5762, array[
    'Anantnag', 'Bandipora', 'Baramulla', 'Budgam', 'Doda', 'Ganderbal',
    'Jammu', 'Kathua', 'Kishtwar', 'Kulgam', 'Kupwara', 'Poonch', 'Pulwama',
    'Rajouri', 'Ramban', 'Reasi', 'Samba', 'Shopian', 'Srinagar', 'Udhampur'
  ]),
  ('ladakh', 'India', 'Ladakh', 'Union Territory', 'LA', 34.1526, 77.5771, array[
    'Kargil', 'Leh'
  ]),
  ('lakshadweep', 'India', 'Lakshadweep', 'Union Territory', 'LD', 10.5667, 72.6417, array[
    'Lakshadweep'
  ]),
  ('puducherry', 'India', 'Puducherry', 'Union Territory', 'PY', 11.9416, 79.8083, array[
    'Karaikal', 'Mahe', 'Puducherry', 'Yanam'
  ])
on conflict (id) do update
  set state_name = excluded.state_name,
      state_type = excluded.state_type,
      state_code = excluded.state_code,
      center_lat = excluded.center_lat,
      center_lng = excluded.center_lng,
      districts = excluded.districts,
      updated_at = now();

-- 3. Server-side geographic validation & normalization helpers
create or replace function public.is_inside_india(p_lat double precision, p_lng double precision)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_lat is not null
    and p_lng is not null
    and p_lat between 6.5 and 37.5
    and p_lng between 68.0 and 97.5;
$$;

create or replace function public.normalize_india_country(p_country text default 'India')
returns text
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_clean text := lower(trim(coalesce(p_country, '')));
begin
  if v_clean = '' or v_clean in ('india', 'in', 'bharat', 'republic of india') then
    return 'India';
  end if;
  return null;
end;
$$;

create or replace function public.normalize_india_state(p_state text)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_raw text := lower(regexp_replace(trim(coalesce(p_state, '')), '\s+', ' ', 'g'));
  v_canonical text;
begin
  if v_raw = '' then
    return null;
  end if;

  -- Common aliases / abbreviations
  v_raw := case v_raw
    when 'hp' then 'himachal pradesh'
    when 'nct of delhi' then 'delhi'
    when 'new delhi' then 'delhi'
    when 'dl' then 'delhi'
    when 'orissa' then 'odisha'
    when 'uttaranchal' then 'uttarakhand'
    when 'pondicherry' then 'puducherry'
    when 'j&k' then 'jammu and kashmir'
    when 'j & k' then 'jammu and kashmir'
    when 'jammu & kashmir' then 'jammu and kashmir'
    when 'andaman & nicobar' then 'andaman and nicobar islands'
    when 'andaman & nicobar islands' then 'andaman and nicobar islands'
    when 'a&n islands' then 'andaman and nicobar islands'
    when 'daman and diu' then 'dadra and nagar haveli and daman and diu'
    when 'dadra and nagar haveli' then 'dadra and nagar haveli and daman and diu'
    when 'dadra & nagar haveli and daman & diu' then 'dadra and nagar haveli and daman and diu'
    when 'uk' then 'uttarakhand'
    when 'up' then 'uttar pradesh'
    when 'mp' then 'madhya pradesh'
    when 'ap' then 'andhra pradesh'
    when 'ts' then 'telangana'
    when 'tn' then 'tamil nadu'
    when 'ka' then 'karnataka'
    when 'mh' then 'maharashtra'
    when 'wb' then 'west bengal'
    when 'rj' then 'rajasthan'
    when 'gj' then 'gujarat'
    when 'pb' then 'punjab'
    when 'hr' then 'haryana'
    when 'cg' then 'chhattisgarh'
    when 'jh' then 'jharkhand'
    when 'br' then 'bihar'
    when 'kl' then 'kerala'
    when 'ga' then 'goa'
    when 'ch' then 'chandigarh'
    else v_raw
  end;

  select il.state_name
  into v_canonical
  from public.india_locations il
  where il.is_active = true
    and (lower(il.state_name) = v_raw or lower(il.state_code) = v_raw)
  limit 1;

  return v_canonical;
end;
$$;

-- 4. Dynamic admin location manager RPC (allows adding/updating districts & states dynamically)
create or replace function public.admin_upsert_india_location(
  p_phone text,
  p_session_token text,
  p_state_name text,
  p_state_type text,
  p_state_code text,
  p_center_lat double precision,
  p_center_lng double precision,
  p_districts text[],
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := trim(coalesce(p_state_name, ''));
  v_id text := regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g');
  v_type text := case when p_state_type = 'Union Territory' then 'Union Territory' else 'State' end;
  v_code text := upper(left(trim(coalesce(p_state_code, '')), 4));
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  if length(v_name) < 2 or v_code = '' then
    return jsonb_build_object('ok', false, 'error', 'Valid state name and code required.');
  end if;

  if not public.is_inside_india(p_center_lat, p_center_lng) then
    return jsonb_build_object('ok', false, 'error', 'Coordinates must be inside India.');
  end if;

  v_id := trim(both '-' from v_id);

  insert into public.india_locations (
    id, country, state_name, state_type, state_code, center_lat, center_lng, districts, is_active, updated_at
  ) values (
    v_id, 'India', v_name, v_type, v_code, p_center_lat, p_center_lng, coalesce(p_districts, '{}'::text[]), coalesce(p_is_active, true), now()
  )
  on conflict (id) do update
    set state_name = excluded.state_name,
        state_type = excluded.state_type,
        state_code = excluded.state_code,
        center_lat = excluded.center_lat,
        center_lng = excluded.center_lng,
        districts = excluded.districts,
        is_active = excluded.is_active,
        updated_at = now();

  return jsonb_build_object('ok', true, 'id', v_id, 'stateName', v_name);
end;
$$;

grant execute on function public.admin_upsert_india_location(text, text, text, text, text, double precision, double precision, text[], boolean) to anon, authenticated;

-- ============================================================================
-- Migration 2: Pan-India Listing, Draft & Community POI RPCs
-- Replaces HP-only bounding box restrictions with India-wide validation and
-- server-side state/country normalization, preserving all existing auth,
-- ownership, booking, payment, and coupon logic.
-- ============================================================================

-- 1. Community POI (user)
drop function if exists public.add_hp_community_poi(text, text, text, double precision, double precision, text, text);

create or replace function public.add_hp_community_poi(
  p_name text,
  p_cat text,
  p_place text,
  p_lat double precision,
  p_lng double precision,
  p_phone text,
  p_session_token text,
  p_state text default '',
  p_country text default 'India'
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
  v_country text := public.normalize_india_country(p_country);
  v_state text := case
    when trim(coalesce(p_state, '')) <> '' then coalesce(public.normalize_india_state(p_state), '')
    when p_lat between 30.25 and 33.45 and p_lng between 75.45 and 79.15 then 'Himachal Pradesh'
    else ''
  end;
  v_id text := 'in-user-' || floor(extract(epoch from now()) * 1000)::bigint::text;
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

  if v_country is null then
    return jsonb_build_object('ok', false, 'error', 'HimNivas currently supports locations in India only.');
  end if;

  if trim(coalesce(p_state, '')) <> '' and v_state = '' then
    return jsonb_build_object('ok', false, 'error', 'Invalid Indian State or Union Territory.');
  end if;

  if not public.is_inside_india(p_lat, p_lng) then
    return jsonb_build_object('ok', false, 'error', 'Location must be inside India.');
  end if;

  insert into public.hp_community_pois (id, name, cat, place, lat, lng, submitted_by_phone, country, state)
  values (v_id, v_name, v_cat, v_place, round(p_lat::numeric, 5)::double precision, round(p_lng::numeric, 5)::double precision, v_clean, v_country, v_state);

  return jsonb_build_object(
    'ok', true,
    'poi', jsonb_build_object(
      'id', v_id,
      'name', v_name,
      'cat', v_cat,
      'place', v_place,
      'country', v_country,
      'state', v_state,
      'lat', round(p_lat::numeric, 5)::double precision,
      'lng', round(p_lng::numeric, 5)::double precision
    )
  );
end;
$$;
grant execute on function public.add_hp_community_poi(text, text, text, double precision, double precision, text, text, text, text) to anon, authenticated;

-- 2. Community POI (admin)
drop function if exists public.admin_add_poi(text, text, text, text, text, double precision, double precision);

create or replace function public.admin_add_poi(
  p_phone text,
  p_session_token text,
  p_name text,
  p_cat text,
  p_place text,
  p_lat double precision,
  p_lng double precision,
  p_state text default '',
  p_country text default 'India'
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
  v_country text := public.normalize_india_country(p_country);
  v_state text := case
    when trim(coalesce(p_state, '')) <> '' then coalesce(public.normalize_india_state(p_state), '')
    when p_lat between 30.25 and 33.45 and p_lng between 75.45 and 79.15 then 'Himachal Pradesh'
    else ''
  end;
  v_id text := 'in-admin-' || floor(extract(epoch from now()) * 1000)::bigint::text;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  if length(v_name) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid name (min 3 characters).');
  end if;

  if v_cat not in ('university', 'college', 'coaching', 'library', 'organisation') then
    return jsonb_build_object('ok', false, 'error', 'Invalid category.');
  end if;

  if v_country is null then
    return jsonb_build_object('ok', false, 'error', 'Country must be India.');
  end if;

  if trim(coalesce(p_state, '')) <> '' and v_state = '' then
    return jsonb_build_object('ok', false, 'error', 'Invalid Indian State or Union Territory.');
  end if;

  if not public.is_inside_india(p_lat, p_lng) then
    return jsonb_build_object('ok', false, 'error', 'Coordinates must be inside India.');
  end if;

  insert into public.hp_community_pois (id, name, cat, place, lat, lng, submitted_by_phone, country, state)
  values (v_id, v_name, v_cat, v_place, round(p_lat::numeric, 5)::double precision, round(p_lng::numeric, 5)::double precision, v_clean, v_country, v_state);

  return jsonb_build_object('ok', true, 'id', v_id, 'state', v_state, 'country', v_country);
end;
$$;

grant execute on function public.admin_add_poi(text, text, text, text, text, double precision, double precision, text, text) to anon, authenticated;

-- 3. Create listing with contact (Pan-India + monetization preserved untouched)
drop function if exists public.create_listing_with_contact(
  text, text, text, text, double precision, double precision, text, text,
  integer, integer, integer, text, text, jsonb, text, text, text[],
  boolean, boolean, boolean, text, text, text, text, text, text, text, text,
  text, text, text, text, text, text, text, text, text, integer, date, text, text,
  jsonb, jsonb, text, text, text, boolean
);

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
  p_session_token text default '',
  p_plan_type text default 'initial_99',
  p_coupon_code text default '',
  p_payment_method text default 'upi',
  p_payment_ref text default '',
  p_property_category text default 'pg',
  p_description text default '',
  p_district text default '',
  p_city text default '',
  p_locality text default '',
  p_full_address text default '',
  p_nearby_landmark text default '',
  p_nearby_college text default '',
  p_price_unit text default 'month',
  p_total_units integer default 1,
  p_available_from date default null,
  p_availability_status text default 'available',
  p_min_stay text default '1 Month',
  p_category_details jsonb default '{}'::jsonb,
  p_photo_meta jsonb default '[]'::jsonb,
  p_whatsapp_number text default '',
  p_owner_email text default '',
  p_owner_type text default 'Individual',
  p_authorization_confirmed boolean default true,
  p_state text default 'Himachal Pradesh',
  p_country text default 'India'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner_clean text := regexp_replace(coalesce(p_owner_phone, ''), '\D', '', 'g');
  v_creator_clean text := coalesce(nullif(regexp_replace(coalesce(p_created_by_phone, ''), '\D', '', 'g'), ''), v_owner_clean);
  v_wa_clean text := regexp_replace(coalesce(nullif(trim(p_whatsapp_number), ''), v_owner_clean), '\D', '', 'g');
  v_cfg public.platform_settings%rowtype;
  v_auto_approve boolean := true;
  v_fee_enabled boolean := true;
  v_is_admin boolean := false;
  v_coupon_code text := upper(trim(coalesce(p_coupon_code, '')));
  v_coupon public.coupons%rowtype;
  v_plan text := 'initial_99';
  v_method text := lower(coalesce(nullif(trim(p_payment_method), ''), 'upi'));
  v_ref text := trim(coalesce(p_payment_ref, ''));
  v_amount integer := 0;
  v_pay_status text := 'paid';
  v_list_status text := 'approved';
  v_list_expires_at timestamptz := null;
  v_pay_valid_until timestamptz := null;
  v_pay_id text := 'pay-' || replace(gen_random_uuid()::text, '-', '');
  v_owner_id uuid;
  v_cat text := case when p_property_category in ('individual_room','pg','hostel','flat','independent_house','homestay') then p_property_category else 'pg' end;
  v_price_unit text := case when p_price_unit = 'night' then 'night' else 'month' end;
  v_avail_status text := case when p_availability_status in ('available','limited','full','coming_soon') then p_availability_status else 'available' end;
  v_owner_type text := case when p_owner_type in ('Individual','Property Manager','Dealer') then p_owner_type else 'Individual' end;
  v_prop_code text;
  v_existing public.listings%rowtype;
  v_total_units integer := greatest(coalesce(p_total_units, 1), coalesce(p_vacant_beds, 0), 1);
  v_country text := public.normalize_india_country(p_country);
  v_state text := public.normalize_india_state(p_state);
  v_district text := trim(coalesce(p_district, ''));
  v_city text := trim(coalesce(p_city, ''));
  v_locality text := trim(coalesce(p_locality, ''));
  v_area text;
begin
  if not public.validate_indian_mobile(v_owner_clean) then
    raise exception 'Invalid owner WhatsApp/mobile number. Must be a real 10-digit Indian mobile number.';
  end if;

  if not public.verify_user_session(v_creator_clean, p_session_token) then
    raise exception 'Verified mobile login session required to publish a property.';
  end if;

  v_is_admin := public.verify_admin_session(v_creator_clean, p_session_token);
  if not v_is_admin and v_owner_clean <> v_creator_clean then
    raise exception 'Owner mobile number must match your verified signed-in mobile number.';
  end if;

  if v_country is null then
    raise exception 'HimNivas currently accepts properties in India only.';
  end if;

  if v_state is null then
    raise exception 'Please select a valid Indian State or Union Territory.';
  end if;

  if not public.is_inside_india(p_lat, p_lng) then
    raise exception 'Please pin your property location inside India.';
  end if;

  if not coalesce(p_authorization_confirmed, true) then
    raise exception 'Owner authorization confirmation is required before publishing.';
  end if;

  v_area := coalesce(
    nullif(trim(p_area), ''),
    nullif(trim(concat_ws(', ', nullif(v_locality, ''), nullif(v_city, ''), nullif(v_district, ''), v_state)), ''),
    v_state
  );

  select * into v_existing from public.listings where id = p_id;
  if found and not public.is_listing_owner(v_existing.created_by_phone, v_existing.owner_phone, v_creator_clean) then
    raise exception 'Listing ID already belongs to another owner.';
  end if;
  if found and v_existing.status <> 'draft' then
    raise exception 'This listing has already been submitted. Use Edit Listing to update details.';
  end if;

  v_prop_code := coalesce(nullif(v_existing.property_code, ''), public.generate_property_code(v_cat));

  select * into v_cfg from public.platform_settings where id = 'default';
  v_auto_approve := coalesce(v_cfg.auto_approve_listings, true);
  v_fee_enabled := coalesce(v_cfg.listing_fee_enabled, true);

  if not v_fee_enabled or v_is_admin then
    v_plan := 'free';
    v_amount := 0;
    v_method := case when v_is_admin then 'founder_free' else 'free' end;
    v_pay_status := 'paid';
    v_list_status := case when v_is_admin or v_auto_approve then 'approved' else 'pending' end;
  elsif v_coupon_code <> '' then
    select * into v_coupon from public.coupons where code = v_coupon_code for update;
    if not found or not v_coupon.is_active then
      raise exception 'Invalid or inactive coupon code.';
    end if;
    if v_coupon.used_count >= v_coupon.max_uses then
      raise exception 'Coupon % has reached its limit of % users.', v_coupon_code, v_coupon.max_uses;
    end if;
    if exists (select 1 from public.coupon_redemptions where coupon_code = v_coupon_code and owner_phone = v_creator_clean) then
      raise exception 'You have already used coupon % on your mobile number.', v_coupon_code;
    end if;

    update public.coupons set used_count = used_count + 1 where code = v_coupon_code;
    insert into public.coupon_redemptions (coupon_code, owner_phone, listing_id)
    values (v_coupon_code, v_creator_clean, p_id);

    v_plan := 'coupon_free_2m';
    v_amount := 0;
    v_method := 'coupon';
    v_ref := v_coupon_code;
    v_pay_status := 'free_coupon';
    v_list_expires_at := now() + make_interval(months => v_coupon.free_months);
    v_pay_valid_until := v_list_expires_at;
    v_list_status := case when v_auto_approve then 'approved' else 'pending' end;
  else
    if length(v_ref) < 6 then
      raise exception 'Please enter a valid UPI UTR / Payment Reference ID (min 6 characters).';
    end if;

    v_method := case when v_method = 'razorpay' then 'razorpay' else 'upi' end;
    if exists (
      select 1 from public.listing_payments
      where payment_ref = v_ref
        and payment_method in ('upi', 'razorpay')
        and payment_status in ('paid', 'pending_verification')
    ) then
      raise exception 'This payment reference / UTR has already been submitted for another listing.';
    end if;

    v_plan := 'initial_99';
    v_amount := coalesce(v_cfg.one_time_price_inr, 99);
    v_pay_valid_until := now() + interval '30 days';
    v_list_expires_at := null;
    v_pay_status := 'pending_verification';
    v_list_status := 'pending';
  end if;

  v_owner_id := public.upsert_owner_profile(
    v_creator_clean,
    trim(p_owner_name),
    v_owner_clean,
    v_wa_clean,
    trim(coalesce(p_owner_email, '')),
    v_owner_type
  );

  insert into public.listings (
    id, title, area, nearest_landmark_id, lat, lng, gender, room_type,
    rent, deposit, vacant_beds, electricity, gate_rule, amenities,
    owner_name, owner_phone, created_by_phone,
    photos, is_off_maps, is_featured, verified_vacant_today, last_verified_text, note,
    status, is_verified, listing_plan, plan_expires_at, payment_status, coupon_used,
    owner_id, property_code, property_category, description, country, state, district, city, locality,
    nearby_landmark, nearby_college, price_unit, total_units, available_from,
    availability_status, min_stay, category_details, photo_meta,
    owner_type, whatsapp_number, authorization_confirmed, rejection_reason, updated_at
  ) values (
    p_id, trim(p_title), v_area, coalesce(p_nearest_landmark_id, 'custom'), p_lat, p_lng, p_gender, p_room_type,
    p_rent, p_deposit, p_vacant_beds, trim(p_electricity), trim(p_gate_rule), coalesce(p_amenities, '{}'::jsonb),
    trim(p_owner_name), v_owner_clean, v_creator_clean,
    coalesce(p_photos, '{}'::text[]), coalesce(p_is_off_maps, true), false,
    (p_vacant_beds > 0), coalesce(p_last_verified_text, 'Verified Live'), coalesce(nullif(trim(p_note), ''), trim(coalesce(p_description, ''))),
    v_list_status, false, v_plan, v_list_expires_at, v_pay_status, v_coupon_code,
    v_owner_id, v_prop_code, v_cat, trim(coalesce(p_description, '')), v_country, v_state, v_district, v_city, v_locality,
    trim(coalesce(p_nearby_landmark, '')), trim(coalesce(p_nearby_college, '')), v_price_unit, v_total_units, p_available_from,
    v_avail_status, coalesce(nullif(trim(p_min_stay), ''), '1 Month'), coalesce(p_category_details, '{}'::jsonb), coalesce(p_photo_meta, '[]'::jsonb),
    v_owner_type, v_wa_clean, coalesce(p_authorization_confirmed, true), '', now()
  )
  on conflict (id) do update
    set title = excluded.title,
        area = excluded.area,
        nearest_landmark_id = excluded.nearest_landmark_id,
        lat = excluded.lat,
        lng = excluded.lng,
        gender = excluded.gender,
        room_type = excluded.room_type,
        rent = excluded.rent,
        deposit = excluded.deposit,
        vacant_beds = excluded.vacant_beds,
        electricity = excluded.electricity,
        gate_rule = excluded.gate_rule,
        amenities = excluded.amenities,
        owner_name = excluded.owner_name,
        owner_phone = excluded.owner_phone,
        photos = excluded.photos,
        is_off_maps = excluded.is_off_maps,
        verified_vacant_today = excluded.verified_vacant_today,
        last_verified_text = excluded.last_verified_text,
        note = excluded.note,
        status = excluded.status,
        listing_plan = excluded.listing_plan,
        plan_expires_at = excluded.plan_expires_at,
        payment_status = excluded.payment_status,
        coupon_used = excluded.coupon_used,
        owner_id = excluded.owner_id,
        property_code = excluded.property_code,
        property_category = excluded.property_category,
        description = excluded.description,
        country = excluded.country,
        state = excluded.state,
        district = excluded.district,
        city = excluded.city,
        locality = excluded.locality,
        nearby_landmark = excluded.nearby_landmark,
        nearby_college = excluded.nearby_college,
        price_unit = excluded.price_unit,
        total_units = excluded.total_units,
        available_from = excluded.available_from,
        availability_status = excluded.availability_status,
        min_stay = excluded.min_stay,
        category_details = excluded.category_details,
        photo_meta = excluded.photo_meta,
        owner_type = excluded.owner_type,
        whatsapp_number = excluded.whatsapp_number,
        authorization_confirmed = excluded.authorization_confirmed,
        rejection_reason = '',
        updated_at = now();

  insert into public.listing_contacts (
    listing_id, owner_name, owner_phone, owner_id, full_address, owner_email, whatsapp_number, owner_type
  )
  values (
    p_id, trim(p_owner_name), v_owner_clean, v_owner_id,
    trim(coalesce(p_full_address, '')), trim(coalesce(p_owner_email, '')), v_wa_clean, v_owner_type
  )
  on conflict (listing_id) do update
    set owner_name = excluded.owner_name,
        owner_phone = excluded.owner_phone,
        owner_id = excluded.owner_id,
        full_address = excluded.full_address,
        owner_email = excluded.owner_email,
        whatsapp_number = excluded.whatsapp_number,
        owner_type = excluded.owner_type;

  perform public.sync_primary_property_unit(
    p_id, v_cat, p_room_type, v_total_units, p_vacant_beds,
    p_rent, v_price_unit, p_deposit, v_avail_status, p_available_from,
    p_min_stay, (v_list_status = 'approved')
  );

  insert into public.listing_payments (
    id, listing_id, property_code, listing_title, owner_phone, plan_type, amount_inr, coupon_code, payment_method, payment_ref, payment_status, valid_until
  ) values (
    v_pay_id, p_id, v_prop_code, trim(p_title), v_creator_clean, v_plan, v_amount, v_coupon_code, v_method, v_ref, v_pay_status, v_pay_valid_until
  );

  return jsonb_build_object(
    'ok', true,
    'id', p_id,
    'propertyCode', v_prop_code,
    'ownerId', v_owner_id,
    'country', v_country,
    'state', v_state,
    'status', v_list_status,
    'plan', v_plan,
    'amountInr', v_amount,
    'paymentStatus', v_pay_status,
    'validUntil', v_list_expires_at
  );
end;
$$;
grant execute on function public.create_listing_with_contact(
  text, text, text, text, double precision, double precision, text, text,
  integer, integer, integer, text, text, jsonb, text, text, text[],
  boolean, boolean, boolean, text, text, text, text, text, text, text, text,
  text, text, text, text, text, text, text, text, text, integer, date, text, text,
  jsonb, jsonb, text, text, text, boolean, text, text
) to anon, authenticated;

-- 4. Owner update full listing (Pan-India)
drop function if exists public.owner_update_full_listing(
  text, text, text, text, text, text, text, text, text, text, text, text, text,
  double precision, double precision, text, text, integer, text, integer, integer, integer,
  date, text, text, text, text, jsonb, jsonb, text[], jsonb, boolean,
  text, text, text, text, text, boolean
);

create or replace function public.owner_update_full_listing(
  p_id text,
  p_phone text,
  p_session_token text,
  p_property_category text,
  p_title text,
  p_description text,
  p_district text,
  p_city text,
  p_locality text,
  p_area text,
  p_full_address text,
  p_nearby_landmark text,
  p_nearby_college text,
  p_lat double precision,
  p_lng double precision,
  p_gender text,
  p_room_type text,
  p_rent integer,
  p_price_unit text,
  p_deposit integer,
  p_total_units integer,
  p_vacant_beds integer,
  p_available_from date,
  p_availability_status text,
  p_min_stay text,
  p_electricity text,
  p_gate_rule text,
  p_amenities jsonb,
  p_category_details jsonb,
  p_photos text[],
  p_photo_meta jsonb,
  p_is_off_maps boolean,
  p_owner_name text,
  p_owner_phone text,
  p_whatsapp_number text,
  p_owner_email text,
  p_owner_type text,
  p_authorization_confirmed boolean default true,
  p_state text default 'Himachal Pradesh',
  p_country text default 'India'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_owner_clean text := regexp_replace(coalesce(p_owner_phone, ''), '\D', '', 'g');
  v_wa_clean text := regexp_replace(coalesce(nullif(trim(p_whatsapp_number), ''), v_owner_clean), '\D', '', 'g');
  v_cat text := case when p_property_category in ('individual_room','pg','hostel','flat','independent_house','homestay') then p_property_category else 'pg' end;
  v_price_unit text := case when p_price_unit = 'night' then 'night' else 'month' end;
  v_avail_status text := case when p_availability_status in ('available','limited','full','coming_soon') then p_availability_status else 'available' end;
  v_owner_type text := case when p_owner_type in ('Individual','Property Manager','Dealer') then p_owner_type else 'Individual' end;
  v_existing public.listings%rowtype;
  v_owner_id uuid;
  v_total_units integer := greatest(coalesce(p_total_units, 1), coalesce(p_vacant_beds, 0), 1);
  v_next_status text;
  v_is_admin boolean := false;
  v_country text := public.normalize_india_country(p_country);
  v_state text := public.normalize_india_state(p_state);
  v_district text := trim(coalesce(p_district, ''));
  v_city text := trim(coalesce(p_city, ''));
  v_locality text := trim(coalesce(p_locality, ''));
  v_area text;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified owner login session required.');
  end if;
  if not public.validate_indian_mobile(v_owner_clean) then
    return jsonb_build_object('ok', false, 'error', 'Invalid 10-digit Indian mobile number.');
  end if;
  v_is_admin := public.verify_admin_session(v_clean, p_session_token);
  if not v_is_admin and v_owner_clean <> v_clean then
    return jsonb_build_object('ok', false, 'error', 'Owner mobile number must match your verified signed-in mobile number.');
  end if;
  if v_country is null then
    return jsonb_build_object('ok', false, 'error', 'HimNivas currently supports properties inside India only.');
  end if;
  if v_state is null then
    return jsonb_build_object('ok', false, 'error', 'Please select a valid Indian State or Union Territory.');
  end if;
  if not public.is_inside_india(p_lat, p_lng) then
    return jsonb_build_object('ok', false, 'error', 'Location must be inside India.');
  end if;

  v_area := coalesce(
    nullif(trim(p_area), ''),
    nullif(trim(concat_ws(', ', nullif(v_locality, ''), nullif(v_city, ''), nullif(v_district, ''), v_state)), ''),
    v_state
  );

  select * into v_existing
  from public.listings
  where id = p_id and public.is_listing_owner(created_by_phone, owner_phone, v_clean)
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Property not found or not owned by you.');
  end if;

  v_next_status := case when v_existing.status = 'rejected' then 'pending' else v_existing.status end;

  v_owner_id := public.upsert_owner_profile(
    v_clean, trim(p_owner_name), v_owner_clean, v_wa_clean, trim(coalesce(p_owner_email, '')), v_owner_type
  );

  update public.listings
  set
    owner_id = v_owner_id,
    property_code = coalesce(nullif(property_code, ''), public.generate_property_code(v_cat)),
    property_category = v_cat,
    title = trim(p_title),
    description = trim(coalesce(p_description, '')),
    note = trim(coalesce(p_description, '')),
    country = v_country,
    state = v_state,
    district = v_district,
    city = v_city,
    locality = v_locality,
    area = v_area,
    nearby_landmark = trim(coalesce(p_nearby_landmark, '')),
    nearby_college = trim(coalesce(p_nearby_college, '')),
    lat = p_lat,
    lng = p_lng,
    gender = p_gender,
    room_type = p_room_type,
    rent = p_rent,
    price_unit = v_price_unit,
    deposit = greatest(0, coalesce(p_deposit, 0)),
    total_units = v_total_units,
    vacant_beds = greatest(0, coalesce(p_vacant_beds, 0)),
    available_from = p_available_from,
    availability_status = v_avail_status,
    min_stay = coalesce(nullif(trim(p_min_stay), ''), '1 Month'),
    electricity = trim(p_electricity),
    gate_rule = trim(p_gate_rule),
    amenities = coalesce(p_amenities, '{}'::jsonb),
    category_details = coalesce(p_category_details, '{}'::jsonb),
    photos = coalesce(p_photos, '{}'::text[]),
    photo_meta = coalesce(p_photo_meta, '[]'::jsonb),
    is_off_maps = coalesce(p_is_off_maps, true),
    owner_name = trim(p_owner_name),
    owner_phone = v_owner_clean,
    whatsapp_number = v_wa_clean,
    owner_type = v_owner_type,
    authorization_confirmed = coalesce(p_authorization_confirmed, true),
    verified_vacant_today = (coalesce(p_vacant_beds, 0) > 0),
    last_verified_text = case
      when coalesce(p_vacant_beds, 0) > 0 then 'Verified Vacant · Updated Today'
      else 'Waitlist / Full · Updated Today'
    end,
    status = v_next_status,
    rejection_reason = case when v_existing.status = 'rejected' then '' else rejection_reason end,
    updated_at = now()
  where id = p_id;

  insert into public.listing_contacts (
    listing_id, owner_name, owner_phone, owner_id, full_address, owner_email, whatsapp_number, owner_type
  )
  values (
    p_id, trim(p_owner_name), v_owner_clean, v_owner_id,
    trim(coalesce(p_full_address, '')), trim(coalesce(p_owner_email, '')), v_wa_clean, v_owner_type
  )
  on conflict (listing_id) do update
    set owner_name = excluded.owner_name,
        owner_phone = excluded.owner_phone,
        owner_id = excluded.owner_id,
        full_address = excluded.full_address,
        owner_email = excluded.owner_email,
        whatsapp_number = excluded.whatsapp_number,
        owner_type = excluded.owner_type;

  perform public.sync_primary_property_unit(
    p_id, v_cat, p_room_type, v_total_units, greatest(0, coalesce(p_vacant_beds, 0)),
    p_rent, v_price_unit, greatest(0, coalesce(p_deposit, 0)),
    v_avail_status, p_available_from, p_min_stay, (v_next_status = 'approved')
  );

  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_next_status, 'state', v_state, 'country', v_country);
end;
$$;

grant execute on function public.owner_update_full_listing(
  text, text, text, text, text, text, text, text, text, text, text, text, text,
  double precision, double precision, text, text, integer, text, integer, integer, integer,
  date, text, text, text, text, jsonb, jsonb, text[], jsonb, boolean,
  text, text, text, text, text, boolean, text, text
) to anon, authenticated;

-- 5. Save listing draft (Pan-India)
drop function if exists public.save_listing_draft(
  text, text, text, text, text, text, text, text, text, text, text, text, text,
  double precision, double precision, text, text, integer, text, integer, integer, integer,
  date, text, text, text, text, jsonb, jsonb, text[], jsonb, boolean,
  text, text, text, text, text
);

create or replace function public.save_listing_draft(
  p_id text,
  p_phone text,
  p_session_token text,
  p_property_category text default 'pg',
  p_title text default '',
  p_description text default '',
  p_district text default '',
  p_city text default '',
  p_locality text default '',
  p_area text default '',
  p_full_address text default '',
  p_nearby_landmark text default '',
  p_nearby_college text default '',
  p_lat double precision default 22.5937,
  p_lng double precision default 78.9629,
  p_gender text default 'Co-ed / Any',
  p_room_type text default 'Shared PG',
  p_rent integer default 0,
  p_price_unit text default 'month',
  p_deposit integer default 0,
  p_total_units integer default 1,
  p_vacant_beds integer default 1,
  p_available_from date default null,
  p_availability_status text default 'available',
  p_min_stay text default '1 Month',
  p_electricity text default 'Sub-meter ₹7/unit',
  p_gate_rule text default '9:30 PM Gate · Room heater allowed',
  p_amenities jsonb default '{}'::jsonb,
  p_category_details jsonb default '{}'::jsonb,
  p_photos text[] default '{}'::text[],
  p_photo_meta jsonb default '[]'::jsonb,
  p_is_off_maps boolean default true,
  p_owner_name text default '',
  p_owner_phone text default '',
  p_whatsapp_number text default '',
  p_owner_email text default '',
  p_owner_type text default 'Individual',
  p_state text default '',
  p_country text default 'India'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_owner_clean text := coalesce(nullif(regexp_replace(coalesce(p_owner_phone, ''), '\D', '', 'g'), ''), v_clean);
  v_wa_clean text := regexp_replace(coalesce(nullif(trim(p_whatsapp_number), ''), v_owner_clean), '\D', '', 'g');
  v_cat text := case when p_property_category in ('individual_room','pg','hostel','flat','independent_house','homestay') then p_property_category else 'pg' end;
  v_price_unit text := case when p_price_unit = 'night' then 'night' else 'month' end;
  v_avail_status text := case when p_availability_status in ('available','limited','full','coming_soon') then p_availability_status else 'available' end;
  v_owner_type text := case when p_owner_type in ('Individual','Property Manager','Dealer') then p_owner_type else 'Individual' end;
  v_lat double precision := case when public.is_inside_india(p_lat, p_lng) then p_lat else 22.5937 end;
  v_lng double precision := case when public.is_inside_india(p_lat, p_lng) then p_lng else 78.9629 end;
  v_country text := coalesce(public.normalize_india_country(p_country), 'India');
  v_state text := coalesce(public.normalize_india_state(p_state), '');
  v_existing public.listings%rowtype;
  v_owner_id uuid;
  v_prop_code text;
  v_title text := coalesce(nullif(trim(p_title), ''), 'Untitled Property Draft');
  v_area text := coalesce(
    nullif(trim(p_area), ''),
    nullif(trim(concat_ws(', ', nullif(trim(p_locality), ''), nullif(trim(p_city), ''), nullif(trim(p_district), ''), nullif(v_state, ''))), ''),
    nullif(v_state, ''),
    'India'
  );
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login session required to save draft.');
  end if;

  if not public.verify_admin_session(v_clean, p_session_token) then
    v_owner_clean := v_clean;
  end if;

  select * into v_existing from public.listings where id = p_id;
  if found then
    if not public.is_listing_owner(v_existing.created_by_phone, v_existing.owner_phone, v_clean) then
      return jsonb_build_object('ok', false, 'error', 'You do not have permission to edit this draft.');
    end if;
    if v_existing.status <> 'draft' then
      return jsonb_build_object('ok', false, 'error', 'Submitted listings cannot be reverted to draft. Use Edit Listing instead.');
    end if;
  end if;

  v_prop_code := coalesce(nullif(v_existing.property_code, ''), public.generate_property_code(v_cat));
  v_owner_id := public.upsert_owner_profile(
    v_clean,
    coalesce(nullif(trim(p_owner_name), ''), 'Property Owner'),
    v_owner_clean,
    v_wa_clean,
    trim(coalesce(p_owner_email, '')),
    v_owner_type
  );

  insert into public.listings (
    id, title, area, nearest_landmark_id, lat, lng, gender, room_type,
    rent, deposit, vacant_beds, electricity, gate_rule, amenities,
    owner_name, owner_phone, created_by_phone,
    photos, is_off_maps, is_featured, verified_vacant_today, last_verified_text, note,
    status, is_verified, listing_plan, payment_status,
    owner_id, property_code, property_category, description, country, state, district, city, locality,
    nearby_landmark, nearby_college, price_unit, total_units, available_from,
    availability_status, min_stay, category_details, photo_meta,
    owner_type, whatsapp_number, authorization_confirmed, updated_at
  ) values (
    p_id, v_title, v_area, 'custom', v_lat, v_lng, coalesce(nullif(trim(p_gender), ''), 'Co-ed / Any'), coalesce(nullif(trim(p_room_type), ''), 'Shared PG'),
    greatest(0, coalesce(p_rent, 0)), greatest(0, coalesce(p_deposit, 0)), greatest(0, coalesce(p_vacant_beds, 0)),
    coalesce(nullif(trim(p_electricity), ''), 'Sub-meter ₹7/unit'),
    coalesce(nullif(trim(p_gate_rule), ''), 'Standard house rules'),
    coalesce(p_amenities, '{}'::jsonb),
    coalesce(nullif(trim(p_owner_name), ''), 'Property Owner'), v_owner_clean, v_clean,
    coalesce(p_photos, '{}'::text[]), coalesce(p_is_off_maps, true), false,
    false, 'Draft', trim(coalesce(p_description, '')),
    'draft', false, 'free', 'paid',
    v_owner_id, v_prop_code, v_cat, trim(coalesce(p_description, '')), v_country, v_state, trim(coalesce(p_district, '')), trim(coalesce(p_city, '')), trim(coalesce(p_locality, '')),
    trim(coalesce(p_nearby_landmark, '')), trim(coalesce(p_nearby_college, '')), v_price_unit, greatest(1, coalesce(p_total_units, 1)), p_available_from,
    v_avail_status, coalesce(nullif(trim(p_min_stay), ''), '1 Month'), coalesce(p_category_details, '{}'::jsonb), coalesce(p_photo_meta, '[]'::jsonb),
    v_owner_type, v_wa_clean, false, now()
  )
  on conflict (id) do update
    set title = excluded.title,
        area = excluded.area,
        lat = excluded.lat,
        lng = excluded.lng,
        gender = excluded.gender,
        room_type = excluded.room_type,
        rent = excluded.rent,
        deposit = excluded.deposit,
        vacant_beds = excluded.vacant_beds,
        electricity = excluded.electricity,
        gate_rule = excluded.gate_rule,
        amenities = excluded.amenities,
        owner_name = excluded.owner_name,
        owner_phone = excluded.owner_phone,
        photos = excluded.photos,
        is_off_maps = excluded.is_off_maps,
        note = excluded.note,
        owner_id = excluded.owner_id,
        property_code = excluded.property_code,
        property_category = excluded.property_category,
        description = excluded.description,
        country = excluded.country,
        state = excluded.state,
        district = excluded.district,
        city = excluded.city,
        locality = excluded.locality,
        nearby_landmark = excluded.nearby_landmark,
        nearby_college = excluded.nearby_college,
        price_unit = excluded.price_unit,
        total_units = excluded.total_units,
        available_from = excluded.available_from,
        availability_status = excluded.availability_status,
        min_stay = excluded.min_stay,
        category_details = excluded.category_details,
        photo_meta = excluded.photo_meta,
        owner_type = excluded.owner_type,
        whatsapp_number = excluded.whatsapp_number,
        updated_at = now();

  insert into public.listing_contacts (
    listing_id, owner_name, owner_phone, owner_id, full_address, owner_email, whatsapp_number, owner_type
  )
  values (
    p_id, coalesce(nullif(trim(p_owner_name), ''), 'Property Owner'), v_owner_clean, v_owner_id,
    trim(coalesce(p_full_address, '')), trim(coalesce(p_owner_email, '')), v_wa_clean, v_owner_type
  )
  on conflict (listing_id) do update
    set owner_name = excluded.owner_name,
        owner_phone = excluded.owner_phone,
        owner_id = excluded.owner_id,
        full_address = excluded.full_address,
        owner_email = excluded.owner_email,
        whatsapp_number = excluded.whatsapp_number,
        owner_type = excluded.owner_type;

  perform public.sync_primary_property_unit(
    p_id, v_cat, coalesce(nullif(trim(p_room_type), ''), 'Shared PG'),
    greatest(1, coalesce(p_total_units, 1)), greatest(0, coalesce(p_vacant_beds, 0)),
    greatest(0, coalesce(p_rent, 0)), v_price_unit, greatest(0, coalesce(p_deposit, 0)),
    v_avail_status, p_available_from, p_min_stay, false
  );

  return jsonb_build_object('ok', true, 'id', p_id, 'propertyCode', v_prop_code, 'status', 'draft');
end;
$$;

grant execute on function public.save_listing_draft(
  text, text, text, text, text, text, text, text, text, text, text, text, text,
  double precision, double precision, text, text, integer, text, integer, integer, integer,
  date, text, text, text, text, jsonb, jsonb, text[], jsonb, boolean,
  text, text, text, text, text, text, text
) to anon, authenticated;

-- ============================================================================
-- Migration 3: Include country & state in Owner & Admin Dashboard RPC payloads
-- Preserves all existing fields, queries, stats, and auth checks.
-- ============================================================================

create or replace function public.owner_get_my_dashboard(p_phone text, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_owner jsonb := null;
  v_listings jsonb := '[]'::jsonb;
  v_payments jsonb := '[]'::jsonb;
  v_bookings jsonb := '[]'::jsonb;
  v_enquiries jsonb := '[]'::jsonb;
  v_notifications jsonb := '[]'::jsonb;
  v_stats jsonb := '{}'::jsonb;
  v_total_props integer := 0;
  v_active_props integer := 0;
  v_pending_props integer := 0;
  v_total_views integer := 0;
  v_unique_visitors integer := 0;
  v_total_enquiries integer := 0;
  v_whatsapp_clicks integer := 0;
  v_call_clicks integer := 0;
  v_total_bookings integer := 0;
  v_new_requests integer := 0;
  v_pending_bookings integer := 0;
  v_accepted_bookings integer := 0;
  v_confirmed_bookings integer := 0;
  v_rejected_bookings integer := 0;
  v_cancelled_bookings integer := 0;
  v_unread_notif integer := 0;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login required.');
  end if;

  perform public.expire_overdue_listings();

  select jsonb_build_object(
    'id', o.id,
    'userPhone', o.user_phone,
    'ownerName', o.owner_name,
    'mobileNumber', o.mobile_number,
    'whatsappNumber', o.whatsapp_number,
    'email', o.email,
    'ownerType', o.owner_type,
    'isVerified', o.is_verified
  )
  into v_owner
  from public.owners o
  where o.user_phone = v_clean;

  select
    count(*),
    count(*) filter (where l.status = 'approved' and (l.plan_expires_at is null or l.plan_expires_at > now())),
    count(*) filter (where l.status = 'pending'),
    coalesce(sum(l.views_count), 0),
    coalesce(sum(l.contact_clicks), 0)
  into v_total_props, v_active_props, v_pending_props, v_total_views, v_total_enquiries
  from public.listings l
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean);

  select count(distinct pv.visitor_id)
  into v_unique_visitors
  from public.property_views pv
  join public.listings l on l.id = pv.listing_id
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean);

  select
    count(*) filter (where ce.channel = 'whatsapp'),
    count(*) filter (where ce.channel = 'call')
  into v_whatsapp_clicks, v_call_clicks
  from public.contact_events ce
  join public.listings l on l.id = ce.listing_id
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean);

  select
    count(*),
    count(*) filter (where b.booking_status = 'Request Submitted'),
    count(*) filter (where b.booking_status in ('Pending Owner Approval', 'Visit Scheduled')),
    count(*) filter (where b.booking_status = 'Accepted'),
    count(*) filter (where b.booking_status = 'Booking Confirmed'),
    count(*) filter (where b.booking_status = 'Rejected'),
    count(*) filter (where b.booking_status = 'Cancelled')
  into
    v_total_bookings,
    v_new_requests,
    v_pending_bookings,
    v_accepted_bookings,
    v_confirmed_bookings,
    v_rejected_bookings,
    v_cancelled_bookings
  from public.bookings b
  join public.listings l on l.id = b.listing_id
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean);

  select count(*)
  into v_unread_notif
  from public.notifications n
  where n.recipient_phone = v_clean and n.role_scope = 'owner' and n.is_read = false;

  v_stats := jsonb_build_object(
    'totalProperties', v_total_props,
    'activeProperties', v_active_props,
    'pendingApproval', v_pending_props,
    'totalViews', v_total_views,
    'uniqueVisitors', v_unique_visitors,
    'totalEnquiries', v_total_enquiries,
    'whatsappClicks', v_whatsapp_clicks,
    'callClicks', v_call_clicks,
    'totalBookings', v_total_bookings,
    'newRequests', v_new_requests,
    'pendingBookings', v_pending_bookings,
    'acceptedBookings', v_accepted_bookings,
    'confirmedBookings', v_confirmed_bookings,
    'rejectedBookings', v_rejected_bookings,
    'cancelledBookings', v_cancelled_bookings,
    'unreadNotifications', v_unread_notif,
    'conversionRate', case when v_total_views > 0 then round((v_confirmed_bookings::numeric / v_total_views::numeric) * 100, 1) else 0 end
  );

  select coalesce(jsonb_agg((
    jsonb_build_object(
      'id', l.id,
      'propertyCode', coalesce(l.property_code, upper(l.id)),
      'ownerId', l.owner_id,
      'propertyCategory', l.property_category,
      'title', l.title,
      'description', l.description,
      'country', l.country,
      'state', l.state,
      'district', l.district,
      'city', l.city,
      'locality', l.locality,
      'area', l.area,
      'fullAddress', coalesce(lc.full_address, ''),
      'nearbyLandmark', l.nearby_landmark,
      'nearbyCollege', l.nearby_college,
      'lat', l.lat,
      'lng', l.lng,
      'gender', l.gender,
      'roomType', l.room_type,
      'rent', l.rent,
      'priceUnit', l.price_unit,
      'deposit', l.deposit,
      'totalUnits', l.total_units,
      'vacantBeds', l.vacant_beds,
      'availableFrom', l.available_from,
      'availabilityStatus', l.availability_status,
      'minStay', l.min_stay
    ) || jsonb_build_object(
      'electricity', l.electricity,
      'gateRule', l.gate_rule,
      'amenities', l.amenities,
      'categoryDetails', l.category_details,
      'photos', to_jsonb(l.photos),
      'photoMeta', l.photo_meta,
      'isOffMaps', l.is_off_maps,
      'isFeatured', l.is_featured,
      'isVerified', l.is_verified,
      'verifiedVacantToday', l.verified_vacant_today,
      'lastVerifiedText', l.last_verified_text,
      'ownerName', l.owner_name,
      'ownerPhone', l.owner_phone,
      'whatsappNumber', coalesce(nullif(l.whatsapp_number, ''), lc.whatsapp_number, l.owner_phone),
      'ownerEmail', coalesce(lc.owner_email, ''),
      'ownerType', coalesce(nullif(l.owner_type, ''), 'Individual'),
      'createdByPhone', l.created_by_phone,
      'contactClicks', l.contact_clicks,
      'viewsCount', l.views_count,
      'uniqueVisitors', (select count(distinct pv.visitor_id) from public.property_views pv where pv.listing_id = l.id),
      'whatsappClicks', (select count(*) from public.contact_events ce where ce.listing_id = l.id and ce.channel = 'whatsapp'),
      'callClicks', (select count(*) from public.contact_events ce where ce.listing_id = l.id and ce.channel = 'call'),
      'bookingRequestsCount', (select count(*) from public.bookings b where b.listing_id = l.id),
      'acceptedBookingsCount', (select count(*) from public.bookings b where b.listing_id = l.id and b.booking_status = 'Accepted'),
      'confirmedBookingsCount', (select count(*) from public.bookings b where b.listing_id = l.id and b.booking_status = 'Booking Confirmed'),
      'status', l.status,
      'rejectionReason', l.rejection_reason,
      'listingPlan', l.listing_plan,
      'planExpiresAt', l.plan_expires_at,
      'isExpired', (l.plan_expires_at is not null and l.plan_expires_at <= now()),
      'hasPendingRenewal', exists (
        select 1 from public.listing_payments lp
        where lp.listing_id = l.id
          and lp.plan_type = 'renewal_69'
          and lp.payment_status = 'pending_verification'
      ),
      'paymentStatus', l.payment_status,
      'couponUsed', l.coupon_used,
      'createdAt', l.created_at,
      'updatedAt', l.updated_at
    )
  ) order by l.updated_at desc, l.created_at desc), '[]'::jsonb)
  into v_listings
  from public.listings l
  left join public.listing_contacts lc on lc.listing_id = l.id
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id,
    'bookingCode', b.booking_code,
    'listingId', b.listing_id,
    'propertyCode', coalesce(nullif(b.property_code, ''), l.property_code, upper(b.listing_id)),
    'propertyTitle', l.title,
    'propertyArea', l.area,
    'propertyImage', coalesce(l.photos[1], ''),
    'rent', l.rent,
    'priceUnit', l.price_unit,
    'userPhone', b.user_phone,
    'guestName', b.guest_name,
    'guestMobile', b.guest_mobile,
    'guestEmail', b.guest_email,
    'checkInDate', b.check_in_date,
    'durationOfStay', b.duration_of_stay,
    'roomsRequired', b.units_requested,
    'guestsCount', b.guests_count,
    'additionalRequirements', b.additional_requirements,
    'quotedAmountInr', b.quoted_amount_inr,
    'bookingStatus', b.booking_status,
    'ownerNote', b.owner_note,
    'visitScheduledAt', b.visit_scheduled_at,
    'rejectionReason', b.rejection_reason,
    'cancellationReason', b.cancellation_reason,
    'cancelledBy', b.cancelled_by,
    'createdAt', b.created_at,
    'acceptedAt', b.accepted_at,
    'confirmedAt', b.confirmed_at,
    'updatedAt', b.updated_at,
    'verification', case
      when bvr.id is not null then jsonb_build_object(
        'exists', true,
        'isVerified', bvr.is_verified,
        'verifiedAt', bvr.verified_at,
        'verifiedByPhone', bvr.verified_by_phone,
        'expiresAt', bvr.expires_at,
        'isExpired', (not bvr.is_verified and bvr.expires_at <= now()),
        'attempts', bvr.attempts,
        'maxAttempts', bvr.max_attempts,
        'isLocked', (not bvr.is_verified and bvr.attempts >= bvr.max_attempts)
      )
      else jsonb_build_object('exists', false)
    end,
    'timeline', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', bal.id,
        'actorRole', bal.actor_role,
        'action', bal.action,
        'fromStatus', bal.from_status,
        'toStatus', bal.to_status,
        'note', bal.note,
        'createdAt', bal.created_at
      ) order by bal.created_at asc, bal.id asc)
      from public.booking_activity_logs bal
      where bal.booking_id = b.id
    ), '[]'::jsonb)
  ) order by b.created_at desc), '[]'::jsonb)
  into v_bookings
  from public.bookings b
  join public.listings l on l.id = b.listing_id
  left join public.booking_verification_records bvr on bvr.booking_id = b.id
  where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean);

  select coalesce(jsonb_agg(enq_row), '[]'::jsonb)
  into v_enquiries
  from (
    select jsonb_build_object(
      'id', ce.id,
      'listingId', ce.listing_id,
      'propertyCode', coalesce(l.property_code, upper(l.id)),
      'propertyTitle', l.title,
      'area', l.area,
      'channel', ce.channel,
      'createdAt', ce.created_at
    ) as enq_row
    from public.contact_events ce
    join public.listings l on l.id = ce.listing_id
    where public.is_listing_owner(l.created_by_phone, l.owner_phone, v_clean)
    order by ce.created_at desc
    limit 100
  ) sub;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'roleScope', n.role_scope,
    'type', n.type,
    'title', n.title,
    'message', n.message,
    'bookingId', n.booking_id,
    'listingId', n.listing_id,
    'isRead', n.is_read,
    'createdAt', n.created_at
  ) order by n.created_at desc), '[]'::jsonb)
  into v_notifications
  from (
    select * from public.notifications
    where recipient_phone = v_clean and role_scope = 'owner'
    order by created_at desc
    limit 40
  ) n;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', lp.id,
    'listingId', lp.listing_id,
    'propertyCode', coalesce(nullif(lp.property_code, ''), upper(coalesce(lp.listing_id, ''))),
    'listingTitle', coalesce(nullif(lp.listing_title, ''), lp.listing_id, 'Deleted Listing'),
    'planType', lp.plan_type,
    'amountInr', lp.amount_inr,
    'couponCode', lp.coupon_code,
    'paymentMethod', lp.payment_method,
    'paymentRef', lp.payment_ref,
    'razorpayOrderId', lp.razorpay_order_id,
    'paymentStatus', lp.payment_status,
    'failureReason', lp.failure_reason,
    'validUntil', lp.valid_until,
    'createdAt', lp.created_at
  ) order by lp.created_at desc), '[]'::jsonb)
  into v_payments
  from (
    select * from public.listing_payments
    where owner_phone = v_clean
    order by created_at desc
    limit 50
  ) lp;

  return jsonb_build_object(
    'ok', true,
    'owner', v_owner,
    'stats', v_stats,
    'listings', v_listings,
    'bookings', v_bookings,
    'enquiries', v_enquiries,
    'notifications', v_notifications,
    'payments', v_payments
  );
end;
$$;
create or replace function public.admin_get_dashboard(p_phone text, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cfg public.platform_settings%rowtype;
  v_total_users integer := 0;
  v_verified_users integer := 0;
  v_pg_owners integer := 0;
  v_students integer := 0;
  v_total_listings integer := 0;
  v_approved_listings integer := 0;
  v_pending_listings integer := 0;
  v_hidden_listings integer := 0;
  v_rejected_listings integer := 0;
  v_draft_listings integer := 0;
  v_featured_listings integer := 0;
  v_full_listings integer := 0;
  v_total_clicks integer := 0;
  v_total_views integer := 0;
  v_whatsapp_clicks integer := 0;
  v_call_clicks integer := 0;
  v_pois_count integer := 0;
  v_revenue_inr integer := 0;
  v_pending_payments integer := 0;
  v_paid_payments integer := 0;
  v_failed_payments integer := 0;
  v_active_subs integer := 0;
  v_expired_subs integer := 0;
  v_coupon_uses integer := 0;
  v_coupon_max integer := 25;
  v_total_bookings integer := 0;
  v_confirmed_bookings integer := 0;
  v_pending_bookings integer := 0;
  v_accepted_bookings integer := 0;
  v_open_issues integer := 0;
  v_listing_reports_count integer := 0;
  v_listings jsonb := '[]'::jsonb;
  v_users jsonb := '[]'::jsonb;
  v_pois jsonb := '[]'::jsonb;
  v_leads jsonb := '[]'::jsonb;
  v_payments jsonb := '[]'::jsonb;
  v_coupons jsonb := '[]'::jsonb;
  v_redemptions jsonb := '[]'::jsonb;
  v_bookings jsonb := '[]'::jsonb;
  v_verifications jsonb := '[]'::jsonb;
  v_booking_issues jsonb := '[]'::jsonb;
  v_listing_reports jsonb := '[]'::jsonb;
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized. Founder mobile verification required.');
  end if;

  perform public.expire_overdue_listings();

  select * into v_cfg from public.platform_settings where id = 'default';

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
    count(*) filter (where status in ('hidden', 'inactive')),
    count(*) filter (where status = 'rejected'),
    count(*) filter (where status = 'draft'),
    count(*) filter (where is_featured = true),
    count(*) filter (where vacant_beds <= 0),
    coalesce(sum(contact_clicks), 0),
    coalesce(sum(views_count), 0),
    count(*) filter (where status = 'approved' and (plan_expires_at is null or plan_expires_at > now())),
    count(*) filter (where plan_expires_at is not null and plan_expires_at <= now())
  into
    v_total_listings,
    v_approved_listings,
    v_pending_listings,
    v_hidden_listings,
    v_rejected_listings,
    v_draft_listings,
    v_featured_listings,
    v_full_listings,
    v_total_clicks,
    v_total_views,
    v_active_subs,
    v_expired_subs
  from public.listings;

  select
    count(*) filter (where channel = 'whatsapp'),
    count(*) filter (where channel = 'call')
  into v_whatsapp_clicks, v_call_clicks
  from public.contact_events;

  select count(*) into v_pois_count from public.hp_community_pois;

  select
    coalesce(sum(amount_inr) filter (where payment_status = 'paid'), 0),
    count(*) filter (where payment_status = 'pending_verification'),
    count(*) filter (where payment_status = 'paid'),
    count(*) filter (where payment_status in ('failed', 'rejected'))
  into v_revenue_inr, v_pending_payments, v_paid_payments, v_failed_payments
  from public.listing_payments;

  select coalesce(sum(used_count), 0), coalesce(max(max_uses), 25)
  into v_coupon_uses, v_coupon_max
  from public.coupons;

  select
    count(*),
    count(*) filter (where booking_status = 'Booking Confirmed'),
    count(*) filter (where booking_status in ('Request Submitted', 'Pending Owner Approval', 'Visit Scheduled')),
    count(*) filter (where booking_status = 'Accepted')
  into v_total_bookings, v_confirmed_bookings, v_pending_bookings, v_accepted_bookings
  from public.bookings;

  select count(*) filter (where issue_status in ('open', 'investigating'))
  into v_open_issues
  from public.booking_issues;

  select count(*) into v_listing_reports_count from public.listing_reports;

  select coalesce(jsonb_agg((
    jsonb_build_object(
      'id', l.id,
      'propertyCode', coalesce(l.property_code, upper(l.id)),
      'ownerId', l.owner_id,
      'propertyCategory', l.property_category,
      'title', l.title,
      'description', l.description,
      'country', l.country,
      'state', l.state,
      'district', l.district,
      'city', l.city,
      'locality', l.locality,
      'area', l.area,
      'fullAddress', coalesce(lc.full_address, ''),
      'nearbyLandmark', l.nearby_landmark,
      'nearbyCollege', l.nearby_college,
      'lat', l.lat,
      'lng', l.lng,
      'gender', l.gender,
      'roomType', l.room_type,
      'rent', l.rent,
      'priceUnit', l.price_unit,
      'deposit', l.deposit,
      'totalUnits', l.total_units,
      'vacantBeds', l.vacant_beds,
      'availableFrom', l.available_from,
      'availabilityStatus', l.availability_status,
      'minStay', l.min_stay
    ) || jsonb_build_object(
      'electricity', l.electricity,
      'gateRule', l.gate_rule,
      'amenities', l.amenities,
      'categoryDetails', l.category_details,
      'ownerName', l.owner_name,
      'ownerPhone', l.owner_phone,
      'whatsappNumber', coalesce(nullif(l.whatsapp_number, ''), lc.whatsapp_number, l.owner_phone),
      'ownerEmail', coalesce(lc.owner_email, ''),
      'ownerType', coalesce(nullif(l.owner_type, ''), 'Individual'),
      'createdByPhone', l.created_by_phone,
      'status', l.status,
      'rejectionReason', l.rejection_reason,
      'isFeatured', l.is_featured,
      'isVerified', l.is_verified,
      'isOffMaps', l.is_off_maps,
      'listingPlan', l.listing_plan,
      'paymentStatus', l.payment_status,
      'couponUsed', l.coupon_used,
      'planExpiresAt', l.plan_expires_at,
      'isExpired', (l.plan_expires_at is not null and l.plan_expires_at <= now()),
      'contactClicks', l.contact_clicks,
      'viewsCount', l.views_count,
      'bookingsCount', (select count(*) from public.bookings b where b.listing_id = l.id),
      'confirmedBookingsCount', (select count(*) from public.bookings b where b.listing_id = l.id and b.booking_status = 'Booking Confirmed'),
      'photos', to_jsonb(l.photos),
      'photoMeta', l.photo_meta,
      'createdAt', l.created_at,
      'updatedAt', l.updated_at
    )
  ) order by l.created_at desc), '[]'::jsonb)
  into v_listings
  from public.listings l
  left join public.listing_contacts lc on lc.listing_id = l.id;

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
    ),
    'totalPaidInr', (
      select coalesce(sum(lp.amount_inr), 0) from public.listing_payments lp
      where lp.owner_phone = u.phone and lp.payment_status = 'paid'
    ),
    'paymentsCount', (
      select count(*) from public.listing_payments lp
      where lp.owner_phone = u.phone
    )
  ) order by u.last_login_at desc), '[]'::jsonb)
  into v_users
  from public.users u;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'cat', p.cat,
    'place', p.place,
    'country', p.country,
    'state', p.state,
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

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', lp.id,
    'listingId', lp.listing_id,
    'propertyCode', coalesce(nullif(lp.property_code, ''), l.property_code, upper(coalesce(lp.listing_id, ''))),
    'listingTitle', coalesce(l.title, nullif(lp.listing_title, ''), lp.listing_id, 'Deleted Listing'),
    'area', coalesce(l.area, ''),
    'ownerPhone', lp.owner_phone,
    'planType', lp.plan_type,
    'amountInr', lp.amount_inr,
    'couponCode', lp.coupon_code,
    'paymentMethod', lp.payment_method,
    'paymentRef', lp.payment_ref,
    'razorpayOrderId', lp.razorpay_order_id,
    'paymentStatus', lp.payment_status,
    'failureReason', lp.failure_reason,
    'verifiedAt', lp.verified_at,
    'verifiedBy', lp.verified_by,
    'validUntil', lp.valid_until,
    'createdAt', lp.created_at
  ) order by lp.created_at desc), '[]'::jsonb)
  into v_payments
  from public.listing_payments lp
  left join public.listings l on l.id = lp.listing_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', c.code,
    'description', c.description,
    'freeMonths', c.free_months,
    'maxUses', c.max_uses,
    'usedCount', c.used_count,
    'isActive', c.is_active,
    'createdAt', c.created_at
  ) order by c.created_at asc), '[]'::jsonb)
  into v_coupons
  from public.coupons c;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', cr.id,
    'couponCode', cr.coupon_code,
    'ownerPhone', cr.owner_phone,
    'listingId', cr.listing_id,
    'listingTitle', coalesce(l.title, cr.listing_id),
    'propertyCode', coalesce(l.property_code, upper(cr.listing_id)),
    'redeemedAt', cr.redeemed_at
  ) order by cr.redeemed_at desc), '[]'::jsonb)
  into v_redemptions
  from public.coupon_redemptions cr
  left join public.listings l on l.id = cr.listing_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id,
    'bookingCode', b.booking_code,
    'listingId', b.listing_id,
    'propertyCode', coalesce(nullif(b.property_code, ''), l.property_code, upper(b.listing_id)),
    'propertyTitle', coalesce(l.title, 'Deleted Property'),
    'propertyArea', coalesce(l.area, ''),
    'ownerId', b.owner_id,
    'ownerName', coalesce(l.owner_name, ''),
    'ownerPhone', coalesce(l.owner_phone, b.owner_phone),
    'userPhone', b.user_phone,
    'guestName', b.guest_name,
    'guestMobile', b.guest_mobile,
    'guestEmail', b.guest_email,
    'checkInDate', b.check_in_date,
    'durationOfStay', b.duration_of_stay,
    'roomsRequired', b.units_requested,
    'guestsCount', b.guests_count,
    'additionalRequirements', b.additional_requirements,
    'quotedAmountInr', b.quoted_amount_inr,
    'bookingStatus', b.booking_status,
    'ownerNote', b.owner_note,
    'visitScheduledAt', b.visit_scheduled_at,
    'rejectionReason', b.rejection_reason,
    'cancellationReason', b.cancellation_reason,
    'cancelledBy', b.cancelled_by,
    'createdAt', b.created_at,
    'acceptedAt', b.accepted_at,
    'confirmedAt', b.confirmed_at,
    'verification', case
      when bvr.id is not null then jsonb_build_object(
        'isVerified', bvr.is_verified,
        'verifiedAt', bvr.verified_at,
        'verifiedByPhone', bvr.verified_by_phone,
        'attempts', bvr.attempts,
        'maxAttempts', bvr.max_attempts,
        'expiresAt', bvr.expires_at,
        'isExpired', (not bvr.is_verified and bvr.expires_at <= now())
      )
      else null
    end,
    'timeline', coalesce((
      select jsonb_agg(jsonb_build_object(
        'actorRole', bal.actor_role,
        'actorPhone', bal.actor_phone,
        'action', bal.action,
        'fromStatus', bal.from_status,
        'toStatus', bal.to_status,
        'note', bal.note,
        'createdAt', bal.created_at
      ) order by bal.created_at asc, bal.id asc)
      from public.booking_activity_logs bal
      where bal.booking_id = b.id
    ), '[]'::jsonb)
  ) order by b.created_at desc), '[]'::jsonb)
  into v_bookings
  from public.bookings b
  left join public.listings l on l.id = b.listing_id
  left join public.booking_verification_records bvr on bvr.booking_id = b.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', bvr.id,
    'bookingId', bvr.booking_id,
    'bookingCode', bvr.booking_code,
    'propertyTitle', coalesce(l.title, b.listing_id),
    'propertyCode', coalesce(nullif(b.property_code, ''), l.property_code, upper(b.listing_id)),
    'guestName', b.guest_name,
    'guestPhone', b.user_phone,
    'ownerName', coalesce(l.owner_name, ''),
    'ownerPhone', coalesce(l.owner_phone, b.owner_phone),
    'isVerified', bvr.is_verified,
    'verifiedAt', bvr.verified_at,
    'verifiedByPhone', bvr.verified_by_phone,
    'attempts', bvr.attempts,
    'maxAttempts', bvr.max_attempts,
    'expiresAt', bvr.expires_at,
    'isExpired', (not bvr.is_verified and bvr.expires_at <= now()),
    'createdAt', bvr.created_at
  ) order by coalesce(bvr.verified_at, bvr.created_at) desc), '[]'::jsonb)
  into v_verifications
  from public.booking_verification_records bvr
  join public.bookings b on b.id = bvr.booking_id
  left join public.listings l on l.id = b.listing_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', bi.id,
    'bookingId', bi.booking_id,
    'bookingCode', bi.booking_code,
    'listingId', bi.listing_id,
    'propertyTitle', coalesce(l.title, bi.listing_id),
    'ownerPhone', coalesce(l.owner_phone, b.owner_phone, ''),
    'reporterPhone', bi.reporter_phone,
    'guestName', coalesce(b.guest_name, ''),
    'reason', bi.reason,
    'details', bi.details,
    'issueStatus', bi.issue_status,
    'adminNote', bi.admin_note,
    'resolvedAt', bi.resolved_at,
    'createdAt', bi.created_at
  ) order by bi.created_at desc), '[]'::jsonb)
  into v_booking_issues
  from public.booking_issues bi
  left join public.bookings b on b.id = bi.booking_id
  left join public.listings l on l.id = bi.listing_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', lr.id,
    'listingId', lr.listing_id,
    'propertyTitle', coalesce(l.title, lr.listing_id),
    'propertyCode', coalesce(l.property_code, upper(lr.listing_id)),
    'reason', lr.reason,
    'details', lr.details,
    'reporterPhone', lr.reporter_phone,
    'createdAt', lr.created_at
  ) order by lr.created_at desc), '[]'::jsonb)
  into v_listing_reports
  from public.listing_reports lr
  left join public.listings l on l.id = lr.listing_id;

  return jsonb_build_object(
    'ok', true,
    'settings', jsonb_build_object(
      'autoApproveListings', coalesce(v_cfg.auto_approve_listings, true),
      'listingFeeEnabled', coalesce(v_cfg.listing_fee_enabled, true),
      'oneTimePriceInr', coalesce(v_cfg.one_time_price_inr, 99),
      'monthlyPriceInr', coalesce(v_cfg.monthly_price_inr, 69),
      'upiId', coalesce(v_cfg.upi_id, ''),
      'upiPayeeName', coalesce(nullif(v_cfg.upi_payee_name, ''), 'HimNivas'),
      'razorpayKeyId', coalesce(v_cfg.razorpay_key_id, ''),
      'bookingCodeExpiryHours', coalesce(v_cfg.booking_code_expiry_hours, 72),
      'updatedAt', v_cfg.updated_at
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
      'rejectedListings', v_rejected_listings,
      'draftListings', v_draft_listings,
      'featuredListings', v_featured_listings,
      'fullListings', v_full_listings,
      'totalContactClicks', v_total_clicks,
      'totalPropertyViews', v_total_views,
      'whatsappClicks', v_whatsapp_clicks,
      'callClicks', v_call_clicks,
      'communityPoisCount', v_pois_count,
      'totalRevenueInr', v_revenue_inr,
      'pendingPaymentsCount', v_pending_payments,
      'paidPaymentsCount', v_paid_payments,
      'failedPaymentsCount', v_failed_payments,
      'activeSubscriptionsCount', v_active_subs,
      'expiredSubscriptionsCount', v_expired_subs,
      'couponUsesCount', v_coupon_uses,
      'couponMaxUses', v_coupon_max,
      'totalBookings', v_total_bookings,
      'confirmedBookings', v_confirmed_bookings,
      'pendingBookings', v_pending_bookings,
      'acceptedBookings', v_accepted_bookings,
      'openBookingIssues', v_open_issues,
      'listingReportsCount', v_listing_reports_count
    ),
    'listings', v_listings,
    'users', v_users,
    'communityPois', v_pois,
    'recentLeads', v_leads,
    'payments', v_payments,
    'coupons', v_coupons,
    'couponRedemptions', v_redemptions,
    'bookings', v_bookings,
    'bookingVerifications', v_verifications,
    'bookingIssues', v_booking_issues,
    'listingReports', v_listing_reports
  );
end;
$$;
