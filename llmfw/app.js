/* Vanilla JavaScript for the llm-fw page. No build step, no dependencies. */

// ============================================================================
// Paddle configuration. Used only while commercialSales is true in assets/flags.js
// ============================================================================
//
// Fill these in from the Paddle dashboard (Catalog → Products → Prices) and the
// buy buttons become a real checkout. Until then every button degrades to a
// mailto: link, so the page is safe to publish before the products exist —
// visitors get a working way to buy, just a manual one.
//
// TOKEN is a client-side token (`live_...` / `test_...`). It is public by
// design and safe to commit; the secret API key is a different credential and
// must never appear here.
//
// To also accept PayPal: Paddle dashboard → Checkout → Payment methods → enable
// PayPal. It then appears inside the same overlay. Nothing here changes.
const PADDLE = {
  token: 'live_b240a77b002cdcfbfb7907b4783',
  // The yearly "each further 200 developers" price. Bands from 400 up check out as
  // the t4 price once plus this one `addons` times. While it is _UNSET those bands
  // show their list price and offer email instead of Buy.
  addonPriceId: 'pri_UNSET',
  tiers: {
    t1: { priceId: 'pri_01kzpbz70xs8dg50tbqg84307j', label: '1 to 9 developers' },
    t2: { priceId: 'pri_01kzpcawwhnvcq1n1h572fkams', label: '10 to 49 developers' },
    t3: { priceId: 'pri_01kzpcdd2vvy853nws9np4040j', label: '50 to 199 developers' },
    t4: { priceId: 'pri_01kzpcfr5hdy0v3hm1x80wcfj0', label: '200 to 399 developers' },
    t5: { priceId: 'pri_01kzpcfr5hdy0v3hm1x80wcfj0', addons: 1, label: '400 to 599 developers' },
    t6: { priceId: 'pri_01kzpcfr5hdy0v3hm1x80wcfj0', addons: 2, label: '600 to 799 developers' },
    t7: { priceId: 'pri_01kzpcfr5hdy0v3hm1x80wcfj0', addons: 3, label: '800 to 999 developers' },
  },
};

const SUPPORT_EMAIL = 'peter.isberg@deversity.se';
const isConfigured = (value) => typeof value === 'string' && !value.endsWith('_UNSET');
// A band sold with add-ons cannot be bought until the add-on price exists too.
const isOnSale = (tier) => Boolean(tier) && isConfigured(tier.priceId)
  && (!tier.addons || isConfigured(PADDLE.addonPriceId));

document.addEventListener('DOMContentLoaded', () => {

  // ==========================================
  // 1. Dashboard showcase tab switcher
  // ==========================================
  const tabButtons = document.querySelectorAll('.showcase-tabs .tab-btn');
  const showcaseImage = document.getElementById('showcase-image');
  const viewerDescription = document.getElementById('viewer-description');

  if (tabButtons.length && showcaseImage && viewerDescription) {
    tabButtons.forEach(button => {
      button.addEventListener('click', () => {
        tabButtons.forEach(btn => btn.classList.remove('active'));
        button.classList.add('active');

        const imgSrc = button.getAttribute('data-img');
        const descText = button.getAttribute('data-desc');

        showcaseImage.style.opacity = '0';
        setTimeout(() => {
          showcaseImage.src = imgSrc;
          viewerDescription.textContent = descText;
          showcaseImage.style.opacity = '1';
        }, 150);
      });
    });
  }

  // ==========================================
  // 2. Commercial licence checkout (Paddle)
  // ==========================================
  // Commercial sales are off unless assets/flags.js says otherwise.
  if (!window.SITE_FLAGS?.commercialSales) return;

  const status = document.getElementById('checkout-status');
  const buyButtons = Array.from(document.querySelectorAll('button.buy[data-tier-key]'));

  function say(message) {
    if (!status) return;
    status.textContent = message;
    status.hidden = false;
  }

  // Replace a buy button with a mailto: link. Used both when Paddle is
  // unavailable and when a tier has no price ID yet — in either case the visitor
  // still gets a route to buying, instead of a button that does nothing.
  function degradeToEmail(button) {
    const link = document.createElement('a');
    link.className = 'buy buy-link';
    link.textContent = 'Email';
    link.href = 'mailto:' + SUPPORT_EMAIL + '?subject=' +
      encodeURIComponent('llm-fw licence: ' + button.getAttribute('data-tier'));
    button.parentNode.replaceChild(link, button);
  }

  const unconfigured = buyButtons.filter(
    button => !isOnSale(PADDLE.tiers[button.getAttribute('data-tier-key')])
  );

  // Paddle's script is loaded from their CDN without Subresource Integrity on
  // purpose: Paddle ships updates to paddle.js at that same URL, so a pinned
  // hash would start failing on their next release. The failure mode is
  // contained — if the script does not load, window.Paddle is absent and every
  // button here becomes an email link rather than a dead control.
  if (!isConfigured(PADDLE.token) || unconfigured.length === buyButtons.length) {
    buyButtons.forEach(degradeToEmail);
  } else if (!window.Paddle) {
    buyButtons.forEach(degradeToEmail);
    say('Card checkout could not load — the buttons above will email us instead.');
  } else {
    unconfigured.forEach(degradeToEmail);
    initPaddle();
  }

  function initPaddle() {
    // Sandbox client tokens start with test_, live ones with live_. Deriving
    // the environment from the token rather than a separate flag makes the two
    // impossible to mismatch: a sandbox token cannot be pointed at the live
    // catalogue, and a live token cannot be left talking to sandbox after a
    // test run.
    if (PADDLE.token.startsWith('test_') && Paddle.Environment) {
      Paddle.Environment.set('sandbox');
    }
    Paddle.Initialize({ token: PADDLE.token });

    // Show Paddle's localized prices where it can detect the visitor's country;
    // see assets/tier-prices.js.
    showTierPrices(Array.from(document.querySelectorAll('.price[data-tier-key]'))
      .map(cell => ({ cell, tier: PADDLE.tiers[cell.getAttribute('data-tier-key')] }))
      .filter(entry => isOnSale(entry.tier))
      .map(({ cell, tier }) => ({ cell, priceId: tier.priceId, addons: tier.addons || 0 })),
    PADDLE.addonPriceId);

    document.addEventListener('click', event => {
      const button = event.target.closest('button.buy[data-tier-key]');
      if (!button) return;

      const tier = PADDLE.tiers[button.getAttribute('data-tier-key')];
      if (!isOnSale(tier)) return;

      const items = [{ priceId: tier.priceId, quantity: 1 }];
      if (tier.addons) items.push({ priceId: PADDLE.addonPriceId, quantity: tier.addons });

      try {
        Paddle.Checkout.open({
          items,
          settings: {
            displayMode: 'overlay',
            theme: 'dark',
            successUrl: 'https://deversity.se/llmfw/',
          },
        });
      } catch {
        say('Checkout could not be opened. Email ' + SUPPORT_EMAIL + ' and we will invoice you directly.');
      }
    });
  }

});
