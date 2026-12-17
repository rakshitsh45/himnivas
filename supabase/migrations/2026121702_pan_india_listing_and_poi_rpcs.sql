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
