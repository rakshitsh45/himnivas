// Usage: node run.mjs [site root] [filter]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve, missing, backend, openPage, listing, OWNER, RENTER, ADMIN, OTP, PLANS } from './harness.mjs';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const filter = process.argv[3] || '';
const { server, base } = await serve(root);
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const tests = [];
const OPTS = new Map();
const test = (name, fn, opts) => { tests.push([name, fn]); OPTS.set(name, opts || {}); };
const visible = (p, s) => p.locator(s).first().waitFor({ state: 'visible' });
const text = (p, s) => p.locator(s).first().innerText();
const cards = (p) => p.locator('#listings-grid [id^="card-"]').count();
const toast = (p, re) => p.locator('#toast-container .toast', { hasText: re }).first().waitFor({ state: 'attached' });
const settle = async (p) => { await p.waitForLoadState('load'); await p.waitForTimeout(700); };
const go = async (p, u) => { await p.goto(p.base + u); await settle(p); };
const tab = (p, t) => p.locator(`.nav-tab[data-tab="${t}"]:visible`).first().click();

async function signIn(p, u) {
  await p.fill('#login-name', u.name); await p.fill('#login-phone', u.phone);
  await p.click('#btn-send-otp'); await visible(p, '#login-otp');
  await p.fill('#login-otp', OTP); await p.click('#btn-verify-otp');
  await p.locator('#login-screen').waitFor({ state: 'hidden' });
}
async function fillWizard(p, cat = 'pg', rent = '6500', photo = true) {
  await p.click(`.category-card[data-category="${cat}"]`);
  await visible(p, '#owner-pg-name');
  await p.fill('#owner-pg-name', `Audit ${cat} Home`);
  await p.fill('#owner-description', 'Clean, quiet and well lit rooms close to the main road.');
  if (cat === 'pg' && !(await p.locator('#cat-sharing-options input:checked').count())) await p.locator('#cat-sharing-options input').first().check({ force: true });
  await p.click('#btn-wizard-next');
  await visible(p, '#owner-rent'); await p.fill('#owner-rent', rent); await p.fill('#owner-deposit', '1000');
  await p.click('#btn-wizard-next');
  await visible(p, '#owner-state');
  await p.selectOption('#owner-state', 'Himachal Pradesh'); await p.selectOption('#owner-district', 'Shimla');
  await p.fill('#owner-city', 'Shimla'); await p.fill('#owner-locality', 'Sanjauli'); await p.fill('#owner-landmark', 'Main Chowk'); await p.fill('#owner-full-address', 'House 12, Test Lane');
  await p.waitForTimeout(400); await p.click('#btn-owner-geocode'); await p.locator('#owner-pin-status code').waitFor();
  await p.click('#btn-wizard-next');
  if (photo) { await p.setInputFiles('#owner-photos', path.join(root, 'favicon-192x192.png')); await visible(p, '.photo-preview-card'); }
  await p.click('#btn-wizard-next');
  await visible(p, '#owner-name'); await p.fill('#owner-name', OWNER.name); await p.fill('#owner-phone', OWNER.phone);
  await p.locator('#owner-auth-confirm').check({ force: true });
  await p.click('#btn-wizard-next'); await visible(p, '#listing-review-container');
}
const variety = () => [
  listing({ title: 'Boys PG Sanjauli', gender: 'Boys', rent: 5000 }),
  listing({ title: 'Girls PG Sanjauli', gender: 'Girls', rent: 7000 }),
  listing({ title: 'Sunrise Flat', propertyCategory: 'flat', roomType: '2BHK', gender: 'Co-ed / Any', rent: 18000, categoryDetails: { furnishingStatus: 'Fully Furnished' } }),
  listing({ title: 'Bare Flat', propertyCategory: 'flat', roomType: '2BHK', gender: 'Co-ed / Any', rent: 12000, categoryDetails: { furnishingStatus: 'Unfurnished' } }),
  listing({ title: 'Hill Homestay', propertyCategory: 'homestay', roomType: 'Homestay', gender: 'Co-ed / Any', rent: 1500, priceUnit: 'night' }),
  listing({ title: 'Pune Single Room', propertyCategory: 'individual_room', roomType: 'Single Room', state: 'Maharashtra', city: 'Pune', district: 'Pune', locality: 'Kothrud', area: 'Kothrud, Pune, Maharashtra', lat: 18.5204, lng: 73.8567, rent: 9000 })
];

test('T1 new user signs up, wrong OTP is refused, session is kept and browsing works', async (p, db) => {
  db.listings = variety(); await go(p, '/');
  assert.equal(await cards(p), 6);
  await p.click('#btn-logout'); await visible(p, '#login-phone');
  await p.fill('#login-name', 'New User'); await p.fill('#login-phone', '12345'); await p.click('#btn-send-otp'); await visible(p, '#login-error');
  await p.fill('#login-phone', '9736250841'); await p.click('#btn-send-otp'); await visible(p, '#login-otp');
  await p.fill('#login-otp', '000000'); await p.click('#btn-verify-otp'); await visible(p, '#login-error');
  assert.match(await text(p, '#login-error'), /Incorrect/);
  await p.fill('#login-otp', OTP); await p.click('#btn-verify-otp'); await p.locator('#login-screen').waitFor({ state: 'hidden' });
  assert.match(await text(p, '#header-user-name'), /Hi, New/);
  assert.equal(await cards(p), 6);
});
for (const cat of ['individual_room', 'pg', 'hostel', 'flat', 'independent_house', 'homestay', 'hotel']) {
  test(`T2 owner lists a property with a photo and pays: ${cat}`, async (p, db) => {
    await go(p, '/'); await tab(p, 'onboard'); await fillWizard(p, cat, ['homestay', 'hotel'].includes(cat) ? '1500' : '6500');
    await p.click('#btn-owner-submit'); await visible(p, '#owner-payment-modal');
    assert.equal(db.listings[0].status, 'draft'); assert.equal(db.listings[0].propertyCategory, cat === 'hotel' ? 'homestay' : cat); if (cat === 'hotel') { assert.equal(db.listings[0].roomType, 'Hotel'); assert.equal(db.listings[0].priceUnit, 'night'); } assert.equal(db.listings[0].photos.length, 1);
    await p.click('#btn-razorpay-pay'); await p.locator('#owner-payment-modal').waitFor({ state: 'hidden' });
    assert.equal(db.orders[0].amountPaise, 19900); assert.equal(db.listings[0].status, 'pending');
    await visible(p, '#owner-dashboard-content');
  }, { user: OWNER });
}
test('T2 empty wizard steps are refused', async (p, db) => {
  await go(p, '/'); await tab(p, 'onboard'); await p.click('.category-card[data-category="flat"]'); await p.click('#btn-wizard-next');
  assert.match(await text(p, '#err-title'), /property name/i); assert.equal(db.listings.length, 0);
}, { user: OWNER });
test('T3 owner edits a listing and the change is saved', async (p, db) => {
  db.listings = [listing({ title: 'Old Name' }), listing({ title: 'Someone Else', createdByPhone: '9000000001' })];
  await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]');
  assert.equal(await p.locator('.owner-dash-card').count(), 1);
  await p.click('[data-dash-action="edit"]'); await visible(p, '#owner-pg-name'); await p.fill('#owner-pg-name', 'New Name');
  await p.click('.wizard-step-pill[data-step="6"]'); await visible(p, '#btn-owner-submit'); await p.click('#btn-owner-submit'); await toast(p, /updated successfully/);
  assert.equal(db.listings[0].title, 'New Name'); assert.equal(db.orders.length, 0);
}, { user: OWNER });
test('T3 after saving an edit, the next new listing shows the pay button, not "Save Property Changes"', async (p, db) => {
  db.listings = [listing()]; await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]'); await p.click('[data-dash-action="edit"]');
  await visible(p, '#owner-pg-name'); await p.click('.wizard-step-pill[data-step="6"]'); await p.click('#btn-owner-submit'); await toast(p, /updated successfully/); await p.waitForTimeout(500);
  assert.doesNotMatch(await p.locator('#btn-owner-submit').textContent(), /Save Property Changes/);
}, { user: OWNER });
test('T3 owner changes rent and vacancy, deactivates and activates', async (p, db) => {
  db.listings = [listing()]; await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]');
  await p.click('[data-dash-action="availability"]'); await p.fill('#edit-rent', '7777'); await p.click('#btn-save-edit-modal'); await toast(p, /updated live/); assert.equal(db.listings[0].rent, 7777);
  await p.click('[data-dash-action="deactivate"]'); await visible(p, '[data-dash-action="activate"]'); assert.equal(db.listings[0].status, 'inactive');
  await p.click('[data-dash-action="activate"]'); await visible(p, '[data-dash-action="deactivate"]');
}, { user: OWNER });
for (const mode of [500, 'network']) test(`T3 failed delete is reported and the listing stays (${mode})`, async (p, db) => {
  db.listings = [listing({ title: 'Keep Me' })]; db.fail.delete_listing_by_owner = mode;
  await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]'); await p.click('[data-dash-action="delete"]'); await p.waitForTimeout(700);
  const t = await p.locator('#toast-container').innerText(); assert.doesNotMatch(t, /Deleted/); assert.match(t, /could not|network|error|failed/i);
  assert.equal(await p.locator('[data-dash-action="delete"]').first().isDisabled(), false);
}, { user: OWNER });
test('T3 owner deletes a listing', async (p, db) => {
  db.listings = [listing()]; await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]'); await p.click('[data-dash-action="delete"]'); await toast(p, /Deleted/);
  assert.equal(db.listings.length, 0); assert.equal(p.dialogs.length, 1);
}, { user: OWNER });
test('T4 filters, sorting, empty result, reset and details', async (p, db) => {
  db.listings = variety(); await go(p, '/');
  await p.click('#filter-gender [data-value="Girls"]'); assert.equal(await cards(p), 1);
  await p.click('#filter-gender [data-value="all"]'); await p.click('#filter-room-type [data-value="2BHK+"]'); assert.equal(await cards(p), 2);
  await p.click('#filter-gender [data-value="Girls"]'); assert.equal(await cards(p), 0); await visible(p, '#empty-state');
  await p.click('#btn-empty-reset'); assert.equal(await cards(p), 6);
  await p.locator('#filter-max-rent').evaluate((e) => { e.value = '6000'; e.dispatchEvent(new Event('input')); }); assert.equal(await cards(p), 2);
  await p.click('#btn-reset-filters'); await p.selectOption('#filter-state', 'Maharashtra'); assert.equal(await cards(p), 1);
  await p.click('.btn-view-details'); await visible(p, '#detail-modal-body'); assert.match(await text(p, '#detail-modal-title'), /Pune Single Room/);
});
test('T4 city search shows nearby stays; suggestions appear', async (p, db) => {
  db.listings = variety(); await go(p, '/'); await p.fill('#city-search-input', 'shim'); await visible(p, '#poi-autocomplete .poi-ac-item');
  await p.fill('#city-search-input', 'Pune'); await p.click('#btn-city-go'); await p.waitForTimeout(500); assert.equal(await cards(p), 1);
});
const search = (q, titles) => test(`T4 smart search: "${q}"`, async (p, db) => {
  db.listings = variety(); await go(p, '/'); await p.fill('#smart-search-input', q); await p.click('#btn-smart-search'); await p.waitForTimeout(300);
  const got = await p.locator('#listings-grid [id^="card-"] h3').allInnerTexts(); assert.deepEqual(got.map((s) => s.trim()).sort(), titles.slice().sort());
});
search('girls pg in shimla under 8000', ['Girls PG Sanjauli']);
search('furnished flat', ['Sunrise Flat']);
search('unfurnished flat', ['Bare Flat']);
search('any pg in shimla', ['Boys PG Sanjauli', 'Girls PG Sanjauli']);
search('single room in pune', ['Pune Single Room']);
search('homestay shimla', ['Hill Homestay']);
search('homestay 110001', ['Hill Homestay']);
search('flat under 15000', ['Bare Flat']);
const hotelRow = (over = {}) => listing({ title: 'Hotel Pine Crest', propertyCategory: 'homestay', roomType: 'Hotel', gender: 'Co-ed / Any', rent: 2200, priceUnit: 'night', minStay: '1 Night', categoryDetails: { numberOfRooms: 18, guestCapacity: 40, hotelClass: '3 Star', mealPlan: 'Breakfast Included', hotelRoomTypes: ['Deluxe Room', 'Suite'], perNightPricing: 2200, availableFacilities: ['Restaurant'], checkInTime: '1:00 PM', checkOutTime: '10:00 AM' }, ...over });
test('T4 hotels: filter, search, card and details; homestays stay separate', async (p, db) => {
  db.listings = [...variety(), hotelRow()]; await go(p, '/'); const titles = () => p.locator('#listings-grid [id^="card-"] h3').allInnerTexts();
  await p.click('#filter-room-type [data-value="Hotel"]'); assert.deepEqual(await titles(), ['Hotel Pine Crest']);
  assert.match(await text(p, '#listings-grid .pg-pill-row'), /^Hotel/); assert.doesNotMatch(await text(p, '#listings-grid .pg-card'), /Homestay/); assert.match(await text(p, '#listings-grid .pg-card'), /3 Star/);
  await p.click('#filter-room-type [data-value="Homestay"]'); assert.deepEqual(await titles(), ['Hill Homestay']);
  await p.click('#filter-room-type [data-value="all"]');
  for (const [q, want] of [['hotel in shimla', ['Hotel Pine Crest']], ['hotels under 3000', ['Hotel Pine Crest']], ['girls pg near hotel', ['Girls PG Sanjauli']]]) { await p.fill('#smart-search-input', q); await p.click('#btn-smart-search'); await p.waitForTimeout(300); assert.deepEqual(await titles(), want, q); }
  await p.fill('#smart-search-input', 'hotel'); await p.click('#btn-smart-search'); await p.waitForTimeout(300); await p.click('.btn-view-details'); await visible(p, '#detail-modal-body');
  assert.match(await text(p, '#detail-modal-body'), /Deluxe Room, Suite/); assert.match(await text(p, '#detail-modal-body'), /night/);
});
test('T3 owner edits a hotel: details are kept and it stays a hotel', async (p, db) => {
  db.listings = [hotelRow()]; await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]'); assert.match(await text(p, '.owner-dash-card'), /Hotel/); assert.doesNotMatch(await text(p, '.owner-dash-card'), /Homestay/);
  await p.click('[data-dash-action="edit"]'); await visible(p, '#cat-hotel-class'); assert.equal(await p.inputValue('#cat-hotel-class'), '3 Star'); assert.equal(await p.locator('#cat-hotel-room-types input:checked').count(), 2);
  await p.selectOption('#cat-hotel-class', '4 Star'); await p.click('.wizard-step-pill[data-step="6"]'); await visible(p, '#btn-owner-submit'); await p.click('#btn-owner-submit'); await toast(p, /updated successfully/);
  assert.equal(db.listings[0].roomType, 'Hotel'); assert.equal(db.listings[0].categoryDetails.hotelClass, '4 Star'); assert.equal(db.listings[0].categoryDetails.checkInTime, '1:00 PM');
}, { user: OWNER });
test('Admin sees a hotel as Hotel', async (p, db) => {
  db.listings = [hotelRow({ status: 'pending' })]; await go(p, '/admin.html'); await visible(p, '#admin-shell'); await p.click('[data-action="inspect"]'); await p.waitForTimeout(400);
  assert.match(await p.locator('body').innerText(), /· Hotel ·/); assert.doesNotMatch(await p.locator('body').innerText(), /Homestay \/ Guest House/);
}, { user: ADMIN });
test('Home free listing banner opens the form on the free plan and submits without payment', async (p, db) => {
  await go(p, '/'); await visible(p, '#home-launch-banner'); await visible(p, '#home-free-banner');
  await p.click('#btn-home-free-listing'); await settle(p); await visible(p, '#onboard-selected-plan-strip'); assert.match(await text(p, '#onboard-selected-plan-strip'), /Free Listing/);
  await fillWizard(p, 'pg'); await p.click('#btn-owner-submit'); await p.waitForTimeout(1500);
  assert.equal(db.orders.length, 0); assert.equal(db.listings[0].status, 'pending'); assert.equal(db.listings[0].listingPlan, 'free');
  db.listings[0].status = 'approved'; await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]'); assert.match(await text(p, '.owner-dash-card'), /No expiry/i); await go(p, '/pricing.html'); assert.match(await text(p, '#pr-grid-free'), /Unlimited days/);
}, { user: OWNER });
test('Home free listing banner is hidden for an owner with a paid plan', async (p, db) => {
  db.sub = { planCode: 'annual', planName: 'Annual', limit: 1 }; await go(p, '/'); await visible(p, '#home-launch-banner'); assert.equal(await p.locator('#home-free-banner').isVisible(), false);
}, { user: OWNER });
test('T4 radius buttons match the radius in use after a state search', async (p, db) => {
  db.listings = variety(); await go(p, '/'); await p.fill('#city-search-input', 'Himachal Pradesh'); await p.click('#btn-city-go'); await p.waitForTimeout(500);
  assert.equal(await p.locator('#filter-radius .active').getAttribute('data-value'), 'all');
  await p.fill('#city-search-input', 'Pune'); await p.click('#btn-city-go'); await p.waitForTimeout(500); assert.equal(await cards(p), 1);
});
test('T4 direct property link opens on that property; unknown link does not break', async (p, db) => {
  db.listings = variety(); const id = db.listings[4].id; await go(p, `/?pg=${id}`); await visible(p, `#card-${id}`); await go(p, '/?pg=does-not-exist'); assert.equal(await cards(p), 6);
});
test('T4 a failed listings request is not shown as "No stays listed yet"', async (p, db) => {
  db.fail.listings = 500; await go(p, '/'); assert.doesNotMatch(await text(p, '#empty-state'), /No stays listed yet/);
});
test('T5 call and WhatsApp links are correct and counted', async (p, db) => {
  db.listings = [listing({ whatsappNumber: '9812700001' })]; await go(p, '/');
  assert.match(await p.locator('a[href^="tel:"].btn-contact-track').first().getAttribute('href'), new RegExp(OWNER.phone));
  const wa = p.locator('a[href*="wa.me"].btn-contact-track').first(); assert.match(await wa.getAttribute('href'), /wa\.me\/919812700001\?text=/);
  await p.context().route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: 'ok' })); await wa.click(); await p.waitForTimeout(500); assert.equal(db.listings[0].contactClicks, 1);
});
test('T5 booking needs sign-in, validates, then submits once', async (p, db) => {
  db.listings = [listing()]; await go(p, '/'); await p.click('.btn-book-himnivas'); await visible(p, '#login-phone'); await signIn(p, RENTER); await visible(p, '#booking-request-form');
  await p.fill('#booking-guest-email', 'bad'); await p.locator('#booking-request-form').evaluate((f) => { f.noValidate = true; }); await p.click('#btn-submit-booking'); await visible(p, '#booking-form-error');
  await p.fill('#booking-guest-email', 'test@example.com'); await p.locator('#btn-submit-booking').dblclick(); await visible(p, '#booking-confirmation-view'); assert.equal(db.bookings.length, 1);
  await p.click('#btn-confirm-go-bookings'); await visible(p, '#user-bookings-list'); assert.match(await text(p, '#user-bookings-list'), /HNB-1000/);
});
test('T6 all plan prices, savings and HIM25 prices are right on the pricing page', async (p) => {
  await go(p, '/pricing.html'); const fmt = (x) => `₹${(x / 100).toLocaleString('en-IN', Number.isInteger(x / 100) ? {} : { minimumFractionDigits: 2 })}`;
  for (const x of PLANS.filter((q) => q.category !== 'free')) assert.ok((await text(p, `[data-plan-card="${x.planCode}"]`)).includes(fmt(x.sellingPricePaise)), x.planCode);
  await p.fill('#pr-coupon-input', 'WRONG'); await p.click('#pr-coupon-apply-btn'); await p.locator('#pr-coupon-feedback.err').waitFor();
  await p.fill('#pr-coupon-input', 'him25'); await p.click('#pr-coupon-apply-btn'); await p.locator('#pr-coupon-feedback.ok').waitFor();
  for (const x of PLANS.filter((q) => q.category !== 'free')) assert.ok((await text(p, `[data-plan-card="${x.planCode}"]`)).includes(fmt(x.him25PricePaise)), x.planCode);
  await p.click('[data-plan-code="annual"]'); await p.waitForURL(/tab=onboard/); await settle(p); assert.match(await p.locator('#onboard-selected-plan-strip').textContent(), /Annual[\s\S]*749\.50[\s\S]*HIM25/);
});
const toPayment = async (p) => { await go(p, '/'); await tab(p, 'onboard'); await fillWizard(p, 'pg', '6500', false); await p.click('#btn-owner-submit'); await visible(p, '#owner-payment-modal'); };
test('T6 changing plan or coupon in the payment window changes the amount charged; no manual UPI option', async (p, db) => {
  await toPayment(p); assert.doesNotMatch(await text(p, '#owner-payment-modal'), /UTR number|manually/i); assert.match(await text(p, '#btn-razorpay-pay'), /₹199/);
  await p.selectOption('#modal-plan-select', 'annual'); assert.match(await text(p, '#payment-amount-tag'), /1,499/); assert.match(await text(p, '#btn-razorpay-pay'), /1,499/);
  await p.fill('#modal-coupon-input', 'HIM25'); await p.click('#btn-modal-apply-coupon'); await p.waitForTimeout(300); assert.match(await text(p, '#btn-razorpay-pay'), /749\.50/);
  await p.click('#btn-cancel-payment-modal'); await p.locator('#owner-payment-modal').waitFor({ state: 'hidden' }); await p.click('#btn-owner-submit'); await visible(p, '#owner-payment-modal');
  await p.click('#btn-razorpay-pay'); await p.locator('#owner-payment-modal').waitFor({ state: 'hidden' }); assert.equal(db.orders[0].amountPaise, 74950);
}, { user: OWNER });
test('Admin payment settings save without the UPI fields', async (p, db) => {
  await go(p, '/admin.html'); await visible(p, '#admin-shell'); assert.equal(await p.locator('#admin-upi-id').count(), 0);
  await p.locator('#admin-pricing-form').evaluate((f) => f.requestSubmit()); await p.waitForTimeout(600);
  const c = db.calls.find((x) => x.name === 'admin_update_pricing_settings'); assert.ok(c); assert.equal(c.body.p_listing_fee_enabled, true); assert.equal(c.body.p_upi_id, ''); assert.equal(c.body.p_monthly_price_inr, 199);
}, { user: ADMIN });
test('T6 cancelled checkout does not activate anything and can be retried', async (p, db) => {
  await toPayment(p); db.verifyResult = 'pending'; await p.evaluate(() => { window.__cfResult = { error: { message: 'User aborted payment' } }; }); await p.click('#btn-razorpay-pay'); await visible(p, '#payment-rzp-error');
  assert.equal(db.sub, null); assert.equal(db.listings[0].status, 'draft'); assert.equal(await p.locator('#btn-razorpay-pay').isEnabled(), true);
}, { user: OWNER });
test('T6 a payment still processing is not cancelled or called closed', async (p, db) => {
  await toPayment(p); db.verifyResult = 'pending'; await p.click('#btn-razorpay-pay'); await visible(p, '#payment-rzp-error');
  assert.equal(db.calls.filter((c) => c.name === 'verify-subscription-payment' && c.body.action === 'cancel').length, 0); assert.match(await text(p, '#payment-rzp-error'), /process|confirm/i);
}, { user: OWNER });
test('T6 return from Cashfree while payment is pending tells the owner', async (p, db) => {
  db.verifyResult = 'pending'; await go(p, '/?tab=dashboard&cf_order_id=HN_TEST_1'); assert.match(await p.locator('#toast-container').innerText(), /process|confirm|pending/i);
}, { user: OWNER });
test('T6 return from Cashfree with ?tab=owner opens the dashboard', async (p, db) => {
  await go(p, '/?tab=owner'); assert.equal(await p.locator('#tab-dashboard').isVisible(), true);
}, { user: OWNER });
test('T6 pricing page explains itself when prices cannot load', async (p, db) => {
  db.fail.get_public_pricing_catalog = 'network'; await go(p, '/pricing.html'); assert.match(await text(p, '#pr-grid-individual'), /could not|try again|refresh/i);
});
test('T6 pricing sign-in button does not ask a signed-in owner to sign in again', async (p) => {
  await go(p, '/pricing.html'); assert.match(await text(p, '#pr-auth-btn'), /Asha/); await p.click('#pr-auth-btn'); await p.waitForTimeout(500); assert.equal(await p.locator('#pr-login-modal').isVisible().catch(() => false), false);
}, { user: OWNER });
test('T7 admin signs in, reviews and approves a pending listing; it goes public', async (p, db) => {
  db.listings = [listing({ title: 'Waiting', status: 'pending' }), listing({ title: 'Bad One', status: 'pending' })]; await go(p, '/admin.html');
  await p.fill('#admin-login-name', ADMIN.name); await p.fill('#admin-login-phone', ADMIN.phone); await p.click('#admin-btn-send-otp'); await visible(p, '#admin-login-otp'); await p.fill('#admin-login-otp', OTP); await p.click('#admin-btn-verify-otp'); await visible(p, '#admin-shell');
  await p.locator('[data-action="inspect"]').first().click(); await p.click('#btn-inspect-approve'); await toast(p, /Approved/); assert.equal(db.listings[0].status, 'approved');
  await p.locator('.admin-item-card', { hasText: 'Bad One' }).locator('[data-action="inspect"]').click(); await p.fill('#admin-reject-reason', 'Unclear photos'); await p.click('#btn-inspect-reject'); await toast(p, /Rejected/); assert.equal(db.listings[1].rejectionReason, 'Unclear photos');
  await go(p, '/'); assert.equal(await cards(p), 1);
  assert.deepEqual([...(db.missing || [])], []);
});
test('T7 every admin tab opens without errors', async (p) => {
  await go(p, '/admin.html'); await visible(p, '#admin-shell');
  for (const t of ['notifications', 'bookings', 'issues', 'payments', 'analytics', 'users', 'pois', 'leads', 'listings']) { await p.locator(`.admin-tab-btn[data-admin-tab="${t}"]:visible`).first().click(); assert.equal(await p.locator(`#admin-tab-${t}`).isVisible(), true, t); }
}, { user: ADMIN });
test('T7 a failed admin refresh is not reported as refreshed', async (p) => {
  await go(p, '/admin.html'); await visible(p, '#admin-shell');
  await p.route('**/rpc/admin_get_dashboard', (r) => r.abort()); await p.click('#btn-admin-refresh'); await p.waitForTimeout(500);
  const text = await p.locator('#toast-container').innerText(); assert.match(text, /Could not refresh/); assert.doesNotMatch(text, /Dashboard refreshed/);
}, { user: ADMIN });
test('T7 an ordinary signed-in user cannot open admin', async (p) => {
  await go(p, '/admin.html'); assert.equal(await p.locator('#admin-shell').isVisible(), false); assert.equal(await p.locator('#admin-login-screen').isVisible(), true);
  await go(p, '/'); assert.equal(await p.locator('#btn-go-admin').isVisible(), false);
}, { user: OWNER });
test('T8 after logout the dashboard, bookings and listing form are locked', async (p, db) => {
  db.listings = [listing({ title: 'Private Row' })]; await go(p, '/?tab=dashboard'); await visible(p, '#owner-dashboard-content'); await p.click('#btn-logout'); await p.waitForTimeout(600);
  assert.equal(await p.locator('#owner-dashboard-content').isVisible(), false); await visible(p, '#dashboard-guest-notice');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('himnivas_auth_user_v1') || '{}').sessionToken || ''), '');
  await go(p, '/?tab=dashboard'); assert.equal(await p.locator('#owner-dashboard-content').isVisible(), false);
  await go(p, '/?tab=onboard&category=pg&step=3'); await visible(p, '#login-phone'); assert.equal(await p.locator('#owner-state').isVisible(), false);
}, { user: OWNER });
test('T8 logout ends the session on the server, so a copied token stops working', async (p, db) => {
  db.listings = [listing()]; await go(p, '/?tab=dashboard'); await visible(p, '#owner-dashboard-content');
  const copy = await p.evaluate(() => localStorage.getItem('himnivas_auth_user_v1'));
  await p.click('#btn-logout'); await p.waitForTimeout(500); assert.match(await p.locator('#toast-container').innerText(), /Logged out successfully/);
  await p.evaluate((v) => localStorage.setItem('himnivas_auth_user_v1', v), copy);
  await p.goto(p.url().split('?')[0] + '?tab=dashboard'); await p.waitForTimeout(1200); assert.equal(await p.locator('#owner-dashboard-content').isVisible(), false);
}, { user: OWNER });
test('T8 logout without a connection still clears this device and says so', async (p, db) => {
  await go(p, '/?tab=dashboard'); db.fail.logout_session = 'network'; await p.click('#btn-logout'); await p.waitForTimeout(500);
  assert.match(await p.locator('#toast-container').innerText(), /server could not be reached/);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('himnivas_auth_user_v1') || '{}').sessionToken || ''), '');
}, { user: OWNER });
test('T8 admin logout ends the session on the server', async (p, db) => {
  await go(p, '/admin.html'); await visible(p, '#admin-shell'); await p.click('#btn-admin-logout'); await p.waitForTimeout(500);
  assert.equal(await p.locator('#admin-shell').isVisible(), false); assert.equal(db.endedSessions.has(ADMIN.token), true);
}, { user: ADMIN });
test('T8 an expired session is signed out', async (p) => {
  await go(p, '/?tab=dashboard'); assert.equal(await p.locator('#owner-dashboard-content').isVisible(), false);
}, { user: { ...OWNER, token: 'expired-session-token-0001' } });
test('T9 phone: every tab and page opens, none scrolls sideways', async (p, db) => {
  db.listings = variety(); await go(p, '/'); const over = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); const wide = [];
  for (const t of ['bookings', 'onboard', 'dashboard', 'discover']) { await tab(p, t); await p.waitForTimeout(200); assert.equal(await p.locator(`#tab-${t}`).isVisible(), true); if (await over() > 1) wide.push(t); }
  for (const u of ['/pricing.html', '/about.html', '/contact.html', '/privacy.html', '/terms.html', '/admin.html', '/404-check']) { await go(p, u); if (await over() > 1) wide.push(u); }
  assert.deepEqual(wide, []);
}, { mobile: true });
for (const [w, h] of [[360, 740], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]]) test(`T9 layout fits ${w}x${h}`, async (p, db) => {
  db.listings = variety(); for (const u of ['/', '/?tab=dashboard', '/pricing.html', '/contact.html']) { await go(p, u); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, u); }
}, { width: w, height: h, user: OWNER });
const watchMap = (p) => { const seen = []; p.on('request', (r) => { if (/maplibre|openfreemap|openstreetmap\.org|arcgisonline/.test(r.url())) seen.push(r.url()); }); return seen; };
test('T9 phone: the large map files wait until the map is near', async (p, db) => {
  db.listings = variety(); const seen = watchMap(p); await go(p, '/'); await p.waitForTimeout(1500); assert.deepEqual(seen, []);
  assert.equal(await p.locator('#map .leaflet-control-zoom').count(), 1);
  await p.locator('#map').scrollIntoViewIfNeeded(); await p.locator('#map .leaflet-gl-layer, #map .leaflet-tile').first().waitFor({ state: 'attached', timeout: 15000 });
  assert.ok(seen.length > 0);
  await p.click('#btn-layer-satellite'); await p.waitForTimeout(800); assert.ok(seen.some((u) => u.includes('arcgisonline')));
  await p.click('#btn-layer-street'); await p.waitForTimeout(500); assert.ok(await p.locator('#map .leaflet-gl-layer, #map .leaflet-tile').count() > 0);
}, { mobile: true });
test('T9 switching to satellite right after a resize does not break the map', async (p, db) => {
  db.listings = variety(); await p.route(/openfreemap/, () => {}); await go(p, '/');
  await p.locator('#map').scrollIntoViewIfNeeded(); await p.locator('#map .leaflet-gl-layer canvas').first().waitFor({ state: 'attached', timeout: 15000 });
  await p.evaluate(() => new Promise((done) => {
    document.getElementById('map').style.height = '333px'; window.dispatchEvent(new Event('resize'));
    requestAnimationFrame(() => { document.getElementById('btn-layer-satellite').click(); setTimeout(done, 600); });
  }));
});
test('T9 the map falls back to image tiles when its library cannot load', async (p, db) => {
  db.listings = variety(); await p.route('**/maplibre-gl.js', (r) => r.abort()); const seen = watchMap(p); await go(p, '/');
  await p.locator('#map').scrollIntoViewIfNeeded(); await p.waitForTimeout(2500); assert.ok(seen.some((u) => u.includes('openstreetmap.org')));
});
test('T10 session, saved stays and draft survive a reopen', async (p, db) => {
  db.listings = variety(); await go(p, '/'); await p.locator('.heart-btn').first().click(); await tab(p, 'onboard'); await p.click('.category-card[data-category="hostel"]'); await p.fill('#owner-pg-name', 'Draft Hostel'); await p.fill('#owner-description', 'Draft description that is long enough.'); await p.click('#btn-save-draft'); await toast(p, /Draft saved/);
  await p.close(); const q = await p.context().newPage(); await q.goto(base + '/'); await settle(q); assert.match(await text(q, '#header-user-name'), /Asha/); assert.equal(await q.locator('.heart-btn.on').count(), 1);
  await q.locator('.nav-tab[data-tab="onboard"]:visible').first().click(); assert.equal(await q.inputValue('#owner-pg-name'), 'Draft Hostel');
}, { user: OWNER });
test('T10 saving a draft too big for browser storage still saves it online', async (p, db) => {
  await go(p, '/'); await tab(p, 'onboard'); await p.click('.category-card[data-category="hostel"]'); await p.fill('#owner-pg-name', 'Big Draft');
  await p.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/draft/i.test(k)) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
  await p.click('#btn-save-draft'); await p.waitForTimeout(700); assert.equal(db.listings.length, 1);
}, { user: OWNER });
test('SEC listing text cannot run scripts', async (p, db) => {
  const x = '"><img src=x onerror="window.__xss=1"><script>window.__xss=1</script>'; db.listings = [listing({ title: x, area: x, ownerName: x, description: x, gateRule: x, electricity: x, nearbyLandmark: x, note: x, photos: ['javascript:window.__xss=1', x], categoryDetails: { pgRules: x, furnishingStatus: x } })];
  await go(p, '/'); await p.click('.btn-view-details'); await p.waitForTimeout(400); await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]'); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => window.__xss), undefined);
}, { user: OWNER });
test('SEC admin list cannot run scripts from listing text', async (p, db) => {
  const x = '"><img src=x onerror="window.__xss=1">'; db.listings = [listing({ title: x, area: x, ownerName: x, description: x, fullAddress: x, status: 'pending', photos: [x] })];
  await go(p, '/admin.html'); await visible(p, '#admin-shell'); await p.click('[data-action="inspect"]'); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => window.__xss), undefined);
}, { user: ADMIN });
test('PWA works offline after one visit', async (p, db) => {
  await go(p, '/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(2500); const n = await p.evaluate(async () => { let c = 0; for (const k of await caches.keys()) c += (await (await caches.open(k)).keys()).length; return c; }); assert.ok(n >= 20, `only ${n} files cached`);
  await p.context().setOffline(true); await p.goto(base + '/pricing.html'); assert.match(await p.title(), /pric|plan/i); await p.goto(base + '/'); await visible(p, '#smart-search-input');
}, { serviceWorkers: 'allow' });
test('PWA one missing file does not disable offline use', async (p) => {
  missing.add('/icon-maskable-512x512.png'); await go(p, '/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(2500); missing.clear();
  const n = await p.evaluate(async () => { const keys = await caches.keys(); return (await (await caches.open(keys[0])).match('./about.html')) ? 1 : 0; }); assert.equal(n, 1);
}, { serviceWorkers: 'allow' });
test('T3 Save Draft on a published listing does not claim a draft was saved', async (p, db) => {
  db.listings = [listing()]; await go(p, '/?tab=dashboard'); await p.click('[data-owner-section="properties"]'); await p.click('[data-dash-action="edit"]'); await visible(p, '#owner-pg-name');
  await p.click('#btn-save-draft'); await p.waitForTimeout(400); assert.doesNotMatch(await p.locator('#toast-container').innerText(), /Draft saved/);
}, { user: OWNER });

let bad = 0; const rows = [];
for (const [name, fn] of tests) {
  if (filter && !name.toLowerCase().includes(filter.toLowerCase())) continue;
  const o = OPTS.get(name) || {}; const db = backend([]); const p = await openPage(browser, base, db, o); let err = null;
  try { await fn(p, db); if (p.errors.length) err = `page errors: ${p.errors.join(' | ')}`; } catch (e) { err = String(e.message).split('\n').slice(0, 3).join(' ').slice(0, 260); if (p.errors.length) err += ` [page errors: ${p.errors.join(' | ')}]`; }
  if (err) bad += 1; rows.push([name, err]); console.log(`${err ? 'FAIL' : 'ok  '} ${name}${err ? `\n       ${err}` : ''}`);
  await p.context().close();
}
console.log(`\n${rows.length - bad} passed, ${bad} failed`);
await browser.close(); server.close(); process.exit(bad ? 1 : 0);
