# Worker Contract

Gothic Chronicle uses a static frontend plus a Cloudflare Worker image service.

## Frontend

The frontend lives at the repo root and is served by GitHub Pages.

## Worker

The Worker source lives in `worker/` and deploys separately through Wrangler.

## Main image endpoint

```text
GET /image?room=<room>&state=<state>&seed=<seed>&v=<version>&t=<cachebuster>
```

The Worker redirects to a deterministic cached image URL under:

```text
/api/image/<imageId>.jpg
```

## Important query params

- `room`: room/scene name from the game
- `state`: serialized game flags and milestones
- `seed`: deterministic seed input
- `v`: prompt/cache version
- `t`: optional frontend cache-busting value

## Response behavior

- `/health` returns JSON status.
- `/image` validates the room and redirects to `/api/image/<imageId>.jpg`.
- `/api/image/<imageId>.jpg` returns `image/jpeg` when generation succeeds.
- `debug=1` returns the generated prompt/debug JSON instead of an image.

## Coupling notes

The frontend and Worker must stay in sync on room names, state flags, milestones, prompt versioning, and expected image URL params.

## Build 1.0.1 baseline cleanup

- The frontend sends only visual state. The Worker owns prompt version 43 and canonicalizes room, seed and state to 34 possible scene variants. Arbitrary room names are rejected. Legacy image URLs redirect to canonical URLs.
- `/health` reports build and prompt versions and generation status. Debug requests never call AI.
- Cache misses return 503 unless the operator sets `ENABLE_LIVE_IMAGES=true` and configures the AI binding. Do not enable it publicly until a durable global quota/rate limit is in place. Concurrent generation deduplication needs a durable coordinator; edge caches are not permanent storage.
- `POST /api/generate` returns 410 (unused legacy stub). Existing frontend uses GET only.
- This changes cache identity; old images are not guaranteed to remain cached. Confirm production deployment source and prepare persistent fallback artwork before switching the live Worker.
