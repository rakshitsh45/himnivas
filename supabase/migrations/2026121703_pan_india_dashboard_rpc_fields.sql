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
