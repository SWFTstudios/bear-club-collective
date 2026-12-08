# The Bear Club & Friends Collective

Landing page for The Bear Club & Friends Collective (bearclubcollective.com), a Core Home brand of figural character tumblers.
A static one-page site in `public/`, served by a Cloudflare Worker (`src/worker.mjs`).

## Deploys

Pushing to `main` deploys automatically through Cloudflare Workers Builds
(Worker name `bear-club-collective`).

## Contact form

The form posts to `/api/inquiry`. The Worker emails each inquiry to `INQUIRY_TO`
(sales@corehome.com) from `INQUIRY_FROM` using the Cloudflare Email Service `send_email`
binding, with Reply-To set to the visitor. Both are set in `wrangler.jsonc`.
If sending isn't available, the page offers the visitor a pre-filled email to sales instead.

### Checking the form without emailing sales

- `/api/health` shows whether the email binding and addresses are set. It sends nothing.
- Test mode: in the Worker's Settings > Variables and Secrets, add `INQUIRY_TEST_TO` (your own
  address) and a secret `INQUIRY_TEST_KEY`. Open the site with `?testkey=` followed by that key,
  and the form sends to `INQUIRY_TEST_TO` with `[TEST]` in the subject instead of going to sales.

## Local development

```
npm install
npm run dev
```
