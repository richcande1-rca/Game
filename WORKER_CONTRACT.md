# Gothic image service contract — Worker 1.1.0

Frontend remains compatible with the original GET /image?room=&state=&seed=&v=&t= interface. The server ignores client seed, version, timestamp, milestones and irrelevant flags. Both /image and the legacy /api/image/<id>.jpg redirect to /scene/v1/<room>/<variant> with no-store. debug=1 returns canonical prompt JSON without inference.

The canonical scene path has 34 allowed combinations. Each maps to private R2 key art/v1/<room>/<variant>. Only a stored object may be returned as an immutable image. Old canonical v42 cache entries can be imported on miss. Unsupported room/variant combinations return errors. POST /api/generate is retired (410).

/health reports build, artwork version, binding status, generation switch and daily attempt limit. Missing storage or disabled inference returns 503; exhausted quota/already-attempted scene returns 429. Failures are not cached. See worker/README.md for deployment and billing prerequisites.

The Worker owns scene identity; the current client still submits v42. Future clients can request stable scene paths directly after deployment is verified.
