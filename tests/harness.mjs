// Static file server plus an in-memory stand-in for Supabase, Cashfree and SMS.
// Nothing here talks to production: every supabase.co request is answered locally.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain' };

// Paths the server should pretend are missing
export const missing = new Set();

export function serve(root) {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, rel === '/' ? 'index.html' : rel);
    if (missing.has(rel) || !file.startsWith(path.resolve(root)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(root, '404.html')));
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://localhost:${server.address().port}` })));
}

export const OWNER = { phone: '9812765430', name: 'Asha Verma', token: 'owner-session-token-000001' };
export const RENTER = { phone: '9876501234', name: 'Rohan Negi', token: 'renter-session-token-00001' };
export const ADMIN = { phone: '9418203756', name: 'Test Admin', token: 'admin-session-token-000001' };
export const OTP = '482915';

const plan = (id, name, category, orig, sell, days, limit) => ({
  id, planCode: id, name, category, features: [`${limit} property listing`], badgeText: id === 'annual' ? 'BEST VALUE' : '', durationDays: days,
  propertyLimit: limit, couponEligible: category !== 'free', originalPricePaise: orig, sellingPricePaise: sell, him25PricePaise: Math.round(sell / 2),
  originalPriceInr: orig / 100, sellingPriceInr: sell / 100, him25PriceInr: sell / 200,
  discountBadgeText: orig > sell ? `SAVE ${Math.floor((1 - sell / orig) * 100)}%` : ''
});
export const PLANS = [
  plan('monthly', 'Monthly', 'individual', 19900, 19900, 30, 1),
  plan('six_months', '6 Months', 'individual', 119400, 89900, 180, 1),
  plan('annual', 'Annual', 'individual', 238800, 149900, 365, 1),
  plan('basic_business', 'Basic Business', 'professional', 749500, 249900, 365, 5),
  plan('professional', 'Professional', 'professional', 2248500, 499900, 365, 15),
  plan('business_plus', 'Business Plus', 'professional', 5996000, 899900, 365, 40),
  plan('free', 'Free Listing', 'free', 0, 0, 30, 1)
];

let seq = 0;
export function listing(over = {}) {
  seq += 1;
  return {
    id: `test-${seq}`, propertyCode: `HN-T${seq}`, propertyCategory: 'pg', title: `Test PG ${seq}`, description: 'A clean and quiet test property near campus.',
    country: 'India', state: 'Himachal Pradesh', district: 'Shimla', city: 'Shimla', locality: 'Sanjauli', area: 'Sanjauli, Shimla, Himachal Pradesh',
    nearbyLandmark: 'Main Chowk', nearbyCollege: '', fullAddress: 'House 1, Test Lane', lat: 31.1048, lng: 77.1734, gender: 'Boys', roomType: 'Shared PG', rent: 6000,
    priceUnit: 'month', deposit: 2000, totalUnits: 10, vacantBeds: 3, availableFrom: '2026-12-01', availabilityStatus: 'available', minStay: '1 Month',
    electricity: 'Included', gateRule: '9:30 PM', amenities: { wifi: true, geyser: true, mess: false, heaterAllowed: true }, categoryDetails: {}, photos: [], photoMeta: [],
    isOffMaps: false, isFeatured: false, isVerified: false, verifiedVacantToday: true, lastVerifiedText: 'Verified', note: '', ownerName: OWNER.name,
    ownerPhone: OWNER.phone, whatsappNumber: OWNER.phone, ownerEmail: '', ownerType: 'Individual', contactClicks: 0, status: 'approved', listingPlan: 'monthly',
    planExpiresAt: new Date(Date.now() + 20 * 864e5).toISOString(), createdByPhone: OWNER.phone, createdAt: new Date().toISOString(), ...over
  };
}
const snake = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !['createdByPhone', 'fullAddress', 'ownerEmail'].includes(k)).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), v]));

export function backend(seed = []) {
  const db = { listings: seed, users: { [OWNER.phone]: OWNER, [RENTER.phone]: RENTER, [ADMIN.phone]: ADMIN }, sub: null, orders: [], bookings: [], verifyResult: 'paid', fail: {}, calls: [], coupons: 0, endedSessions: new Set() };
  const auth = (p, t) => db.users[p] && db.users[p].token === t && !db.endedSessions.has(t);
  const isAdmin = (p, t) => p === ADMIN.phone && auth(p, t);
  const usage = () => db.sub && ({ planCode: db.sub.planCode, planName: db.sub.planName, hasActiveSubscription: true, subscriptionStatus: 'active', propertyLimit: db.sub.limit, usedSlots: db.listings.filter((l) => l.createdByPhone === OWNER.phone && l.status !== 'draft').length, remainingSlots: Math.max(0, db.sub.limit - db.listings.filter((l) => l.createdByPhone === OWNER.phone && l.status !== 'draft').length), features: [], entitlements: {} });
  const fromArgs = (b) => { const o = {}; for (const [k, v] of Object.entries(b)) if (!['p_phone', 'p_session_token'].includes(k)) o[k.slice(2).replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v; return o; };
  const DENY = [200, { ok: false, error: 'Verified login session required.' }];
  const rpc = {
    get_listing_pricing_config: () => [200, { listingFeeEnabled: true, upiId: 'himnivas@testupi', upiPayeeName: 'HimNivas' }],
    get_public_pricing_catalog: (b) => [200, { ok: true, plans: PLANS, campaign: { code: 'HIM25', isActive: true, manualPaused: false, bannerEnabled: true, offerEnded: db.coupons >= 25, usedCount: db.coupons, maxUses: 25, remainingSlots: 25 - db.coupons, discountPercent: 50 }, isFounder: false, cashfreeMode: 'sandbox', paymentGateway: 'cashfree', sessionValid: Boolean(auth(b.p_phone, b.p_session_token)), ownerSlotUsage: b.p_phone === OWNER.phone ? usage() : null, freePlanEnabled: true, freePlanPropertyLimit: 1 }],
    owner_get_owned_listing_ids: (b) => [200, { ok: true, ids: db.listings.filter((l) => l.createdByPhone === b.p_phone).map((l) => l.id) }],
    owner_get_my_dashboard: (b) => { if (!auth(b.p_phone, b.p_session_token)) return DENY; const mine = db.listings.filter((l) => l.createdByPhone === b.p_phone); return [200, { ok: true, owner: { ownerName: db.users[b.p_phone].name, mobileNumber: b.p_phone, whatsappNumber: b.p_phone, email: '', ownerType: 'Individual' }, stats: { totalProperties: mine.length, activeProperties: mine.filter((l) => l.status === 'approved').length }, listings: mine, bookings: [], enquiries: [], notifications: [], payments: [] }]; },
    owner_get_subscription_summary: () => [200, { ok: true, slotUsage: usage(), subscriptions: [], transactions: [] }],
    owner_get_performance_overview: () => [200, { ok: true, level: 'basic' }],
    save_listing_draft: (b) => { if (!auth(b.p_phone, b.p_session_token)) return DENY; const n = { ...listing(), ...fromArgs(b), status: 'draft', createdByPhone: b.p_phone, planExpiresAt: null }; n.propertyCode = `HN-${n.id.slice(-5)}`; db.listings = [n, ...db.listings.filter((l) => l.id !== n.id)]; return [200, { ok: true, propertyCode: n.propertyCode }]; },
    owner_submit_property_on_plan: (b) => { const l = db.listings.find((x) => x.id === b.p_listing_id); if (!l || !auth(b.p_phone, b.p_session_token)) return DENY; l.status = 'pending'; l.listingPlan = b.p_plan_code; return [200, { ok: true, message: 'Property submitted for approval!' }]; },
    owner_submit_manual_plan_payment: (b) => { db.manual = b; const l = db.listings.find((x) => x.id === b.p_listing_id); if (l) l.status = 'pending'; return [200, { ok: true }]; },
    owner_update_full_listing: (b) => { const l = db.listings.find((x) => x.id === b.p_id && x.createdByPhone === b.p_phone); if (!l || !auth(b.p_phone, b.p_session_token)) return DENY; Object.assign(l, fromArgs(b)); return [200, { ok: true }]; },
    update_listing_by_owner: (b) => { const l = db.listings.find((x) => x.id === b.p_id && x.createdByPhone === b.p_phone); if (!l || !auth(b.p_phone, b.p_session_token)) return [200, { updated: false, error: 'Only the verified owner can edit this listing.' }]; Object.assign(l, { rent: b.p_rent, vacantBeds: b.p_vacant_beds }); return [200, { updated: true }]; },
    owner_toggle_listing_status: (b) => { const l = db.listings.find((x) => x.id === b.p_id); l.status = b.p_active ? 'approved' : 'inactive'; return [200, { ok: true }]; },
    delete_listing_by_owner: (b) => { db.listings = db.listings.filter((l) => !(l.id === b.p_id && l.createdByPhone === b.p_phone)); return [200, { deleted: true }]; },
    record_listing_contact_click: (b) => { const l = db.listings.find((x) => x.id === b.p_listing_id); if (l) l.contactClicks += 1; return [200, { contactClicks: l ? l.contactClicks : 0 }]; },
    logout_session: (b) => { if (auth(b.p_phone, b.p_session_token)) db.endedSessions.add(b.p_session_token); return [200, { ok: true }]; },
    record_property_view: () => [200, { ok: true }],
    report_listing: () => [200, { ok: true }],
    create_booking_request: (b) => { if (!auth(b.p_phone, b.p_session_token)) return DENY; const l = db.listings.find((x) => x.id === b.p_listing_id); const bk = { id: `bk-${db.bookings.length + 1}`, bookingCode: `HNB-${1000 + db.bookings.length}`, listingId: l.id, propertyTitle: l.title, propertyCode: l.propertyCode, propertyLocation: l.area, checkInDate: b.p_check_in_date, durationOfStay: b.p_duration_of_stay, roomsRequired: b.p_rooms_required, guestsCount: b.p_guests_count, guestName: b.p_guest_name, guestMobile: b.p_guest_mobile, guestEmail: b.p_guest_email, ownerName: l.ownerName, ownerPhone: l.ownerPhone, bookingStatus: 'Request Submitted', createdAt: new Date().toISOString() }; db.bookings.push(bk); return [200, { ok: true, booking: bk }]; },
    user_get_my_bookings: (b) => auth(b.p_phone, b.p_session_token) ? [200, { ok: true, bookings: db.bookings, notifications: [], unreadCount: 0 }] : DENY,
    admin_get_dashboard: (b) => isAdmin(b.p_phone, b.p_session_token) ? [200, { ok: true, settings: { autoApproveListings: false, listingFeeEnabled: true }, stats: { totalListings: db.listings.length, pendingListings: db.listings.filter((l) => l.status === 'pending').length, approvedListings: db.listings.filter((l) => l.status === 'approved').length }, listings: db.listings, users: [], payments: [] }] : [200, { ok: false, error: 'Access denied: Founder Admin privileges required.' }],
    admin_get_revenue_analytics: (b) => isAdmin(b.p_phone, b.p_session_token) ? [200, { ok: true, campaign: {}, plans: [], subscriptions: [], summary: {} }] : DENY,
    admin_get_notifications: (b) => isAdmin(b.p_phone, b.p_session_token) ? [200, { ok: true, notifications: [], unreadCount: 0 }] : DENY,
    approve_property_listing: (b) => { if (!isAdmin(b.p_phone, b.p_session_token)) return DENY; const l = db.listings.find((x) => x.id === b.p_listing_id); l.status = b.p_action === 'approve' ? 'approved' : 'rejected'; l.rejectionReason = b.p_rejection_reason; return [200, { ok: true }]; }
  };
  const edge = {
    'auth-otp': (b) => { if (b.action === 'send') { db.pendingName = b.name; return [200, { ok: true, maskedPhone: `+91 ******${b.phone.slice(-4)}`, cooldownSec: 30 }]; } if (b.otp !== OTP) return [400, { ok: false, error: 'Incorrect or expired OTP.' }]; const u = db.users[b.phone] || (db.users[b.phone] = { phone: b.phone, name: db.pendingName, token: `new-session-${b.phone}` }); return [200, { ok: true, verified: true, phone: u.phone, name: u.name, sessionToken: u.token, isAdmin: b.phone === ADMIN.phone }]; },
    'validate-coupon': (b) => { const p = PLANS.find((x) => x.planCode === b.planCode); if (b.code !== 'HIM25') return [400, { valid: false, error: 'Invalid coupon code.' }]; if (db.coupons >= 25) return [400, { valid: false, error: 'All 25 launch offers have been claimed.' }]; return [200, { valid: true, code: 'HIM25', discountPercent: 50, planCode: b.planCode, regularPricePaise: p.sellingPricePaise, finalAmountPaise: p.him25PricePaise, message: 'HIM25 applied successfully! You saved an additional 50%.' }]; },
    'create-subscription-order': (b) => { if (!auth(b.phone, b.sessionToken)) return [401, { ok: false, error: 'Login required.' }]; const p = PLANS.find((x) => x.planCode === b.planCode); const o = { orderId: `HN_TEST_${db.orders.length + 1}`, paymentOrderId: `po-${db.orders.length + 1}`, amountPaise: b.couponCode === 'HIM25' ? p.him25PricePaise : p.sellingPricePaise, plan: p, listingId: b.listingId, returnUrl: b.returnUrl }; db.orders.push(o); return [200, { ok: true, orderId: o.orderId, paymentOrderId: o.paymentOrderId, amountPaise: o.amountPaise, paymentSessionId: 'test-session', mode: 'sandbox' }]; },
    'verify-subscription-payment': (b) => { if (b.action !== 'verify') return [200, { ok: true, released: true }]; if (db.verifyResult === 'pending') return [202, { ok: false, pending: true, error: 'Payment is still being processed.' }]; if (db.verifyResult === 'failed') return [400, { ok: false, error: 'Payment was not successful.' }]; const o = db.orders.find((x) => x.orderId === b.orderId); if (!o) return [400, { ok: false, error: 'Order not found.' }]; db.sub = { planCode: o.plan.planCode, planName: o.plan.name, limit: o.plan.propertyLimit }; const l = db.listings.find((x) => x.id === o.listingId); if (l) { l.status = 'pending'; l.listingPlan = o.plan.planCode; } return [200, { ok: true, planCode: o.plan.planCode, planName: o.plan.name, amountPaise: o.amountPaise, subscriptionStatus: 'active', orderId: o.orderId, expiresAt: new Date(Date.now() + o.plan.durationDays * 864e5).toISOString() }]; },
    'upload-photo': () => [200, { ok: true, url: '/icon-512x512.png' }]
  };
  db.handle = async (route) => {
    const req = route.request(); const url = new URL(req.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let body = {}; try { body = req.postDataJSON() || {}; } catch { body = {}; }
    const name = url.pathname.split('/').pop();
    db.calls.push({ name, body });
    if (db.fail[name] === 'network') return route.abort();
    if (db.fail[name]) return route.fulfill({ status: db.fail[name], headers, body: JSON.stringify({ message: 'Simulated server error' }) });
    let out;
    if (url.pathname.includes('/rpc/')) out = rpc[name] ? rpc[name](body) : [404, { message: `No test handler for ${name}` }];
    else if (url.pathname.includes('/functions/v1/')) out = edge[name] ? edge[name](body) : [404, { error: `No test handler for ${name}` }];
    else if (name === 'listings') out = [200, db.listings.filter((l) => l.status === 'approved').map(snake)];
    else out = [200, []];
    if (out[0] === 404) (db.missing ||= new Set()).add(name);
    return route.fulfill({ status: out[0], headers, body: JSON.stringify(out[1]) });
  };
  return db;
}

// Map library files are downloaded once, so a slow CDN cannot fail the tests
const CACHE = path.join(import.meta.dirname, 'results', 'cdn');
async function cdn(route) {
  const url = route.request().url();
  const file = path.join(CACHE, encodeURIComponent(url));
  if (!fs.existsSync(file)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!res.ok) return route.abort();
      fs.mkdirSync(CACHE, { recursive: true });
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    } catch (err) {
      console.warn('Could not download', url, err.message);
      return route.abort();
    }
  }
  return route.fulfill({ body: fs.readFileSync(file), contentType: url.endsWith('.css') ? 'text/css' : 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
}

const CASHFREE_STUB = `window.Cashfree = () => ({ checkout: async (o) => { window.__checkout = o; return window.__cfResult || { paymentDetails: { paymentMessage: 'done' } }; } });`;

export async function openPage(browser, base, db, { user = null, mobile = false, width, height, serviceWorkers = 'block', init } = {}) {
  const ctx = await browser.newContext({
    serviceWorkers, viewport: { width: width || (mobile ? 390 : 1366), height: height || (mobile ? 844 : 850) }, isMobile: mobile, hasTouch: mobile
  });
  await ctx.route(/supabase\.co/, (r) => db.handle(r));
  await ctx.route(/sdk\.cashfree\.com/, (r) => r.fulfill({ contentType: 'text/javascript', body: CASHFREE_STUB }));
  await ctx.route(/unpkg\.com/, cdn);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(/nominatim|photon|openfreemap|tile|arcgisonline|cartocdn/, (r) => r.abort());
  await ctx.addInitScript((u) => { if (u && !sessionStorage.getItem('__seeded')) { localStorage.setItem('himnivas_auth_user_v1', JSON.stringify(u)); sessionStorage.setItem('__seeded', '1'); } }, user && { name: user.name, phone: user.phone, sessionToken: user.token, verifiedAt: Date.now() });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.dialogs = [];
  page.on('dialog', (d) => { page.dialogs.push(d.message()); d.accept(); });
  page.setDefaultTimeout(9000);
  page.base = base;
  return page;
}
