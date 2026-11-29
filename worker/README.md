# Gothic Chronicle artwork service — schnell-art-1

No R2 or API token is required for the artwork architecture. SQLite-backed Durable Objects are included on Workers Free. The current experiment at experiments/schnell.js is historical, not the deployment source.

## Deploy to the existing Worker

The frontend is build 1.0.14. The Worker now needs one SQLite Durable Object class and binding; dashboard paste alone does not create the class migration. From a local checkout of this repository:

```sh
cd worker
npm install
npx wrangler login
npx wrangler deploy
```

Select the existing Cloudflare account. The config targets gothic-chronicle-images and declares AI, GOTHIC_ART, the first SQLite migration and ENABLE_LIVE_IMAGES. Verify the deployment target before accepting any CLI prompt. No additional plan change or R2 is needed. Existing account billing and AI limits still apply.

Open https://gothic-chronicle-images.rich-gothic.workers.dev/health and confirm build schnell-art-1, storageBound true, aiBound true, generationEnabled true sceneVariants 23, nurseryArtRevision 2 and librarianEncounter true. Health and debug make no inference calls. Then open the game. If switching back, use the previously deployed Worker version; do not delete the Durable Object namespace if you want to preserve artwork.

## Nursery-only art revision

The nursery has a dedicated descriptive prompt and canonical path /schnell/schnell-art-2/nursery. All other rooms continue to use schnell-art-1. The previous nursery bytes remain in SQLite; they are not deleted. The new nursery uses the same global daily attempt cap and one-attempt-per-scene/day guard. No frontend changes or new migration needed; reload the game to clear its session-level image map after deployment.

## Image budget and behavior

- 15 rooms plus the ghost and butcher encounter variants and four physical transitions (open iron gate, unlocked service door, revealed library passage, open chapel trapdoor): 21 original active identities plus two new librarian states (with and without the open passage), 23 total. Candlelight is rendered locally. All 17 preexisting keys and prompts are unchanged. New artwork is prompt-based, not an edit of the original image, so visual continuity is not guaranteed.
- A single SQLite Durable Object persists the first successful image for each scene, up to 1.8 MB per image. No cache eviction can force regeneration of stored artwork. The existing schnell-art-1 namespace, stored images and reservations remain intact; no new migration is needed for 1.0.6.
- The browser retains in-flight fetches and successful image blobs for the session, even when the player changes rooms. No speculative prefetch or automatic retry loop.
- A synchronous reservation transaction and durable storage sync precede every AI call: at most 24 attempts per UTC day, at most one attempt per canonical scene per day. Failed or interrupted attempts count. Concurrent callers receive 429 rather than starting duplicate inference; revisit later to retrieve a successful stored result. Failed scene attempts may retry next UTC day.
- Only successful persistent artwork is edge cached. Missing storage fails closed. Set ENABLE_LIVE_IMAGES=false to serve stored art only.
- The limit is for this Worker, not an account-wide dollar cap. It does not authenticate callers or constrain unrelated workloads. On a paid account, applicable metered usage can incur charges.
- Original Phoenix and Schnell test builds are not intended for new deployments.

## Librarian encounter

The library now supports the local flag librarian_seen, alone or combined with seal_placed. Existing 21 active scene prompts and keys remain unchanged. The two new variants share the original storage and daily limit. No migration. Deploy the Worker before publishing frontend 1.0.14; the frontend only adds this flag to library image requests.
