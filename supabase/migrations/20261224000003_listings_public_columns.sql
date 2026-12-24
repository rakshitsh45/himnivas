-- Limit which listing columns the public API can read.
-- Hides created_by_phone (the owner's login number), coupon_used, payment_status
-- and other internal fields. Row rules (RLS) are unchanged, and SECURITY DEFINER
-- RPCs (owner dashboard, admin panel) and the service role are not affected.
--
-- ORDER MATTERS: deploy the app.js that no longer requests created_by_phone FIRST.
-- The older app.js asks for that column and would show no listings after this runs.

begin;

revoke select on public.listings from public, anon, authenticated;

grant select (
  id, property_code, owner_id, property_category, title, description,
  country, state, district, city, locality, area, nearby_landmark, nearby_college,
  lat, lng, gender, room_type, rent, price_unit, deposit,
  total_units, vacant_beds, available_from, availability_status, min_stay,
  electricity, gate_rule, amenities, category_details, photos, photo_meta,
  is_off_maps, is_featured, is_verified, verified_vacant_today,
  last_verified_text, note, owner_name, owner_phone, whatsapp_number,
  owner_type, contact_clicks, status, created_at,
  -- read by the public row rule on property_units
  plan_expires_at
) on public.listings to anon, authenticated;

commit;

notify pgrst, 'reload schema';

-- Rollback:
--   grant select on public.listings to anon, authenticated;
