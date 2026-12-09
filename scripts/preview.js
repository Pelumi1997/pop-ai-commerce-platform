const { createCommerceCore } = require('../src/commerce_core');
const profiles = require('../src/retailer_profiles.json');

console.log('POP A.I COMMERCE PLATFORM | OFFLINE PREVIEW');
console.log('Fictional retailer configurations; no live payments or messages.');
for (const [name, config] of Object.entries(profiles)) {
  const engine = createCommerceCore(config, {}, new Date(), name);
  engine.validate();
  const result = engine.preview();
  console.log(`\n${result.business_name} (${name})`);
  console.log(`Catalogue categories: ${result.configured_categories}`);
  for (const channel of result.channels) {
    const items = channel.items.map(item => `${item.product_name} x${item.quantity}`).join(', ');
    console.log(`${channel.source.padEnd(9)} ${channel.currency} ${channel.total.toFixed(2)} | ${items}`);
  }
  const standard = engine.delivery('ship_standard', result.channels[0].subtotal);
  console.log(`Standard delivery total: ${result.channels[0].currency} ${standard.order_total.toFixed(2)}`);
  console.log(`External API calls: ${result.external_calls}`);
}
