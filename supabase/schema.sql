-- ============================================================================
-- RoomSaathi Production Backend Schema (Supabase PostgreSQL + Storage + RPC)
-- Run this entire script once in Supabase -> SQL Editor -> New Query -> Run.
-- ============================================================================

-- 1. Listings Table (stores owner-submitted PGs, 1RKs, 1BHKs & photos)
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
  owner_name text not null,
  owner_phone text not null,
  photos text[] not null default '{}',
  is_off_maps boolean not null default true,
  is_featured boolean not null default false,
  verified_vacant_today boolean not null default true,
  last_verified_text text not null default 'Verified Live',
  note text default '',
  created_at timestamptz not null default now()
);

-- 2. Student Passes Table (tracks 1 free unlock & 7-day ₹49 pass per mobile number)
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

-- 3. Enable Row Level Security
alter table public.listings enable row level security;
alter table public.student_passes enable row level security;

-- Public read access for listings via safe view (protects owner_phone when locked)
create or replace view public.public_listings as
select
  id,
  title,
  area,
  nearest_landmark_id,
  lat,
  lng,
  gender,
  room_type,
  rent,
  deposit,
  vacant_beds,
  electricity,
  gate_rule,
  amenities,
  photos,
  is_off_maps,
  is_featured,
  verified_vacant_today,
  last_verified_text,
  note,
  created_at
from public.listings;

-- Allow anyone to view public_listings & insert new owner listings
grant select on public.public_listings to anon, authenticated;

drop policy if exists "Allow public insert listings" on public.listings;
create policy "Allow public insert listings"
  on public.listings for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow public delete own listing" on public.listings;
create policy "Allow public delete own listing"
  on public.listings for delete
  to anon, authenticated
  using (true);

-- 4. Server-Side Contact Unlock RPC (enforces 1 free unlock or active 7-day pass)
create or replace function public.unlock_owner_contact(p_listing_id text, p_phone text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_pass public.student_passes%rowtype;
  v_listing public.listings%rowtype;
  v_pass_valid boolean := false;
begin
  select * into v_listing from public.listings where id = p_listing_id;
  if not found then
    return jsonb_build_object('granted', false, 'error', 'Listing not found');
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
      'ownerName', v_listing.owner_name,
      'ownerPhone', v_listing.owner_phone,
      'passState', jsonb_build_object(
        'freeUnlocksUsed', v_pass.free_unlocks_used,
        'unlockedIds', v_pass.unlocked_ids,
        'passActive', v_pass_valid,
        'passExpiresAt', extract(epoch from v_pass.pass_expires_at) * 1000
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
      'ownerName', v_listing.owner_name,
      'ownerPhone', v_listing.owner_phone,
      'passState', jsonb_build_object(
        'freeUnlocksUsed', v_pass.free_unlocks_used,
        'unlockedIds', v_pass.unlocked_ids,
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
      'unlockedIds', v_pass.unlocked_ids,
      'passActive', false,
      'passExpiresAt', null
    )
  );
end;
$$;

grant execute on function public.unlock_owner_contact(text, text) to anon, authenticated;

-- 5. Read Pass State & Unlocked Contacts for a Student
create or replace function public.get_student_state(p_phone text)
returns jsonb
language plpgsql
security definer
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

  if v_pass.pass_active and v_pass.pass_expires_at > now() then
    v_pass_valid := true;
    select coalesce(jsonb_object_agg(id, jsonb_build_object('ownerName', owner_name, 'ownerPhone', owner_phone)), '{}'::jsonb)
    into v_contacts
    from public.listings;
  else
    select coalesce(jsonb_object_agg(id, jsonb_build_object('ownerName', owner_name, 'ownerPhone', owner_phone)), '{}'::jsonb)
    into v_contacts
    from public.listings
    where id = any(v_pass.unlocked_ids);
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

-- 6. Activate 7-Day Student Pass RPC
create or replace function public.activate_student_pass(p_phone text, p_payment_id text default 'upi_direct')
returns jsonb
language plpgsql
security definer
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

-- 7. Storage Bucket for Room Photos
insert into storage.buckets (id, name, public)
values ('room-photos', 'room-photos', true)
on conflict (id) do nothing;

drop policy if exists "Public read room photos" on storage.objects;
create policy "Public read room photos"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'room-photos');

drop policy if exists "Public upload room photos" on storage.objects;
create policy "Public upload room photos"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'room-photos');
