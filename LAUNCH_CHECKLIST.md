# Theory Cards launch checklist

Rey decides these before anyone is charged. The lab already runs without them: free cards, song decodes, and the waitlist.

## Before Stripe live mode

- [ ] Create a Stripe account in the legal name that should appear on receipts.
- [ ] Make two prices only: **$4.99 / month** and **$39 / year**. Do not add a free trial.
- [ ] Confirm tax, refund, and cancellation copy with whoever owns the business. Cancellation stays in the Stripe customer portal or receipt. The app does not auto-renew a trial because there is no trial.
- [ ] Put **test** keys in the server environment first (`STRIPE_SECRET_KEY=sk_test_...`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY`). See `.env.example`. Complete one test purchase.
- [ ] Only after that test: create the live prices and set live keys in the host’s secret store, never in git. The current server **refuses `sk_live_` keys** on purpose. Turning live mode on is a code change plus a webhook, not a paste into `.env`.
- [ ] Add a Stripe webhook (`checkout.session.completed`, `customer.subscription.deleted`) before treating Pro as an account. Today Pro is stored in the browser after a confirmed **test** Checkout session. A new phone looks free.

## Product and legal

- [ ] Domain for the landing page (`landing.html`, also served at `/welcome`) and the lab.
- [ ] Privacy policy that covers: waitlist emails in `data/waitlist.json`, local progress, and Stripe if checkout is on. No third-party email tool is wired up.
- [ ] A way to export or delete a waitlist address when someone asks.
- [ ] Decide whether Pro is web-only for the first sale. An App Store build is later: Apple’s rules, a different payment path, and a review of the same free limits.

## Content

- [ ] Read `data/song-decodes.json` before adding songs. New songs are chord patterns or public-domain harmony. No copyrighted lyrics or melodies.
- [ ] Keep the 350-card deck’s corrections. Do not regenerate it from an old source.

## How to try Pro locally

- Leave Stripe blank. The upgrade screen says checkout is coming soon and offers the waitlist.
- On localhost, open `http://localhost:3000/index.html?devPro=1&mode=cards` to unlock Pro in that browser.
- Or set `THEORY_CARDS_DEV_PRO=1` and use “Unlock Pro on this device”. “Use the free plan on this device” puts the limit back.
