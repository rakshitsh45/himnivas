-- APPLIED to the live database on 24 December 2026. Safe to run again.
--
-- Problem: HIM25 is a 50% discount for the first 25 paid purchases. The older function
-- create_listing_with_contact also accepts any active coupon and records it as used
-- without a payment, so one signed-in owner per call could use up the 25 paid offers.
--
-- Fix: a percentage coupon (free_months = 0) may only be recorded together with a
-- payment order. The rejected call is rolled back, so used_count does not change either.
--
-- Impact: adds one trigger. No rows are changed or deleted. Cashfree and manual UPI
-- purchases always carry payment_order_id and are unaffected, as are free-months coupons.
--
-- Undo:
--   drop trigger if exists require_payment_for_discount_coupon on public.coupon_redemptions;
--   drop function if exists public.require_payment_for_discount_coupon();

create or replace function public.require_payment_for_discount_coupon()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.payment_order_id is null and exists (
    select 1 from public.coupons
    where code = new.coupon_code and coalesce(free_months, 0) = 0
  ) then
    raise exception 'Coupon % can only be used when paying for a plan.', new.coupon_code;
  end if;
  return new;
end;
$$;

revoke all on function public.require_payment_for_discount_coupon() from public, anon, authenticated;

drop trigger if exists require_payment_for_discount_coupon on public.coupon_redemptions;
create trigger require_payment_for_discount_coupon
  before insert on public.coupon_redemptions
  for each row execute function public.require_payment_for_discount_coupon();
