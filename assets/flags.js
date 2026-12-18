/* Feature flags for the whole site. Every page loads this in <head>, before anything
   is drawn. Vanilla JS, no build step.

   commercialSales: whether the site sells commercial licences for the products under
   PolyForm Noncommercial (async-test-lib, llm-fw, llm-light). Set it to true to sell.

   While it is false:
     * markup with data-sales="on" (prices, Buy buttons, licence email links, links to
       the pricing page) is hidden, and data-sales="off" markup, which says licences
       are not on sale, is shown instead. The rules are in assets/site.css.
     * the checkout code in pricing.html, llmfw/app.js and llm-light/app.js stops
       before it starts Paddle, so there is no checkout behind the hidden buttons.

   Sales stay off if this file fails to load, or with JavaScript disabled.
   tools/check-pages.py fails on purchase markup without data-sales, and
   tools/test-sales-flag.js runs the checkout code with the flag both ways. */
window.SITE_FLAGS = {
  commercialSales: false
};

if (window.SITE_FLAGS.commercialSales) document.documentElement.classList.add('sales-on');
