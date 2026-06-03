# Site Sales Platform

This directory contains a static, client-facing sales platform for the Backcountry Cookbook launch.

## Preview locally

Use a local web server so the JSON data files can load correctly:

```bash
npm run site:preview
```

Then open the served URL (default: `http://127.0.0.1:4173`).

## Data locations

- Product offers: `/tmp/workspace/VidiVici98/Backcountry-Cookbook/site/data/products.json`
- Funnel messaging: `/tmp/workspace/VidiVici98/Backcountry-Cookbook/site/data/funnel.json`
- Preview reader pages: `/tmp/workspace/VidiVici98/Backcountry-Cookbook/site/data/preview-pages.json`

## Stripe placeholder IDs

Put future Stripe placeholder values in `site/data/products.json` using each product's `stripe_price_id` field.

Buttons already expose:

- `data-product-id`
- `data-stripe-price-id`
- `data-checkout-mode`

The current `startCheckout(productId)` function in `site/app.js` only logs intent and shows a “Checkout coming soon” message.

## Preview page assets

Place preview images in:

- `/tmp/workspace/VidiVici98/Backcountry-Cookbook/site/assets/preview/`

Update `site/data/preview-pages.json` to reference those files.

## What still needs to be connected later

- Stripe checkout and payment confirmation flow
- Email provider / CRM integration
- Analytics and conversion tracking
- Hosting and production domain wiring
- Downloadable file delivery after purchase
- Full browser-based web reader experience

## Helpful scripts

```bash
npm run site:validate
npm run site:build
```

- `site:validate` checks that the site files and JSON data stay structurally valid.
- `site:build` copies the static site into `dist/site` for deployment packaging.
