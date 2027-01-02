# Partner-listing portal (agents post, owner approves)

Built 2027-01-02. **Not deployed, not linked from the site.** Merging this PR does not publish the API; the
pages show "no listings" until the Worker exists.

- `portal/worker/` Cloudflare Worker (D1 + R2). Free plan is enough to start.
- `agents/index.html` the phone app for agents (EN / ქართული / RU). `agents/admin.html` owner's review screen.
- `partners.html` public listing page (no agency name, no phone, no fee).

## Deploy (owner OK first)
```
cd portal/worker
npx wrangler d1 create kyohei-partners          # put database_id into wrangler.toml
npx wrangler d1 execute kyohei-partners --remote --file=schema.sql
npx wrangler r2 bucket create kyohei-partner-photos
npx wrangler secret put ADMIN_KEY               # long random passphrase
npx wrangler deploy
```
Then set `window.PARTNER_API` (or replace `REPLACE` in the three pages) with the Worker URL.

## Rules built in
30% of the agent's commission (`FEE_PERCENT`), 90-day protection, consent time + terms version saved,
cadastral code required, >=6 photos, owner-permission tick, nationality/ethnicity/religion refusal words flagged
(listing cannot go live until fixed), no agent name/phone/fee on public pages, 10 posts/day/agent.
Closing report -> owner checks the Public Registry extract (13 GEL online) -> invoice.

## Not done / unverified
Georgian and Russian text is machine-written: a native speaker must check it. Terms wording needs a lawyer.
Phone numbers are not verified by SMS (owner approves by WhatsApp). No rate limit on sign-up beyond Cloudflare's.
