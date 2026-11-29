# Worker contract — schnell-art-1

Frontend GET /image?room=&state=&seed=&v= remains compatible. The Worker ignores candlelight, client seeds, versions, milestones, timestamps and unrelated flags when forming canonical identity. /image and old /api/image URLs redirect to /schnell/schnell-art-1/<room>?state=<canonical flags>. Old Schnell redirect paths are accepted and canonicalized. Only 17 identities exist. Debug and health never invoke AI.

The GOTHIC_ART SQLite Durable Object persists artwork and transactionally reserves generation attempts before AI inference. Only stored artwork is returned and cached. Generation is capped at 24 attempts per UTC day, one attempt per scene/day; errors are not cached. The AI binding uses FLUX.1 Schnell with four steps and the original non-candle prompts. Missing bindings fail closed. See worker/README.md for deployment and limitations.
