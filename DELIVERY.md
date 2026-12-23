# Delivery page

- `delivery.html` is the public landing page; `delivery.html?category=<id>` opens a category with dishes, ingredients, prices and a cart. Cart quantities persist across category navigation within the same browser tab. Checkout sends contact, delivery address, requested time and order details through the existing Telegram proxy. Customer details are not persisted in browser storage.
- `delivery-admin.html` edits the hero, phone, about text, recommended dish IDs and category covers. Category covers can be chosen from the dishes in that category. No data is stored in browser storage. Recommendations are separate from the restaurant's `extras` field.
- The delivery catalogue uses the current `/menu` API, excluding banquet and alcoholic categories; non-alcoholic drinks remain available. The existing restaurant homepage and checkout are unchanged.

## First-time setup

1. Run `delivery-settings.sql` in Supabase SQL Editor. The new table is accessible only by the server-side service role.
2. Deploy the updated `worker.js` to the existing Cloudflare Worker `ffmenuregular`. Keep its existing `SUPABASE_URL` and `SUPABASE_KEY` unchanged. Add a `DELIVERY_SUPABASE_KEY` Worker secret containing a Supabase `sb_secret_...` key (or legacy `service_role` JWT) from the same project. If omitted, settings use `SUPABASE_KEY`, which must then have service-role access. Never put either key in a browser or repository. The settings endpoint accepts both key formats; `/menu` is unchanged.
3. Add a new Cloudflare Worker secret `DELIVERY_ADMIN_TOKEN` with a strong random value (e.g. generate 32 random bytes and encode as hex). Keep the token private. Do not hardcode it in JavaScript or save it in URL parameters.
4. Publish the new static files. Open `delivery-admin.html`, select the dishes and covers and enter the admin token when saving. The public page reads the saved settings on every load. Before the first save there are no recommendations, by design.

The original `/menu` endpoint remains unchanged. If `/delivery-settings` is not deployed, the public page shows the default hero and menu without recommendations, and the admin reports a connection error instead of pretending to save. Use a local or HTTPS image URL for the hero, e.g. `./images/hero-restaurant.jpg`.
