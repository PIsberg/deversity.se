/* Tests for the commercialSales flag in assets/flags.js. Runs the real checkout
   scripts against a fake document and a fake Paddle.

   Hiding a Buy button with CSS is not the same as not selling: the checkout code
   would still be listening. The rule under test is that with the flag off, or with
   flags.js missing altogether, no script starts Paddle or opens a checkout, and that
   turning it on brings the checkout back on every product page.

   tools/check-pages.py covers the other half, that the markup is marked to be hidden.

   Usage: node tools/test-sales-flag.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8').replace(/\r\n/g, '\n');

// The shipped value is not asserted, so that flipping the flag stays a one-line change.
const FLAG = /commercialSales: (true|false)/;
const flags = (on) => {
  const source = read('assets/flags.js');
  assert.match(source, FLAG);
  return source.replace(FLAG, 'commercialSales: ' + on);
};

// The last inline script on pricing.html is its checkout code.
const inline = [...read('pricing.html').matchAll(/<script>\n([\s\S]*?)<\/script>/g)].pop()[1];
const PAGES = {
  'pricing.html': inline,
  'llmfw/app.js': read('llmfw/app.js'),
  'llm-light/app.js': read('llm-light/app.js'),
};

// Loads one page's checkout code and clicks its first Buy button.
function visit(source, flagSource) {
  const calls = [];
  const clicks = [];
  const attrs = { 'data-tier-key': 't1', 'data-price-id': 'pri_test', 'data-tier': '1 to 9 developers' };
  const button = {
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    parentNode: { replaceChild() { calls.push('email link'); } },
    closest: () => button,
  };
  const classes = new Set();
  const ctx = {
    document: {
      documentElement: { classList: { add: (c) => classes.add(c) } },
      getElementById: () => null,
      createElement: () => ({}),
      querySelectorAll: (sel) => (/^button\.buy(\[data-tier-key\])?$/.test(sel) ? [button] : []),
      addEventListener: (type, fn) => (type === 'DOMContentLoaded' ? fn() : clicks.push(fn)),
    },
    showTierPrices: () => calls.push('prices'),
    Paddle: {
      Initialize: () => calls.push('initialize'),
      Checkout: { open: () => calls.push('checkout') },
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  if (flagSource) vm.runInContext(flagSource, ctx);
  // Configure every price, so a page cannot pass just because it has nothing to sell yet.
  vm.runInContext(source.replace(/pri_UNSET/g, 'pri_test'), ctx);
  clicks.forEach((fn) => fn({ target: button }));
  return { calls, classes };
}

const tests = {};
for (const [name, source] of Object.entries(PAGES)) {
  tests[name + ': flag off, nothing is sold'] = () => {
    const { calls, classes } = visit(source, flags(false));
    assert.deepStrictEqual(calls, []);
    assert.ok(!classes.has('sales-on'));
  };
  tests[name + ': flags.js did not load, nothing is sold'] = () => {
    assert.deepStrictEqual(visit(source, null).calls, []);
  };
  tests[name + ': flag on, the Buy button opens a checkout'] = () => {
    const { calls, classes } = visit(source, flags(true));
    assert.deepStrictEqual(calls, ['initialize', 'prices', 'checkout']);
    assert.ok(classes.has('sales-on'));
  };
}

// What the homepage mascot can say, evaluated from its source.
function mascotLines(flagSource) {
  const table = /\n  const QUIPS = (\{\n[\s\S]*?\n  \});/.exec(read('assets/mascot.js'));
  assert.ok(table, 'no QUIPS table in assets/mascot.js');
  const ctx = { document: { documentElement: { classList: { add() {} } } }, NAME: 'x' };
  ctx.window = ctx;
  vm.createContext(ctx);
  if (flagSource) vm.runInContext(flagSource, ctx);
  return JSON.stringify(vm.runInContext('(' + table[1] + ')', ctx));
}
tests['mascot: advertises the licence only while it is on sale'] = () => {
  assert.doesNotMatch(mascotLines(flags(false)), /band you buy/);
  assert.doesNotMatch(mascotLines(null), /band you buy/);
  assert.match(mascotLines(flags(true)), /band you buy/);
};

let failed = 0;
for (const [name, run] of Object.entries(tests)) {
  try {
    run();
    console.log('ok   ' + name);
  } catch (error) {
    failed++;
    console.log('FAIL ' + name + '\n     ' + error.message.replace(/\n/g, '\n     '));
  }
}
console.log('\n' + Object.keys(tests).length + ' test(s), ' + failed + ' failed');
process.exit(failed ? 1 : 0);
