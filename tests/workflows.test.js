const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const read = name => JSON.parse(fs.readFileSync(path.join(root, 'workflows', name), 'utf8'));
const engine = read('Client Independent Engine.json');
const demo = read('Reusability Demo.json');
const profiles = require('../src/retailer_profiles.json');
const find = (w, name) => w.nodes.find(n => n.name === name).parameters.jsCode;
const source = fs.readFileSync(path.join(root, 'src/commerce_core.js'), 'utf8').split('\n\nmodule.exports =')[0].trimEnd();
const hash = crypto.createHash('sha256').update(source).digest('hex');
const execute = (code, items = [], executionId = 'offline', prior = {}) => new Function('$input', '$execution', '$getWorkflowStaticData', '$', code)({ first: () => items[0], all: () => items }, { id: executionId }, () => ({}), name => ({ first: () => prior[name][0], all: () => prior[name] }));

test('all 32 embedded core copies and declared hashes match the standalone source', () => {
  let copies = 0;
  for (const w of [engine, demo]) for (const n of w.nodes) {
    const code = n.parameters.jsCode || '';
    if (!code.includes('// BEGIN SHARED CORE\n')) continue;
    assert.equal(code.split('// BEGIN SHARED CORE\n')[1].split('\n// END SHARED CORE')[0].trimEnd(), source, n.name);
    assert.ok(code.includes(`CORE_SHA256: ${hash}`), n.name);
    copies++;
  }
  assert.equal(copies, 32);
});
test('all exported JavaScript node bodies parse successfully', () => {
  let count = 0;
  for (const w of [engine, demo]) for (const n of w.nodes) if (typeof n.parameters.jsCode === 'string') {
    assert.doesNotThrow(() => new Function(n.parameters.jsCode), n.name); count++;
  }
  assert.equal(count, 47);
});
test('public exports are inactive, unpinned and contain no credential bindings', () => {
  for (const w of [engine, demo]) {
    assert.equal(w.active, false); assert.deepEqual(w.pinData, {}); assert.equal(w.staticData, undefined);
    assert.ok(w.nodes.every(n => !n.credentials));
  }
  assert.equal(engine.nodes.length, 98); assert.equal(demo.nodes.length, 3);
});
test('workflow connection targets all exist', () => {
  for (const w of [engine, demo]) {
    const names = new Set(w.nodes.map(n => n.name));
    for (const [name, types] of Object.entries(w.connections)) {
      assert.ok(names.has(name));
      for (const outputs of Object.values(types)) for (const output of outputs) for (const edge of output || []) assert.ok(names.has(edge.node), edge.node);
    }
  }
});
for (const [profile, total] of [['demo_grocery', 9], ['demo_homeware', 39.90]]) {
  test(`n8n reusability demo node bodies: ${profile}`, () => {
    const select = find(demo, 'Choose Demo Retailer').replace(/const ACTIVE_PROFILE = "[^"]+";/, `const ACTIVE_PROFILE = "${profile}";`);
    const items = execute(select); assert.deepEqual(items[0].json.config, profiles[profile]);
    const result = execute(find(demo, 'Run Shared Commerce Core'), items)[0].json;
    assert.equal(result.core_sha256, hash); assert.equal(result.external_calls, 0);
    assert.deepEqual(result.channels.map(c => c.total), [total, total, total]);
  });
}
test('engine manual preview path runs with synthetic n8n inputs', () => {
  const entry = execute(find(engine, 'Preview Entry'));
  const config = execute(find(engine, 'Client Configuration'), entry);
  assert.deepEqual(config[0].json.config, profiles.demo_grocery);
  const validated = execute(find(engine, 'Validate Configuration and Entry'), config, 'offline', { 'Client Configuration': config });
  const result = execute(find(engine, 'Configuration Preview'), validated, 'offline', { 'Client Configuration': config })[0].json;
  assert.equal(result.core_sha256, hash); assert.equal(result.preview_only, true); assert.equal(result.external_calls, 0);
  assert.deepEqual(result.channels.map(c => c.total), [9, 9, 9]);
});
test('five engine demo webhook paths match the default configuration', () => {
  const p = profiles.demo_grocery.deployment.paths;
  const mapping = { 'Website Checkout Webhook': p.websiteCheckout, 'App Checkout Webhook': p.appCheckout, 'Website Welcome Webhook': p.websiteWelcome, 'App Welcome Webhook': p.appWelcome, 'SumUp Webhook': p.payment };
  for (const [name, expected] of Object.entries(mapping)) assert.equal(engine.nodes.find(n => n.name === name).parameters.path, expected);
});
