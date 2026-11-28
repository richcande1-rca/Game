# Gothic Chronicle Image Worker — 1.1.0

Canonical source: the Game repository, worker/ directory. The separate legacy repository is not updated.

## One-time Cloudflare setup

1. Enable R2 only if you accept its usage-based billing terms; Standard storage has a free allocation, not an unlimited free plan. Create a private Standard bucket named `gothic-chronicle-art`. Do not set an expiration lifecycle on `art/` or current quota keys.
2. Bind the bucket to the existing `gothic-chronicle-images` Worker as `SCENE_ART`. Keep the existing AI binding named `AI`.
3. Deploy **worker/src/index.js** to that same Worker. The checked-in Wrangler config declares both bindings and defaults `ENABLE_LIVE_IMAGES` to `false`. For CLI deployment from this directory, run `npm install`, then `npx wrangler deploy`. For dashboard deployment, configure bindings and variables in the dashboard and paste the source.
4. Check `/health` for build 1.1.0, storageBound and aiBound. Debug requests to `/image?room=gate&debug=1` do not consume AI.
5. To populate missing artwork automatically, set `ENABLE_LIVE_IMAGES` to the literal text `true` after verifying available account AI quota. Do not redeploy the legacy Worker. The checked-in config resets generation to false on CLI deployment; explicitly opt in after each deploy if needed.

Existing browser client 1.0.3 remains compatible. No frontend update required for this deployment. Old cached browser images may persist until refreshed.

## Persistence and limits

- 34 allowed scene identities (15 rooms × two lighting states, plus ghost/butcher variants). The first valid image saved at each R2 key wins. Stored scenes are never overwritten by gameplay.
- Only new /scene/v1/ URLs may be cached by the new Worker; they correspond to images actually stored in R2. Old canonical v42 edge images are imported opportunistically without inference. Old caches are not guaranteed to exist.
- At most two AI attempts per UTC day across all Worker instances sharing the bucket, with a per-scene daily reservation. Attempts consume the slot even if AI or storage fails. Conditional writes prevent duplicate reservations. After a quota miss or failed generation, retry on a later UTC day; already-stored art remains available.
- This is a request cap for this Worker, not an account-wide neuron guarantee. Generation is fixed to Phoenix 1024x1024, 25 steps. R2 reads/writes and other AI applications have separate usage. Do not delete the day's reservation keys.
- Storage is shared by all players. A cold bucket needs to be populated over multiple days unless existing edge artwork can be rescued. Missing art returns a non-cacheable error and the client remains playable.
- Lighting and character variants are independently generated and may have different compositions. A future layered renderer can replace those variants with a fixed background and local overlays.
- No live Cloudflare operations or account configuration performed by this repository change.
