# Gothic Chronicle artwork service — schnell-art-1

No R2, billing upgrade, or API token is required. SQLite-backed Durable Objects are included on Workers Free. The current experiment at experiments/schnell.js is historical, not the deployment source.

## Deploy to the existing Worker

The frontend is build 1.0.5. The Worker now needs one SQLite Durable Object class and binding; dashboard paste alone does not create the class migration. From a local checkout of this repository:

```sh
cd worker
npm install
npx wrangler login
npx wrangler deploy
```

Select the existing Cloudflare account. The config targets gothic-chronicle-images and declares AI, GOTHIC_ART, the first SQLite migration and ENABLE_LIVE_IMAGES. Verify the deployment target before accepting any CLI prompt. Do not upgrade the account or enable R2. The free-plan AI quota still applies; this deployment does not reset it.

Open https://gothic-chronicle-images.rich-gothic.workers.dev/health and confirm build schnell-art-1, storageBound true, aiBound true, generationEnabled true. Health and debug make no inference calls. Then open the game. If switching back, use the previously deployed Worker version; do not delete the Durable Object namespace if you want to preserve artwork.

## Image budget and behavior

- 15 rooms plus the ghost and butcher scene variants: 17 total. Candlelight is rendered locally; original non-candle prompts are unchanged.
- A single SQLite Durable Object persists the first successful image for each scene, up to 1.8 MB per image. No cache eviction can force regeneration of stored artwork. Existing legacy edge art is not imported; the new namespace starts empty.
- The browser retains in-flight fetches and successful image blobs for the session, even when the player changes rooms. No speculative prefetch or automatic retry loop.
- A synchronous reservation transaction and durable storage sync precede every AI call: at most 24 attempts per UTC day, at most one attempt per canonical scene per day. Failed or interrupted attempts count. Concurrent callers receive 429 rather than starting duplicate inference; revisit later to retrieve a successful stored result. Failed scene attempts may retry next UTC day.
- Only successful persistent artwork is edge cached. Missing storage fails closed. Set ENABLE_LIVE_IMAGES=false to serve stored art only.
- The limit is for this Worker, not an account-wide dollar cap. It does not authenticate callers or constrain unrelated workloads. Remain on the free plan if zero charges are required.
- Original Phoenix and Schnell test builds are not intended for new deployments.
