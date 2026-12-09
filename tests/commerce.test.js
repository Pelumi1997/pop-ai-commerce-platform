const test = require('node:test');
const assert = require('node:assert/strict');
const { createCommerceCore } = require('../src/commerce_core');
const profiles = require('../src/retailer_profiles.json');

const fixture = (profile = 'demo_grocery', store = {}, clock = new Date()) => {
  const config = structuredClone(profiles[profile]);
  return { config, core: createCommerceCore(config, store, clock, 'offline-test'), products: config.demo.products };
};
const firstId = x => x.products[0]['Retailer ID'];
const cart = x => [{ product_id: firstId(x), quantity: 2 }];
function digital(x, source = 'website', patch = {}) {
  const ctx = x.core.digitalContext({ customer_user_id: '101', cart_item_ids: [901], delivery_id: 'ship_pickup', customer_email: 'customer@example.invalid' }, source);
  const f = x.config.adalo.fields.cart;
  const row = { id: 901, [f.user]: 101, [f.productId]: firstId(x), [f.quantity]: 2, [f.paid]: false, ...patch };
  return x.core.digitalCart(ctx, [row], x.products);
}
function payment(x = fixture()) {
  const order = digital(x);
  const ctx = x.core.paymentContext(order);
  const request = x.core.checkoutBody(ctx);
  const response = { id: 'demo_checkout', hosted_checkout_url: 'https://example.invalid/pay', checkout_reference: order.order_reference };
  x.core.checkoutCreated(ctx, response);
  const paid = { status: 'PAID', id: response.id, checkout_reference: response.checkout_reference, amount: request.amount, currency: request.currency, merchant_code: request.merchant_code, transactions: [{ id: 'demo_transaction', status: 'SUCCESSFUL' }] };
  return { ...x, order, request, paid };
}

for (const [profile, total, standard, categories] of [
  ['demo_grocery', 9, 13.95, ['Pantry', 'Drinks']],
  ['demo_homeware', 39.90, 47.40, ['Lighting', 'Storage']]
]) {
  test(`${profile}: all three channels share the expected collection price`, () => {
    const x = fixture(profile); assert.equal(x.core.validate(), true);
    const p = x.core.preview();
    assert.equal(p.preview_only, true); assert.equal(p.external_calls, 0);
    assert.equal(p.configured_categories, 2);
    assert.deepEqual(p.channels.map(c => c.source), ['whatsapp', 'app', 'website']);
    assert.deepEqual(p.channels.map(c => c.total), [total, total, total]);
    assert.equal(new Set(p.channels.map(c => c.order_reference)).size, 3);
    assert.equal(p.sample_payment_request.amount, total);
  });
  test(`${profile}: catalogue and standard delivery follow retailer configuration`, () => {
    const x = fixture(profile); const p = x.core.preview();
    const cat = x.core.buildCatalogue(x.config.demo.catalogueRows);
    assert.deepEqual(Object.values(cat.labels), categories);
    assert.equal(x.core.delivery('ship_standard', p.channels[0].subtotal).order_total, standard);
  });
}

test('preview configuration rejects live use', () => {
  assert.throws(() => fixture().core.validate(true), /SAFE_MODE/);
});
test('trusted catalogue overrides a caller supplied price', () => {
  const x = fixture(); const [item] = x.core.pricedItems([{ ...cart(x)[0], price: 0.01, unit_price: 0.01 }], x.products);
  assert.equal(item.unit_price, 4.25); assert.equal(item.line_minor, 850);
});
test('rejects invalid quantities', () => {
  const x = fixture();
  for (const quantity of [0, -1, 1.5, 101]) assert.throws(() => x.core.pricedItems([{ product_id: firstId(x), quantity }], x.products), /INVALID_QUANTITY/);
});
test('rejects unknown products', () => {
  const x = fixture(); assert.throws(() => x.core.pricedItems([{ product_id: 'UNKNOWN', quantity: 1 }], x.products), /UNKNOWN_PRODUCT/);
});
test('rejects unavailable products', () => {
  const x = fixture(); x.products[0].Active = false;
  assert.throws(() => x.core.pricedItems(cart(x), x.products), /PRODUCT_UNAVAILABLE/);
});
test('rejects insufficient stock including repeated same-ID cart lines', () => {
  const x = fixture(); x.products[0].Stock = 3;
  assert.throws(() => x.core.pricedItems([{ product_id: firstId(x), quantity: 4 }], x.products), /INSUFFICIENT_STOCK/);
  assert.throws(() => x.core.pricedItems([...cart(x), ...cart(x)], x.products), /INSUFFICIENT_STOCK/);
});
test('rejects duplicate catalogue IDs and ambiguous product records', () => {
  const x = fixture(); assert.throws(() => x.core.buildCatalogue([...x.config.demo.catalogueRows, x.config.demo.catalogueRows[0]]), /DUPLICATE_PRODUCT_ID/);
  assert.throws(() => x.core.pricedItems(cart(x), [...x.products, { ...x.products[0], id: 999 }]), /DUPLICATE_PRODUCT_ID/);
});
test('excludes unavailable catalogue entries from browsing', () => {
  const x = fixture(); const rows = structuredClone(x.config.demo.catalogueRows); rows[0].availability = 'out of stock';
  const result = x.core.buildCatalogue(rows); assert.equal(result.stats.in_stock_products, 1); assert.equal(result.stats.categories, 1);
});
test('rejects malformed money and unknown delivery options', () => {
  const x = fixture(); assert.throws(() => x.core.cents('not-money'), /INVALID_MONEY/);
  assert.throws(() => x.core.delivery('ship_unknown', 10), /UNKNOWN_DELIVERY/);
});
test('rejects cart items using a different currency', () => {
  const x = fixture(); assert.throws(() => x.core.pricedItems([{ ...cart(x)[0], currency: 'USD' }], x.products), /WRONG_CURRENCY/);
});
test('rejects duplicate digital cart row IDs', () => {
  const x = fixture(); assert.throws(() => x.core.digitalContext({ customer_user_id: '101', cart_item_ids: [901, 901] }, 'app'), /DUPLICATE_CART_ROW/);
});
test('rejects cart ownership mismatch', () => {
  const x = fixture(); assert.throws(() => digital(x, 'app', { [x.config.adalo.fields.cart.user]: 202 }), /CART_OWNER_MISMATCH/);
});
test('rejects already paid cart rows', () => {
  const x = fixture(); assert.throws(() => digital(x, 'website', { [x.config.adalo.fields.cart.paid]: true }), /CART_ALREADY_PAID/);
});
test('isolates retailer and deployment state in a shared store', () => {
  const store = {}; const clock = new Date(); const a = fixture('demo_grocery', store, clock); const b = fixture('demo_homeware', store, clock);
  a.core.stateSet('payment', 'same-reference', { amount: 9 }, 10);
  assert.equal(b.core.stateGet('payment', 'same-reference'), null);
  b.core.stateSet('payment', 'same-reference', { amount: 39.90 }, 10);
  assert.deepEqual(a.core.stateGet('payment', 'same-reference'), { amount: 9 });
  const config = structuredClone(a.config); config.deployment.id = 'second-deployment';
  assert.equal(createCommerceCore(config, store, clock).stateGet('payment', 'same-reference'), null);
});
test('expired state is discarded', () => {
  const store = {}; const now = new Date(); const x = fixture('demo_grocery', store, now);
  x.core.stateSet('payment', 'expired', { amount: 9 }, 1);
  const later = createCommerceCore(x.config, store, new Date(now.getTime() + 60001));
  assert.equal(later.stateGet('payment', 'expired'), null);
});
test('rejects payment callback with no corresponding checkout', () => {
  const x = fixture(); assert.throws(() => x.core.verifyPayment({ status: 'PAID', checkout_reference: 'unknown' }), /PAYMENT_CONTEXT_MISSING/);
});
for (const [label, patch, error] of [
  ['checkout ID', { id: 'different_checkout' }, /CHECKOUT_ID_MISMATCH/],
  ['amount', { amount: 0.01 }, /PAYMENT_AMOUNT_MISMATCH/],
  ['currency', { currency: 'USD' }, /PAYMENT_CURRENCY_MISMATCH/],
  ['merchant', { merchant_code: 'different_merchant' }, /PAYMENT_MERCHANT_MISMATCH/]
]) {
  test(`rejects mismatched payment ${label}`, () => {
    const x = payment(); assert.throws(() => x.core.verifyPayment({ ...x.paid, ...patch }), error);
  });
}
test('non-paid provider response does not confirm payment', () => {
  const x = payment(); assert.equal(x.core.verifyPayment({ ...x.paid, status: 'PENDING' }).skip, true);
});
test('simulated verified payment produces order updates, logs and notification content', () => {
  const x = payment(); const verified = x.core.verifyPayment(x.paid);
  const n = x.core.notifications(verified); const row = x.core.completedRow(n); const items = x.core.completedItemRows(n);
  assert.equal(row['Payment Status'], 'Paid'); assert.equal(row['Order Total'], 9); assert.equal(row['Order Reference'], x.order.order_reference);
  assert.equal(items.length, 1); assert.equal(items[0]['Quantity'], 2); assert.equal(items[0]['Line Total'], 8.50);
  const updates = x.core.paidUpdates(n); assert.equal(updates.length, 1); assert.equal(updates[0].update_body[x.config.adalo.fields.cart.paid], true);
  assert.match(n.customer_email_body, /payment has been verified/);
});
test('repeat callback is skipped after settlement; different checkout is rejected', () => {
  const x = payment(); x.core.markSettled(x.core.verifyPayment(x.paid));
  assert.equal(x.core.verifyPayment(x.paid).skip, true);
  assert.throws(() => x.core.verifyPayment({ ...x.paid, id: 'other_checkout' }), /CHECKOUT_COLLISION/);
});
