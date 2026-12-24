// Runs the real cashfree-webhook source against a fake database. Needs Node 23 or newer.
// Usage: node webhook.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const SECRET = 'test-secret';
const events = {};
let failing = '';
let activations = 0;
let handler;

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
globalThis.Deno = {
  env: { get: (k) => ({ SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 'k', CASHFREE_WEBHOOK_SECRET: SECRET })[k] },
  serve: (h) => { handler = h; }
};
globalThis.fetch = async (url, opts = {}) => {
  if (url.includes('/rpc/')) {
    if (failing === 'rpc') return reply({}, 500);
    activations += 1;
    return reply({ ok: true });
  }
  const id = decodeURIComponent((url.match(/event_id=eq\.([^&]+)/) || [])[1] || '');
  if (opts.method === 'POST') {
    if (failing === 'log') return reply({}, 500);
    const row = JSON.parse(opts.body);
    if (events[row.event_id]) return reply({}, 409);
    events[row.event_id] = row;
    return reply([row], 201);
  }
  if (opts.method === 'PATCH') {
    Object.assign(events[id], JSON.parse(opts.body));
    return reply({});
  }
  return reply(events[id] ? [events[id]] : []);
};

const file = path.join(import.meta.dirname, '../supabase/functions/cashfree-webhook/index.ts');
const source = stripTypeScriptTypes(fs.readFileSync(file, 'utf8').replace(/^import .*$/m, ''));
await import(`data:text/javascript,${encodeURIComponent(source)}`);

async function send(badSignature = '') {
  const body = JSON.stringify({
    type: 'PAYMENT_SUCCESS_WEBHOOK', event_time: 'x',
    data: { order: { order_id: 'o1' }, payment: { cf_payment_id: 1, payment_amount: 99.5 } }
  });
  const time = String(Date.now());
  const signature = badSignature || crypto.createHmac('sha256', SECRET).update(time + body).digest('base64');
  const res = await handler(new Request('http://x', {
    method: 'POST', body, headers: { 'x-webhook-signature': signature, 'x-webhook-timestamp': time }
  }));
  return res.status;
}

assert.equal(await send('forged'), 401, 'a forged signature is refused');
failing = 'log';
assert.equal(await send(), 500, 'Cashfree is asked to retry when the event cannot be stored');
failing = 'rpc';
assert.equal(await send(), 500, 'Cashfree is asked to retry when activation fails');
failing = '';
assert.equal(await send(), 200);
assert.equal(activations, 1, 'the retry activates the plan');
assert.equal(await send(), 200);
assert.equal(activations, 1, 'a duplicate does not activate it again');
console.log('webhook: all checks passed');
