// Run with Node 20+: node --test tests/baseline.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { webcrypto } = require("node:crypto");
const source = fs.readFileSync(path.join(__dirname, "../game.js"), "utf8");
const workerSource = fs.readFileSync(path.join(__dirname, "../worker/src/index.js"), "utf8");
function boot() {
  const store = new Map();
  const elements = new Map();
  function el(id) {
    const x = { id, children: [], hidden: false, style: {}, attributes: {},
      classList: { contains: () => true, add() {}, remove() {} },
      addEventListener() {}, appendChild(child) { this.children.push(child); },
      setAttribute(k, v) { this.attributes[k] = v; }, getAttribute(k) { return this.attributes[k] ?? null; },
      set innerHTML(v) { this.children = []; }, get innerHTML() { return ""; },
      set src(v) { this.attributes.src = v; }, get src() { return this.attributes.src; }
    };
    return x;
  }
  for (const id of ["gameUI", "scene", "meta", "choices"]) elements.set(id, el(id));
  const document = { getElementById: id => elements.get(id) || null, createElement: () => el("") };
  const window = { addEventListener() {} };
  const localStorage = { getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v), removeItem: k => store.delete(k) };
  const api = Function("window","document","localStorage","requestAnimationFrame","confirm",
    source + "\nreturn {getLegalIntents,applyIntent,imageUrlForRoom,buildAutoOverlay,loadState,showGame,get state(){return STATE;}};")
    (window, document, localStorage, () => {}, () => true);
  return { api, store, elements };
}
test("collect every item, visit every room, and finish both cutscenes", () => {
  const {api, elements} = boot();
  api.showGame(false);
  const route = "TAKE_old_note OPEN_gate MOVE_north TAKE_brass_key CUTSCENE_CONTINUE MOVE_south MOVE_east MOVE_north UNLOCK_service MOVE_north TAKE_matchbook CUTSCENE_CONTINUE MOVE_south MOVE_south MOVE_west MOVE_north MOVE_north TAKE_candle LIGHT_candle MOVE_east TAKE_silver_seal PLACE_seal MOVE_north TAKE_diary_page MOVE_north TAKE_rosary MOVE_east TAKE_raven_feather MOVE_north MOVE_east TAKE_iron_key MOVE_west MOVE_west TAKE_music_box MOVE_east MOVE_south MOVE_west UNLOCK_crypt MOVE_down TAKE_vial_ash MOVE_north TAKE_cold_coins".split(" ");
  const rooms = new Set([api.state.roomId]);
  for (const id of route) {
    const legal = api.getLegalIntents();
    assert.ok(legal.some(x => x.id === id), id);
    assert.equal(elements.get("choices").children.length, legal.length, "all actions rendered");
    if (id === "CUTSCENE_CONTINUE") assert.equal(legal.length, 1);
    api.applyIntent({id});
    rooms.add(api.state.roomId);
  }
  assert.equal(rooms.size, 15);
  assert.equal(api.state.inventory.length, 12);
  assert.ok(api.buildAutoOverlay(api.getLegalIntents()).sceneText.includes("Casks rot"));
  const before = api.state.turn;
  api.applyIntent({id:"EXAMINE_INV_brass_key"});
  api.applyIntent({id:"MOVE_nonexistent"});
  assert.equal(api.state.turn, before);
});
test("image identity ignores unrelated world state", () => {
  const {api} = boot();
  const original = api.imageUrlForRoom("kitchen");
  api.state.milestones.other = true;
  api.state.flags.crypt_unlocked = true;
  assert.equal(api.imageUrlForRoom("kitchen"), original);
  api.state.flags.butcher_seen = true;
  assert.notEqual(api.imageUrlForRoom("kitchen"), original);
  const gate = api.imageUrlForRoom("gate");
  api.state.flags.courtyard_ghost_seen = true;
  assert.equal(api.imageUrlForRoom("gate"), gate);
});
test("invalid save falls back and malformed collections normalize", () => {
  const {api,store} = boot();
  store.set("gothicChronicle.save.v1", JSON.stringify({roomId:"unknown"}));
  assert.equal(api.loadState().roomId, "gate");
  store.set("gothicChronicle.save.v1", JSON.stringify({roomId:"gate",inventory:["brass_key","brass_key","fake"],flags:null,turn:-1}));
  const state = api.loadState();
  assert.deepEqual(state.inventory, ["brass_key"]);
  assert.equal(state.taken.courtyard.brass_key, true);
  assert.equal(state.turn, 0);
});
function makeWorker() {
  const cache = new Map();
  const caches = { default: {
    match: async request => cache.get(request.url)?.clone(),
    put: async (request, response) => { cache.set(request.url,response.clone()); }
  }};
  const worker = Function("crypto","caches",workerSource.replace("export default {","return {"))(webcrypto,caches);
  let calls = 0;
  const AI = { run: async () => { calls++; return new Uint8Array([255,216,255,217]); } };
  const run = (url,env={},method="GET") => worker.fetch(new Request(url,{method}),{AI,...env},{waitUntil(){}});
  return {run, get calls(){return calls;}};
}
test("Worker canonicalizes legacy state and bounds possible scene IDs", async () => {
  const w = makeWorker();
  const root = "https://example.test/image?";
  const a = await w.run(root+"room=kitchen&state=f:butcher_seen|m:a&seed=arbitrary&v=999");
  const b = await w.run(root+"room=kitchen&state=f:butcher_seen,crypt_unlocked|m:b");
  assert.equal(a.headers.get("location"), b.headers.get("location"));
  assert.equal((await w.run(root+"room=invalid")).status,400);
  const rooms = "gate wallpath servicedoor kitchen courtyard foyer library sealedpassage chapel gallery upperlanding masterbed nursery crypt cellar".split(" ");
  const variants = new Set();
  for (const room of rooms) for (let mask=0;mask<8;mask++) {
    const flags=["candle_lit","butcher_seen","courtyard_ghost_seen"].filter((_,i)=>mask&(1<<i));
    const url=root+new URLSearchParams({room,state:"f:"+flags.join(",")+"|m:x"});
    variants.add((await w.run(url)).headers.get("location"));
  }
  assert.equal(variants.size,34);
  assert.equal(w.calls,0);
});
test("Worker refuses uncached inference by default; debug uses no inference", async () => {
  const w=makeWorker();
  const redirect=await w.run("https://example.test/image?room=gate");
  assert.equal((await w.run(redirect.headers.get("location"))).status,503);
  const debug=await w.run("https://example.test/image?room=gate&debug=1");
  const response=await w.run(debug.headers.get("location"));
  assert.equal(response.status,200);
  assert.ok((await response.json()).prompt.includes("entrance gate"));
  assert.equal(w.calls,0);
  const image=await w.run(redirect.headers.get("location"),{ENABLE_LIVE_IMAGES:"true"});
  assert.equal(image.status,200);
  assert.equal(w.calls,1);
});
