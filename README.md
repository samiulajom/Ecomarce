# DeshiHaat

DeshiHaat is a Bangladeshi pantry store with a React and TypeScript storefront, a staff dashboard, and a Supabase backend. Prices are in Bangladeshi taka.

## Run the storefront

Use Node.js 24 or newer.

```text
npm ci
npm run dev
```

Without Supabase configuration, the store opens in preview mode with 35 products, 12 categories, five brands, five banners, sample reviews, local wishlists and carts, and checkout estimates. Account access, order placement and admin actions require Supabase.

## Run the full stack locally

1. Install the [Supabase CLI and a Docker-compatible container runtime](https://supabase.com/docs/guides/local-development).
2. Run `supabase start` from this directory. The local setup applies the migrations and demo seed. On an existing local stack, `supabase db reset` rebuilds the local database and clears its current data.
3. Copy [.env.example](.env.example) to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the local CLI output. Use the public anon or publishable key. Set `VITE_SITE_URL=http://localhost:5173`.
4. Run `npm run dev` and open the returned address. Open Supabase's local mail viewer using the URL printed by the CLI to inspect verification and reset emails.

The development seed creates 10 customers, 20 orders, 20 reviews and five coupons. Fixture accounts start with randomly generated passwords. Use the Forgot password page and the local Supabase mail viewer to set a password for a fixture account.

| Local account | Email |
| --- | --- |
| Customer | `customer1@deshihaat.test` |
| Administrator | `admin@deshihaat.test` |
| Manager | `manager@deshihaat.test` |

`WELCOME10` gives 10% off eligible orders of ৳500 or more, capped at ৳200. Sign in as staff and open `/admin` to manage the store.

## Deploy with Supabase

1. Create or link a Supabase project and apply [the migrations](supabase/migrations) with `supabase db push`. The local seed contains fixture logins and belongs on development projects. Run `node scripts/seed.mjs` to regenerate it after changing the fixture catalog.
2. Set the production Supabase Auth Site URL, allowlist `/auth/callback` and `/reset-password` on that origin, and configure SMTP for verification and reset emails.
3. Create the initial staff account through Supabase Auth and promote it from the Supabase SQL editor. Substitute the user's UUID from the Auth dashboard.

   ```sql
   update public.roles
   set role = 'ADMIN'
   where user_id = '<AUTH_USER_UUID>';
   ```

4. Set the frontend environment variables. `VITE_SITE_URL` is the canonical HTTPS storefront origin. `VITE_CONTACT_EMAIL` is optional. Run `npm run build` and deploy `dist/` to a host that serves existing files first and falls back to `index.html` for client-side routes. The build generates canonical metadata, social previews, robots rules and a sitemap from the published catalog. Rebuild after catalog changes to refresh the static metadata and sitemap.
5. Sign in as staff to populate the catalog and upload imagery. Configure delivery fees, estimates, storefront announcements and banners in the admin dashboard.

Customers have access to their own records. Managers can operate the store. Administrators can also edit storefront settings, change customer status, and reconcile refunds or flagged payments.

## Payments

Cash on delivery is enabled by default. bKash, Nagad and other online methods use the SSLCOMMERZ hosted payment page. Enable channels only after validating that the merchant account exposes them in sandbox and production. [SSLCOMMERZ integration documentation](https://developer.sslcommerz.com/doc/v4/)

Deploy the `payments` Edge Function and store the following values as Supabase function secrets.

- `SITE_URL` is the HTTPS frontend origin.
- `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD` come from the merchant account.
- `SSLCOMMERZ_LIVE` selects production when set to `true`. Sandbox is the default.
- `SSLCOMMERZ_BKASH_CHANNEL` and `SSLCOMMERZ_NAGAD_CHANNEL` override channel IDs if the merchant account uses different identifiers.
- `PAYMENT_CALLBACK_URL` overrides the public base function URL when the built-in Supabase URL is unreachable by the gateway, such as tunnel-based sandbox testing.
- `PAYMENT_CRON_SECRET` authenticates a scheduled `POST` to the function's `/expire` route. Send it as a bearer token and schedule it every 10 minutes to release stock on unpaid online orders after two hours.

The function uses Supabase's injected service credentials, verifies gateway notices server-side, checks the order reference and amount, and handles retries without confirming the same order twice. Confirmed gateway payments flagged for risk are held for an administrator. Refunds are issued in the merchant portal or reconciled through cash operations and then recorded in DeshiHaat. The gateway adapter and reconciliation RPC provide the entry points for a future Stripe integration.

## Verification

```text
npm test
npm run test:db
npx playwright install chromium
npm run build
npm run test:browser
```

Database tests run every migration on PostgreSQL via PGlite. They cover role isolation, admin CRUD, checkout pricing, coupon limits, guest cart merging, idempotency, inventory transitions, verified reviews, payment reconciliation and fixture replay. Browser tests exercise the preview build at the requested viewports. Verify Auth email delivery, actual Storage uploads, and payment callbacks against the configured Supabase and merchant environments before launch.

Original grocery images are in [public/images](public/images). They were created with the built-in image generator using a forest-green Bangladeshi pantry still life and a 4-by-4 contact sheet of individually styled grocery photographs.


<details>
<summary>Image generation prompts</summary>

**Storefront hero**

> Photorealistic original grocery ecommerce marketing hero, panoramic 3:1 composition. Full bleed deep forest green studio walls and green matte table, subtle natural light shadows. Left 50% very dark plain forest green negative space, all groceries located on right: handsome round honey jar with kraft label and black lid, a tall golden mustard oil bottle, a sack of rice, a ceramic bowl stacked with glossy dates, scattered walnuts and cardamom, touches of natural linen and elegant green leaves. Authentic Bangladeshi pantry, premium artisan food campaign, sumptuous detail and moody daylight, no banner text or overlays, no watermarks.

**Catalog photographs**

> Square strictly aligned 4 by 4 contact sheet of sixteen separate premium organic Bangladeshi grocery product photographs for DeshiHaat, clean studio backgrounds, absolutely no margins or bars between squares, each square centered isolated subject with comfortable empty space around it, all sixteen cells equal. Photorealistic natural daylight, warm earthy palette, no text or graphic labels. In exact row-major order: row 1 honey jar with honey dipper on sage background, dark Ajwa dates in ceramic bowl on sand, roasted whole cashew nuts in wooden bowl on cream, transparent golden mustard oil bottle on muted pale green. Row 2 turmeric powder with root on terracotta cream, fine rice in bowl on cream, masala black tea in cup and leaves on sage, dried apricots in bowl on beige. Row 3 almonds in bowl on pale warm purple, turmeric-yellow pure ghee in glass jar on cream, pale coconut oil jar and coconut pieces on off-white, Bengal lentils in bowl on sage. Row 4 toasted puffed rice snack in bowl on muted salmon, white chia seeds in ceramic spoon on gray beige, jars of lime pickle and lime on muted green, woven gift hamper of jars and food on pale cream.

</details>

# Ecomarce
