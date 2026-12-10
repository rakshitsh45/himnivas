-- ============================================================================
-- HimNivas Production Backend Schema (Supabase PostgreSQL + Storage + RPC)
-- Applied to Supabase project: titllsdfzctwseikfcnl (ap-south-1)
-- ============================================================================

create table if not exists public.users (
  phone text primary key,
  full_name text not null,
  phone_verified boolean not null default false,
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
  created_at timestamptz not null default now()
);

create index if not exists idx_listings_created_at on public.listings (created_at desc);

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
  using (true);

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
  p_created_by_phone text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.listings (
    id, title, area, nearest_landmark_id, lat, lng, gender, room_type,
    rent, deposit, vacant_beds, electricity, gate_rule, amenities,
    owner_name, owner_phone, created_by_phone,
    photos, is_off_maps, is_featured, verified_vacant_today, last_verified_text, note
  ) values (
    p_id, p_title, p_area, coalesce(p_nearest_landmark_id, 'custom'), p_lat, p_lng, p_gender, p_room_type,
    p_rent, p_deposit, p_vacant_beds, p_electricity, p_gate_rule, coalesce(p_amenities, '{}'::jsonb),
    p_owner_name, p_owner_phone, coalesce(nullif(p_created_by_phone, ''), p_owner_phone),
    coalesce(p_photos, '{}'::text[]), coalesce(p_is_off_maps, true), coalesce(p_is_featured, false),
    coalesce(p_verified_vacant_today, true), coalesce(p_last_verified_text, 'Verified Live'), coalesce(p_note, '')
  );

  insert into public.listing_contacts (listing_id, owner_name, owner_phone)
  values (p_id, p_owner_name, p_owner_phone)
  on conflict (listing_id) do update
    set owner_name = excluded.owner_name,
        owner_phone = excluded.owner_phone;

  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;

grant execute on function public.create_listing_with_contact(
  text, text, text, text, double precision, double precision, text, text,
  integer, integer, integer, text, text, jsonb, text, text, text[],
  boolean, boolean, boolean, text, text, text
) to anon, authenticated;

create or replace function public.delete_listing_by_owner(p_id text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_deleted integer := 0;
begin
  delete from public.listings
  where id = p_id
    and (created_by_phone = p_phone or owner_phone = p_phone);

  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    return jsonb_build_object('deleted', false, 'error', 'Only the owner who listed this property can remove it.');
  end if;

  return jsonb_build_object('deleted', true, 'id', p_id);
end;
$$;

grant execute on function public.delete_listing_by_owner(text, text) to anon, authenticated;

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
