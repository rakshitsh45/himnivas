-- Keep booking, owner and admin notifications apart.
--   My Bookings     counts and lists only booking updates (role_scope 'user')
--   Owner Dashboard already reads role_scope 'owner'
--   Admin Panel     gets its own list (role_scope 'admin')
-- Safe to run more than once.

begin;

-- 1. My Bookings: was counting owner and admin notifications too
CREATE OR REPLACE FUNCTION public.user_get_my_bookings(p_phone text, p_session_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_bookings jsonb := '[]'::jsonb;
  v_notifications jsonb := '[]'::jsonb;
  v_unread integer := 0;
  v_owner_unread integer := 0;
  v_admin_unread integer := 0;
begin
  if not public.verify_user_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Verified mobile login required.');
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', b.id,
      'bookingCode', b.booking_code,
      'listingId', b.listing_id,
      'propertyCode', coalesce(nullif(b.property_code, ''), l.property_code, upper(b.listing_id)),
      'propertyTitle', coalesce(l.title, 'Property'),
      'propertyArea', coalesce(l.area, ''),
      'propertyLocation', coalesce(nullif(concat_ws(', ', nullif(l.locality, ''), nullif(l.city, ''), nullif(l.district, '')), ''), l.area, ''),
      'propertyCategory', coalesce(l.property_category, 'pg'),
      'propertyImage', coalesce(l.photos[1], ''),
      'rent', coalesce(l.rent, 0),
      'priceUnit', coalesce(l.price_unit, 'month'),
      'deposit', coalesce(l.deposit, 0),
      'ownerName', coalesce(l.owner_name, 'Property Owner'),
      'ownerPhone', coalesce(l.owner_phone, b.owner_phone),
      'whatsappNumber', coalesce(nullif(l.whatsapp_number, ''), l.owner_phone, b.owner_phone),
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
      'confirmationCode', case
        when b.booking_status = 'Accepted'
          and bvr.id is not null
          and bvr.is_verified = false
          and bvr.expires_at > now()
          and bvr.attempts < bvr.max_attempts
          and bvr.user_visible_code <> ''
        then bvr.user_visible_code
        else null
      end,
      'verification', case
        when bvr.id is not null then jsonb_build_object(
          'exists', true,
          'isVerified', bvr.is_verified,
          'verifiedAt', bvr.verified_at,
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
      ), '[]'::jsonb),
      'issues', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', bi.id,
          'reason', bi.reason,
          'details', bi.details,
          'issueStatus', bi.issue_status,
          'adminNote', bi.admin_note,
          'createdAt', bi.created_at
        ) order by bi.created_at desc)
        from public.booking_issues bi
        where bi.booking_id = b.id and bi.reporter_phone = v_clean
      ), '[]'::jsonb)
    ) order by b.created_at desc
  ), '[]'::jsonb)
  into v_bookings
  from public.bookings b
  left join public.listings l on l.id = b.listing_id
  left join public.booking_verification_records bvr on bvr.booking_id = b.id
  where b.user_phone = v_clean;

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
    where recipient_phone = v_clean and role_scope = 'user'
    order by created_at desc
    limit 40
  ) n;

  select
    count(*) filter (where role_scope = 'user'),
    count(*) filter (where role_scope = 'owner'),
    count(*) filter (where role_scope = 'admin')
  into v_unread, v_owner_unread, v_admin_unread
  from public.notifications
  where recipient_phone = v_clean and is_read = false;

  return jsonb_build_object(
    'ok', true,
    'bookings', v_bookings,
    'notifications', v_notifications,
    'unreadCount', v_unread,
    'ownerUnreadCount', v_owner_unread,
    'adminUnreadCount', v_admin_unread
  );
end;
$function$;

-- 2. Admin panel list. mark_notifications_read(..., 'admin') marks them as read.
create or replace function public.admin_get_notifications(p_phone text, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_list jsonb;
  v_unread integer;
begin
  if not public.verify_admin_session(v_clean, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'type', n.type,
    'title', n.title,
    'message', n.message,
    'listingId', n.listing_id,
    'isRead', n.is_read,
    'createdAt', n.created_at
  ) order by n.created_at desc), '[]'::jsonb)
  into v_list
  from (
    select * from public.notifications
    where recipient_phone = v_clean and role_scope = 'admin'
    order by created_at desc
    limit 100
  ) n;

  select count(*) into v_unread
  from public.notifications
  where recipient_phone = v_clean and role_scope = 'admin' and is_read = false;

  return jsonb_build_object('ok', true, 'notifications', v_list, 'unreadCount', v_unread);
end;
$$;

grant execute on function public.admin_get_notifications(text, text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
