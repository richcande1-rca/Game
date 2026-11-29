/* Gothic Chronicle — deterministic engine + overlays + images
- Deterministic world: rooms/items/flags are truth
- Overlay layer:
    * AUTO overlay (default): generates gothic narration + choice text every render
    * Manual GPT overlay button: paste JSON to override (one turn only)
- Images:
    * Loads from Cloudflare Worker endpoint (keeps API keys secret)
- Save: localStorage
*/

const SAVE_KEY    = "gothicChronicle.save.v1";
const OVERLAY_KEY = "gothicChronicle.overlay.v1";

// ====== CONFIG ======
const CLIENT_BUILD = "1.0.14";
const AUTO_NARRATOR = true;
const AUTO_IMAGES   = true;

// Put your deployed Worker base URL here AFTER you deploy from home, e.g.
// const CF_IMAGE_BASE = "https://gothic-chronicle-images.yoursubdomain.workers.dev/image";
const CF_IMAGE_BASE = "https://gothic-chronicle-images.rich-gothic.workers.dev/image";

/* ---------------------------
WORLD DATA (deterministic)
---------------------------- */
const WORLD = {
rooms: {
gate: {
name: "Iron Gate",
descSeed: "A rusted iron gate stands between you and the estate. Fog coils like breath in winter.",
exits: {
north: { to: "courtyard", requiresFlag: "gate_unlocked" },
east:  { to: "wallpath" }
},
items: ["old_note"],
tags: ["outdoors", "fog", "threshold"],
firstVisitMilestone: "m_gate_first"
},

wallpath: {
name: "Outer Wall Path",
descSeed: "You follow stonework slick with damp. The wall rises like a mute witness.",
exits: { west: { to: "gate" }, north: { to: "servicedoor" } },
items: [],
tags: ["outdoors", "stone", "quiet"]
},

servicedoor: {
name: "Service Door",
descSeed: "A narrow door with a stubborn lock. Scratches mark the wood as if something begged to be let in—or out.",
exits: {
south: { to: "wallpath" },
north: { to: "kitchen", requiresFlag: "service_unlocked" }
},
items: [],
tags: ["wood", "lock"],
lock: { flagToSet: "service_unlocked", keyItem: "brass_key" }
},

kitchen: {
name: "Kitchen",
descSeed: "Cold hearth. Hanging hooks. The smell of iron and old herbs. Someone has been here recently—barely.",
exits: { south: { to: "servicedoor" } },
items: ["matchbook"],
tags: ["indoors", "hearth", "stale"]
},

courtyard: {
name: "Courtyard",
descSeed: "Moonlight spills into a courtyard of broken statues. A fountain lies cracked, the water black and still.",
exits: { south: { to: "gate" }, north: { to: "foyer" } },
items: ["brass_key"],
tags: ["outdoors", "moonlight", "statues"],
firstVisitMilestone: "m_courtyard_first"
},

foyer: {
name: "Foyer",
descSeed: "A grand foyer stripped of warmth. Portraits stare with eyes too certain. The staircase ascends into shadow.",
exits: {
south: { to: "courtyard" },
east:  { to: "library", requiresFlag: "candle_lit" }
},
items: ["candle"],
tags: ["indoors", "portraits", "echo"],
firstVisitMilestone: "m_foyer_first"
},

library: {
name: "Library",
descSeed: "Books like tombstones. Dust thick as velvet. In the corner, a lectern waits like an accusation.",
exits: {
west: { to: "foyer" },
north: { to: "sealedpassage", requiresFlag: "seal_placed" }
},
items: ["silver_seal"],
tags: ["indoors", "books", "secrets"],
firstVisitMilestone: "m_library_first"
},

sealedpassage: {
name: "Sealed Passage",
descSeed: "Behind the lectern, stone slides with a sigh. A passage breathes out dust that tastes like old prayers.",
exits: { south: { to: "library" }, north: { to: "chapel" } },
items: ["diary_page"],
tags: ["indoors", "stone", "secrets"],
firstVisitMilestone: "m_sealedpassage_first"
},

chapel: {
name: "Chapel",
descSeed: "A private chapel, abandoned but not empty. Candles have melted into grotesque stalagmites. The altar is stained dark.",
exits: {
south: { to: "sealedpassage" },
east:  { to: "gallery" },
down:  { to: "crypt", requiresFlag: "crypt_unlocked" }
},
items: ["rosary"],
tags: ["indoors", "faith", "cold"],
lock: { flagToSet: "crypt_unlocked", keyItem: "iron_key" },
firstVisitMilestone: "m_chapel_first"
},

gallery: {
name: "Gallery",
descSeed: "Frames line the walls like windows into lives that never ended. One portrait’s eyes appear newly wet.",
exits: { west: { to: "chapel" }, north: { to: "upperlanding" } },
items: ["raven_feather"],
tags: ["indoors", "portraits", "echo"],
firstVisitMilestone: "m_gallery_first"
},

upperlanding: {
name: "Upper Landing",
descSeed: "The upper landing creaks like a held breath. Doors wait on both sides, polite as teeth.",
exits: { south: { to: "gallery" }, east: { to: "masterbed" }, west: { to: "nursery" } },
items: [],
tags: ["indoors", "shadow", "quiet"],
firstVisitMilestone: "m_upperlanding_first"
},

masterbed: {
name: "Master Bedroom",
descSeed: "A vast bed draped in ruined finery. The canopy hangs like mourning cloth. The mirror here refuses to feel honest.",
exits: { west: { to: "upperlanding" } },
items: ["iron_key"],
tags: ["indoors", "silk", "wrong"],
firstVisitMilestone: "m_masterbed_first"
},

nursery: {
name: "Nursery",
descSeed: "A nursery with a cradle that rocks in its own time. Toys sit arranged as if expecting applause.",
exits: { east: { to: "upperlanding" }, down: { to: "foyer" } },
items: ["music_box"],
tags: ["indoors", "childhood", "stillness"],
firstVisitMilestone: "m_nursery_first"
},

crypt: {
name: "Crypt",
descSeed: "Stone steps descend into a crypt where names have been scratched out. The air is colder than truth.",
exits: { up: { to: "chapel" }, north: { to: "cellar" } },
items: ["vial_ash"],
tags: ["indoors", "stone", "dead"],
firstVisitMilestone: "m_crypt_first"
},

cellar: {
name: "Cellar",
descSeed: "Casks rot in rows. The floor is damp, the walls sweating. A distant drip keeps time like a metronome for dread.",
exits: { south: { to: "crypt" }, west: { to: "kitchen" } },
items: ["cold_coins"],
tags: ["indoors", "damp", "dark"],
firstVisitMilestone: "m_cellar_first"
}
},

items: {
old_note: {
name: "Old Note",
illustration: { src: "assets/items/old-note.svg", alt: "A torn, aged handwritten note: Do not enter unlit. The house favors the unseen." },
examine: "The ink has bled, but one line remains: “Do not enter unlit. The house favors the unseen.”"
},
brass_key: {
name: "Brass Key",
examine: "A brass key, warm despite the air. The teeth are worn as if often turned in fear."
},
matchbook: {
name: "Matchbook",
examine: "A cheap matchbook. The cover bears a faded crest—three ravens and a crown."
},
candle: {
name: "Candle",
examine: "A pale candle. Unlit. The wick looks strangely new."
},
silver_seal: {
name: "Silver Seal",
examine: "A cold silver seal engraved with a crescent and thorned rose. It feels like a boundary."
},

diary_page: {
name: "Diary Page",
examine:
"A torn page, the handwriting tight with panic: “The seal is not a relic—it's a promise. Place it where words are weighed. Do not pray for mercy. Bargain for boundaries.”"
},
rosary: {
name: "Rosary",
examine:
"Wooden beads darkened by touch. One bead is carved into a tiny thorned rose. It feels warm, as if recently held."
},
raven_feather: {
name: "Raven Feather",
examine:
"A glossy black feather. It catches the light like oil on water. When you hold it, you can almost hear wings in the walls."
},
iron_key: {
name: "Iron Key",
examine:
"A heavy iron key, pitted with age. It smells faintly of candle smoke and soil."
},
music_box: {
name: "Music Box",
examine:
"A small music box shaped like a coffin. The crank resists, then yields—playing a melody you somehow already know."
},
vial_ash: {
name: "Vial of Ash",
examine:
"A narrow glass vial filled with gray ash. The ash clings to the glass as if it hates falling."
},
cold_coins: {
name: "Cold Coins",
examine:
"A handful of old coins, too cold for the room. Their faces are worn smooth, as if rubbed by anxious thumbs for decades."
}
}
};

/* ---------------------------
STATE / SAVE
---------------------------- */
function defaultState() {
return {
roomId: "gate",
inventory: [],
flags: {},
visited: {},
milestones: {},
turn: 0,
chronicle: [],
// keep track of taken items so WORLD stays deterministic
taken: {} // { [roomId]: { [itemId]: true } }
};
}

let STATE = loadState();
let OVERLAY = loadOverlay(); // { sceneText?:string|null, choices?:[{id,text}], ts?:number, manual?:boolean }

function loadState() {
try {
const raw = localStorage.getItem(SAVE_KEY);
if (!raw) return defaultState();
const parsed = JSON.parse(raw);
if (!parsed || !Object.hasOwn(WORLD.rooms, parsed.roomId)) return defaultState();
const validObject = x => x && typeof x === "object" && !Array.isArray(x);
const state = { ...defaultState(), ...parsed };
state.inventory = Array.isArray(state.inventory)
  ? [...new Set(state.inventory.filter(id => Object.hasOwn(WORLD.items, id)))] : [];
for (const key of ["flags", "visited", "milestones", "taken"]) {
  if (!validObject(state[key])) state[key] = {};
}
for (const id of Object.keys(state.taken)) {
  if (!Object.hasOwn(WORLD.rooms, id) || !validObject(state.taken[id])) delete state.taken[id];
}
for (const [id, roomData] of Object.entries(WORLD.rooms)) {
  for (const item of roomData.items || []) {
    if (state.inventory.includes(item)) (state.taken[id] ||= {})[item] = true;
  }
}
state.turn = Number.isSafeInteger(state.turn) && state.turn >= 0 ? state.turn : 0;
state.chronicle = Array.isArray(state.chronicle)
  ? state.chronicle.filter(x => typeof x === "string").slice(-500) : [];
return state;
} catch {
return defaultState();
}
}

function saveState() {
try { localStorage.setItem(SAVE_KEY, JSON.stringify(STATE)); return true; }
catch (err) { console.warn("Gothic save failed", err); return false; }
}

/* ---------------------------
OVERLAY STORAGE
---------------------------- */
function loadOverlay() {
try {
const raw = localStorage.getItem(OVERLAY_KEY);
const value = raw ? JSON.parse(raw) : null;
if (!value || typeof value !== "object" || !Array.isArray(value.choices)) return null;
if (value.roomId !== STATE.roomId || value.turn !== STATE.turn) return null;
return value;
} catch {
return null;
}
}

function saveOverlay() {
if (!OVERLAY) return;
OVERLAY.roomId = STATE.roomId;
OVERLAY.turn = STATE.turn;
try { localStorage.setItem(OVERLAY_KEY, JSON.stringify(OVERLAY)); }
catch (err) { console.warn("Gothic overlay save failed", err); }
}

function clearOverlay() {
OVERLAY = null;
try { localStorage.removeItem(OVERLAY_KEY); } catch (err) { console.warn(err); }
}

/* ---------------------------
CUTSCENE (mini overlay)
---------------------------- */
// A short, locally synthesized spectral scream. No network or AI request.
async function playGhostScream() {
  let ctx;
  try {
    // Respect existing audio preferences, including Music Off and zero volume.
    if (localStorage.getItem("gothicChronicle.bgm.v1") === "0") return;
    const raw = Number(document.getElementById("bgmVol")?.value ?? 45);
    const volume = Math.max(0, Math.min(100, Number.isFinite(raw) ? raw : 45)) / 100;
    if (volume === 0) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    const rate = ctx.sampleRate;
    const length = Math.ceil(rate * 1.85);
    const buffer = ctx.createBuffer(1, length, rate);
    const samples = buffer.getChannelData(0);
    let phase = 0, seed = 8241, low = 0, previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const f = 470 + 230 * Math.exp(-Math.pow((t - .25) / .23, 2))
        - 125 * t + 34 * Math.sin(2 * Math.PI * 7.3 * t)
        + 12 * Math.sin(2 * Math.PI * 29 * t);
      phase += 2 * Math.PI * Math.max(160, f) / rate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      low += .19 * (noise - low);
      const rough = low - previous;
      previous = low;
      // Formants and irregular glottal harmonics create a shrill, vocal-like wail.
      let voice = 0;
      for (let n = 1; n <= 9; n++) {
        const hz = n * f;
        const weight = .26 / n + .68 * Math.exp(-Math.pow((hz - 1050) / 430, 2))
          + .47 * Math.exp(-Math.pow((hz - 2450) / 590, 2));
        voice += weight * Math.sin(n * phase + .15 * Math.sin(2 * Math.PI * 43 * t) * n);
      }
      const envelope = Math.min(1, t / .035) * Math.exp(-2.25 * t) *
        Math.max(0, Math.min(1, (1.28 - t) / .34));
      const dry = .27 * envelope * Math.tanh(voice + rough * 4);
      const echo = (i >= Math.round(rate * .105) ? .22 * samples[i - Math.round(rate * .105)] : 0)
        + (i >= Math.round(rate * .237) ? .17 * samples[i - Math.round(rate * .237)] : 0);
      samples[i] = Math.max(-.65, Math.min(.65, dry + echo));
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume * .7;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => { ctx.close().catch(() => {}); };
    await ctx.resume();
    source.start();
  } catch {
    // Audio must never interrupt the apparition, save or gameplay.
    if (ctx) { try { await ctx.close(); } catch {} }
  }
}

// Crowe's low, breathy chuckle: four irregular voiced pulses and a stone-room tail.
async function playButcherLaugh() {
  let ctx;
  try {
    if (localStorage.getItem("gothicChronicle.bgm.v1") === "0") return;
    const raw = Number(document.getElementById("bgmVol")?.value ?? 45);
    const volume = Math.max(0, Math.min(100, Number.isFinite(raw) ? raw : 45)) / 100;
    if (!volume) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    const rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, Math.ceil(rate * 3.6), rate);
    const samples = buffer.getChannelData(0);
    const pulses = [[0,.48,89,.65],[.62,.38,83,.9],[1.15,.46,80,1],[1.76,.82,74,.84]];
    const delays = [[Math.round(rate*.086),.16],[Math.round(rate*.192),.14],[Math.round(rate*.337),.09]];
    let phase = 0, seed = 773, breath = 0, previous = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      let envelope = 0, f = 72;
      for (const [start, duration, pitch, strength] of pulses) {
        const u = (t - start) / duration;
        if (u >= 0 && u < 1) {
          envelope = strength * Math.min(1,u/.16) * Math.pow(1-u,.8);
          f = pitch + 9*Math.sin(Math.PI*u) - 13*u + 2.8*Math.sin(2*Math.PI*13*t);
          break;
        }
      }
      phase += 2*Math.PI*f/rate;
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      breath += .095*(seed/2147483648-1-breath);
      const rasp = breath-previous;
      previous = breath;
      let voice = .32*Math.sin(phase*.5)+.64*Math.sin(phase);
      for (let n=2; n<=20; n++) {
        const hz = n*f;
        const weight = .52/n + .38*Math.exp(-Math.pow((hz-360)/160,2))
          + .17*Math.exp(-Math.pow((hz-850)/220,2));
        voice += weight*Math.sin(n*phase+.08*n*Math.sin(2*Math.PI*31*t));
      }
      const dry = .34*envelope*Math.tanh(voice + 2.6*rasp);
      let echo = 0;
      for (const [delay,weight] of delays) if (i>=delay) echo += weight*samples[i-delay];
      samples[i] = Math.max(-.65,Math.min(.65,dry+echo));
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume*.8;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => { ctx.close().catch(() => {}); };
    await ctx.resume();
    source.start();
  } catch {
    if (ctx) { try { await ctx.close(); } catch {} }
  }
}

// Match scrape, ignition pop and soft flame hiss, entirely local.
async function playMatchStrike() {
  let ctx;
  try {
    if (localStorage.getItem("gothicChronicle.bgm.v1") === "0") return;
    const raw = Number(document.getElementById("bgmVol")?.value ?? 45);
    const volume = Math.max(0, Math.min(100, Number.isFinite(raw) ? raw : 45)) / 100;
    if (!volume) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    const rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, Math.ceil(rate * 1.35), rate);
    const samples = buffer.getChannelData(0);
    let seed = 1507, low = 0, smooth = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      const noise = seed/2147483648-1;
      low += .24*(noise-low);
      smooth += .035*(noise-smooth);
      const grit = noise-low;
      const scrape = t < .19 ? Math.min(1,t/.012)*Math.pow(Math.max(0,1-t/.19),.6)*( .55+.45*Math.abs(Math.sin(2*Math.PI*47*t))) : 0;
      const u = t-.19;
      const pop = u >= 0 ? Math.min(1,u/.004)*Math.exp(-u*31) : 0;
      const hiss = u >= 0 ? Math.min(1,u/.025)*Math.exp(-u*5.2)*Math.max(0,1-u/1.16) : 0;
      samples[i] = Math.max(-.6,Math.min(.6,.32*scrape*grit+.37*pop*(low+.45*Math.sin(2*Math.PI*110*u))+.16*hiss*(low-smooth)));
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume*.8;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => { ctx.close().catch(() => {}); };
    await ctx.resume();
    source.start();
  } catch {
    if (ctx) { try { await ctx.close(); } catch {} }
  }
}

function igniteCandleVisual() {
  const frame = document.getElementById("sceneImageFrame");
  if (!frame) return;
  frame.classList.add("candle-igniting");
  setTimeout(() => frame.classList.remove("candle-igniting"), 1450);
}

// The Librarian is the first recurring conversational character.
const LIBRARIAN_CHOICES = [
  { id: "LIBRARIAN_WHO", text: "Who are you?", answer: "He adjusts his spectacles. “The Librarian. Names are so easily misplaced here. I keep the records of those who enter… and those who do not leave.”" },
  { id: "LIBRARIAN_RETURNED", text: "What do you mean, returned?", answer: "He traces a line in his ledger. “Nearly a century. The dates change, the faces do not. I would show you your entry, but someone has torn out the page.”" },
  { id: "LIBRARIAN_SEAL", text: "What is this seal?", answer: "His ink-stained finger pauses. “A key need not have teeth. There is a place in this room where a seal might fit, if the house still remembers its shape.”" },
  { id: "LIBRARIAN_SILENT", text: "Remain silent.", answer: "He smiles without warmth. “A sensible habit. The walls have a very long memory.”" }
];
function librarianAvailable() {
  return STATE.roomId === "library" && hasFlag("librarian_seen");
}
function librarianDialogueIntents() {
  return LIBRARIAN_CHOICES.map(c => ({id:c.id,type:"librarian"})).concat({id:"LIBRARIAN_LEAVE",type:"librarian"});
}
function librarianLabel(id) {
  return LIBRARIAN_CHOICES.find(c=>c.id===id)?.text ||
    (id==="LIBRARIAN_TALK" ? "Speak to the Librarian." : "End the conversation.");
}
function openLibrarianDialogue(text) {
  OVERLAY = {
    sceneText: text,
    choices: librarianDialogueIntents().map(i=>({id:i.id,text:librarianLabel(i.id)})),
    ts: Date.now(), manual: true, librarianDialogue: true
  };
  saveOverlay();
}
// Local page-turn sound; same preferences as the other encounter effects.
async function playPageTurn() {
  let ctx;
  try {
    if(localStorage.getItem("gothicChronicle.bgm.v1")==="0")return;
    const raw=Number(document.getElementById("bgmVol")?.value ?? 45);
    const volume=Math.max(0,Math.min(100,Number.isFinite(raw)?raw:45))/100;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio||!volume)return;
    ctx=new Audio();
    const rate=ctx.sampleRate;
    const buffer=ctx.createBuffer(1,Math.ceil(rate*.85),rate);
    const data=buffer.getChannelData(0);
    let seed=419,low=0,soft=0;
    for(let i=0;i<data.length;i++){
      const t=i/rate;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const n=seed/2147483648-1;
      low+=.18*(n-low);soft+=.035*(n-soft);
      const lift=Math.exp(-Math.pow((t-.17)/.08,2));
      const sweep=Math.exp(-Math.pow((t-.40)/.15,2));
      const settle=Math.exp(-Math.pow((t-.64)/.045,2));
      data[i]=.28*(low-soft)*(lift+.8*sweep)+.16*(n-low)*(.65*lift+.27*sweep+.65*settle);
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;gain.gain.value=volume*.7;
    source.connect(gain);gain.connect(ctx.destination);
    source.onended=()=>{ctx.close().catch(()=>{});};
    await ctx.resume();source.start();
  }catch{if(ctx){try{await ctx.close();}catch{}}}
}
function revealLibrarian() {
  if(STATE.roomId!=="library" || hasFlag("librarian_seen") || !(hasItem("silver_seal") || hasFlag("seal_placed")))return false;
  setFlag("librarian_seen",true);
  addChron(`Turn ${STATE.turn}: The Librarian appeared and claimed you had returned after nearly a century.`);
  emitImageTrigger("The Librarian","An impossibly thin elderly librarian in a moth-eaten velvet coat sits behind an ancient writing desk among towering bookshelves, spectacles gleaming, fingers stained with ink.");
  openLibrarianDialogue("A page turns behind you.\n\nAn impossibly thin old man sits behind a writing desk. His spectacles catch the light. His fingers are stained black with ink.\n\nWithout looking up, he says, “Ah. You've returned. We haven't seen you in nearly a hundred years.”");
  void playPageTurn();
  return true;
}

function playCutscene(sceneText, continueLabel = "Continue…") {
OVERLAY = {
sceneText: sceneText,
choices: [{ id: "CUTSCENE_CONTINUE", text: continueLabel }],
ts: Date.now(),
manual: true
};
saveOverlay();
}

/* ---------------------------
HELPERS
---------------------------- */
function room() { return WORLD.rooms[STATE.roomId]; }
function hasItem(itemId) { return STATE.inventory.includes(itemId); }
function hasFlag(flag) { return !!STATE.flags[flag]; }
function setFlag(flag, val = true) { STATE.flags[flag] = !!val; }

function addChron(entry) {
STATE.chronicle.push(entry);
if (STATE.chronicle.length > 500) STATE.chronicle.shift();
}

function isGameActive(){
const game = document.getElementById("gameUI");
return !!game && game.classList.contains("is-active");
}

function safeScrollToTop(){
const sc = document.getElementById("bottomUI");
if (!sc) return;
// top of content (keeps scene visible)
sc.scrollTop = 0;
}

/* ---------------------------
ROOM ITEMS (deterministic WORLD + state-driven taken)
---------------------------- */
function getRoomItemIds(roomId){
const base = WORLD.rooms[roomId]?.items || [];
const takenMap = (STATE.taken && STATE.taken[roomId]) ? STATE.taken[roomId] : {};
return base.filter(id => !takenMap[id]);
}

function markTaken(roomId, itemId){
if (!STATE.taken) STATE.taken = {};
if (!STATE.taken[roomId]) STATE.taken[roomId] = {};
STATE.taken[roomId][itemId] = true;
}

/* ---------------------------
UI DRAWER
---------------------------- */
function showDrawer(title, body) {
const drawer = document.getElementById("drawer");
const drawerTitle = document.getElementById("drawerTitle");
const drawerBody = document.getElementById("drawerBody");
if (!drawer || !drawerTitle || !drawerBody) return;

drawer.style.display = "block";
drawer.open = true;
drawerTitle.textContent = title;
drawerBody.textContent = body;
}

// Item artwork is a static, shared asset, independent of scene inference.
function showItemIllustration(itemId) {
  const item = WORLD.items[itemId];
  if (!item?.illustration) return false;
  const dialog = document.getElementById("artifactDialog");
  const image = document.getElementById("artifactImage");
  const title = document.getElementById("artifactTitle");
  const description = document.getElementById("artifactDescription");
  if (!dialog || typeof dialog.showModal !== "function" || !image || !title || !description) return false;
  title.textContent = item.name;
  description.textContent = item.examine;
  image.alt = item.illustration.alt || item.name;
  image.hidden = false;
  image.onerror = () => { image.hidden = true; };
  image.src = item.illustration.src;
  if (!dialog.open) dialog.showModal();
  return true;
}

function hideDrawer() {
const drawer = document.getElementById("drawer");
if (!drawer) return;
drawer.open = false;
}

/* ---------------------------
INTENTS
---------------------------- */
function getLegalIntents() {
if (OVERLAY?.librarianDialogue && librarianAvailable()) return librarianDialogueIntents();
if (OVERLAY?.manual && OVERLAY.choices?.some(c => c?.id === "CUTSCENE_CONTINUE")) {
  return [{ id: "CUTSCENE_CONTINUE", type: "continue" }];
}
const r = room();
const intents = [];

// movement (only if requirements satisfied)
for (const [dir, ex] of Object.entries(r.exits || {})) {
if (ex.requiresFlag && !hasFlag(ex.requiresFlag)) continue;
intents.push({ id: `MOVE_${dir}`, type: "move", dir, to: ex.to });
}

// take items in room (state-filtered)
for (const it of getRoomItemIds(STATE.roomId)) {
intents.push({ id: `TAKE_${it}`, type: "take", itemId: it });
}

// EXAMINE items in room
for (const it of getRoomItemIds(STATE.roomId)) {
intents.push({ id: `EXAMINE_${it}`, type: "examine", itemId: it, where: "room" });
}

// Iron Gate: OPEN action
if (STATE.roomId === "gate" && !hasFlag("gate_unlocked")) {
intents.push({ id: "OPEN_gate", type: "misc", action: "open_gate" });
}

// Service Door lock behavior
if (STATE.roomId === "servicedoor") {
const lock = r.lock;
if (lock && !hasFlag(lock.flagToSet)) {
if (hasItem(lock.keyItem)) intents.push({ id: "UNLOCK_service", type: "unlock", flag: lock.flagToSet });
else intents.push({ id: "RATTLE_lock", type: "misc", action: "rattle_lock" });
}
}

// Chapel trapdoor lock behavior
if (STATE.roomId === "chapel") {
const lock = r.lock;
if (lock && !hasFlag(lock.flagToSet)) {
if (hasItem(lock.keyItem)) intents.push({ id: "UNLOCK_crypt", type: "unlock", flag: lock.flagToSet });
else intents.push({ id: "KNEEL_altar", type: "misc", action: "kneel_altar" });
}
}

// Candle lighting intent
const roomItems = getRoomItemIds(STATE.roomId);
const hasCandleVisibleOrHeld = roomItems.includes("candle") || hasItem("candle");
if (hasItem("matchbook") && hasCandleVisibleOrHeld && !hasFlag("candle_lit")) {
intents.push({ id: "LIGHT_candle", type: "use", action: "light_candle" });
}

// Recurring conversation, independent of the existing seal puzzle.
if (librarianAvailable()) intents.push({ id: "LIBRARIAN_TALK", type: "librarian" });

// Library puzzle
if (STATE.roomId === "library" && hasItem("silver_seal") && !hasFlag("seal_placed")) {
intents.push({ id: "PLACE_seal", type: "use", action: "place_seal" });
}

intents.push({ id: "INVENTORY", type: "inventory" });
intents.push({ id: "WAIT", type: "wait" });

// EXAMINE items in inventory
for (const it of (STATE.inventory || [])) {
intents.push({ id: `EXAMINE_INV_${it}`, type: "examine", itemId: it, where: "inv" });
}

return intents;
}

/* ---------------------------
BASE NARRATION
---------------------------- */
function narrateSceneBase() {
const r = room();
const visitedCount = STATE.visited[STATE.roomId] || 0;
let text = r.descSeed;

if (STATE.roomId === "foyer" && !hasFlag("candle_lit")) {
text += " The darker corners seem to hold their breath, waiting for you to notice them.";
}
if (STATE.roomId === "foyer" && hasFlag("candle_lit")) {
text += " The candlelight makes the portraits look less alive—and somehow more judgmental.";
}

if (librarianAvailable()) text += " The Librarian watches from behind his ledger, waiting for your next question.";

if (STATE.roomId === "library" && !hasFlag("seal_placed") && hasItem("silver_seal")) {
text += " The lectern’s surface looks strangely clean—like it expects something to be set upon it.";
}
if (STATE.roomId === "library" && hasFlag("seal_placed")) {
text += " The stone behind the lectern no longer looks like wall. It looks like a decision already made.";
}

if (visitedCount > 1) {
text += " The place feels familiar now, which is its own kind of wrong.";
}

return text;
}

/* ---------------------------
CHOICE LABELS (PURE — NO SIDE EFFECTS)
---------------------------- */
function prettyChoiceBase(intent) {
if (intent.type === "librarian") return librarianLabel(intent.id);
if (intent.type === "move") {
const toName = WORLD.rooms[intent.to]?.name || intent.to;
return `Go ${intent.dir.toUpperCase()} → ${toName}`;
}

if (intent.type === "take") {
const nm = WORLD.items[intent.itemId]?.name || intent.itemId;
return `Take the ${nm}.`;
}

if (intent.type === "examine") {
const nm = WORLD.items[intent.itemId]?.name || intent.itemId;
return `Examine the ${nm}.`;
}

if (intent.id === "OPEN_gate") return "Strain the iron gate open.";
if (intent.id === "UNLOCK_service") return "Use the brass key on the lock.";
if (intent.id === "RATTLE_lock") return "Test the lock with a careful hand.";
if (intent.id === "LIGHT_candle") return "Strike a match and light the candle.";
if (intent.id === "PLACE_seal") return "Place the silver seal upon the lectern.";
if (intent.id === "UNLOCK_crypt") return "Use the iron key on the chapel’s hidden lock.";
if (intent.id === "KNEEL_altar") return "Kneel at the altar—just for a moment.";

if (intent.id === "CUTSCENE_CONTINUE") return "Continue…";
if (intent.type === "inventory") return "Check inventory.";
if (intent.type === "wait") return "Wait… and listen.";
return intent.id;
}

/* ---------------------------
AUTO NARRATOR (local gothic overlay)
---------------------------- */
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function buildAutoOverlay(intents) {
const r = room();
const visible = getRoomItemIds(STATE.roomId).map(id => WORLD.items[id]?.name || id);
const invCount = STATE.inventory.length;

const openers = [
`In ${r.name}, the air sits heavy as velvet.`,
`You linger in ${r.name}. The quiet here is not empty.`,
`${r.name} receives you without welcome.`,
`Within ${r.name}, even your breath sounds like a confession.`
];

const addVisible = visible.length
? pick([
`Something catches your eye: ${visible.join(", ")}.`,
`You notice ${visible.join(", ")}—as if placed for you.`,
`Among the gloom: ${visible.join(", ")}.`
])
: pick([
"Nothing obvious offers itself—only the shape of absence.",
"No clear object calls to you; the place keeps its secrets.",
"There is little to take, and too much to imagine."
]);

const addInv = invCount
? pick([
`Your pockets feel heavier with memory.`,
`You carry proof that the world is real.`,
`You are not empty-handed, though it may not matter.`
])
: pick([
`You are nearly unarmed—except for stubbornness.`,
`You carry nothing but nerve and questions.`,
`Your hands are empty, and the house knows it.`
]);

const tags = new Set(r.tags || []);
const addMood =
tags.has("fog") ? "Fog presses close, eager to be mistaken for a hand." :
tags.has("moonlight") ? "Moonlight sketches sharp truths across broken stone." :
tags.has("books") ? "Dust and paper conspire to make time feel trapped." :
tags.has("lock") ? "The lock looks older than the door, and more certain." :
tags.has("faith") ? "Old prayers cling to the air like cobwebs with teeth." :
tags.has("dead") ? "The cold here is personal, like a name spoken in stone." :
"The shadows arrange themselves like an audience.";

const sceneText = [narrateSceneBase(), pick(openers), addMood, addVisible, addInv].join(" ");

const choiceRewrites = intents.map(intent => ({
id: intent.id,
text: gothicChoiceText(intent)
}));

return { sceneText, choices: choiceRewrites, ts: Date.now(), manual: false };
}

function gothicChoiceText(intent) {
if (intent.type === "librarian") return librarianLabel(intent.id);
if (intent.type === "move") {
const toName = WORLD.rooms[intent.to]?.name || intent.to;
const dir = intent.dir.toLowerCase();
const map = {
north: [
`Press north into ${toName}.`,
`Go north—into ${toName}, where the air feels thinner.`,
`Step north toward ${toName}, and do not look back.`
],
south: [
`Withdraw south toward ${toName}.`,
`Retreat south to ${toName}, unwillingly.`,
`Back away south toward ${toName}, eyes still searching.`
],
east: [
`Slip east toward ${toName}.`,
`Go east to ${toName}, keeping close to the wall.`,
`Move east into ${toName}, as quietly as you can manage.`
],
west: [
`Head west toward ${toName}.`,
`Go west to ${toName}, the shadows following.`,
`Step west to ${toName}, listening as you go.`
],
up: [
`Climb upward toward ${toName}.`,
`Go up to ${toName}, letting the house watch you rise.`,
`Ascend to ${toName}—each step a decision.`
],
down: [
`Descend into ${toName}.`,
`Go down to ${toName}, where breath turns to doubt.`,
`Step down into ${toName}, and feel the cold learn you.`
]
};
return pick(map[dir] || [`Go ${dir} to ${toName}.`]);
}

if (intent.type === "take") {
const nm = WORLD.items[intent.itemId]?.name || intent.itemId;
return pick([
`Take the ${nm.toLowerCase()}.`,
`Pocket the ${nm.toLowerCase()} before the house notices.`,
`Lift the ${nm.toLowerCase()}—carefully.`
]);
}

if (intent.type === "examine") {
const nm = WORLD.items[intent.itemId]?.name || intent.itemId;
return pick([
`Study the ${nm.toLowerCase()} closely.`,
`Examine the ${nm.toLowerCase()}—as if it might confess.`,
`Hold the ${nm.toLowerCase()} to the light and listen for meaning.`
]);
}

if (intent.id === "OPEN_gate") return pick([
"Grip the iron and force the gate to remember it can move.",
"Put your weight into the gate until it yields with a scream of rust.",
"Open the gate—slowly—so the fog can’t accuse you of haste."
]);

if (intent.id === "UNLOCK_service") return pick([
"Turn the brass key—slowly—until the lock gives in.",
"Try the brass key in the lock, and listen for the click.",
"Offer the brass key to the door and see if it accepts you."
]);

if (intent.id === "UNLOCK_crypt") return pick([
"Turn the iron key. Let the chapel reveal what it hides.",
"Use the iron key—slowly—until the trapdoor agrees.",
"Unlock what faith tried to bury."
]);

if (intent.id === "RATTLE_lock") return pick([
"Test the lock with a careful hand.",
"Touch the lock—just enough to learn its mood.",
"Rattle the handle softly, as if asking permission."
]);

if (intent.id === "KNEEL_altar") return pick([
"Kneel at the altar and pretend you still believe in safety.",
"Lower yourself before the altar—just long enough to regret it.",
"Kneel and listen. Sometimes stone remembers names."
]);

if (intent.id === "LIGHT_candle") return pick([
"Strike a match and wake the candle’s thin flame.",
"Light the candle. Give the dark a name.",
"Bring fire to the wick and watch the shadows confess."
]);

if (intent.id === "PLACE_seal") return pick([
"Set the silver seal upon the lectern and see what stirs.",
"Place the silver seal where words are weighed.",
"Offer the seal to the lectern—boundary for boundary."
]);

if (intent.type === "inventory") return pick([
"Check your belongings—confirm what is real.",
"Search your pockets for anything that defies this place.",
"Take stock of what you carry, and what it costs."
]);

if (intent.type === "wait") return pick([
"Wait… and listen.",
"Hold still. Let the silence speak first.",
"Pause a moment—watching, breathing, counting heartbeats."
]);

return prettyChoiceBase(intent);
}

/* ---------------------------
IMAGE: Cloudflare Worker endpoint
---------------------------- */
// Foreground candle: one shared decorative layer, never part of an image request.
function mountCarriedCandle(frame) {
  const overlay = document.createElement("div");
  overlay.className = "carried-candle";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 260" focusable="false">
    <defs>
            <linearGradient id="gcFlame" x1="0" y1="1" x2=".1" y2="0"><stop stop-color="#b76a32"/><stop offset=".25" stop-color="#fff7c2"/><stop offset=".64" stop-color="#ffd268"/><stop offset="1" stop-color="#e77e24"/></linearGradient>
      <radialGradient id="gcHalo"><stop stop-color="#ffcf72" stop-opacity=".52"/><stop offset=".33" stop-color="#fbb44c" stop-opacity=".22"/><stop offset="1" stop-color="#f38b24" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse class="candle-halo" cx="78" cy="49" rx="72" ry="72" fill="url(#gcHalo)"/>
    <image x="29" y="80" width="112" height="180" preserveAspectRatio="none" href="data:image/webp;base64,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"/>
    <path d="M76 80 Q77 74 76 69" stroke="#38271d" stroke-width="3" stroke-linecap="round"/>
    <g class="candle-flame">
      <path d="M77 72 C59 71 59 58 65 45 C70 34 77 25 76 9 C92 28 98 40 91 56 C88 65 84 70 77 72Z" fill="url(#gcFlame)" opacity=".94"/>
      <path d="M77 70 C69 67 68 59 72 48 Q79 38 79 30 C88 48 87 63 77 70Z" fill="#fff9ce"/>
      <path d="M75 70 Q71 64 76 60 Q81 65 81 70Z" fill="#a8b2b8" opacity=".65"/>
    </g>
  </svg>`;
  frame.appendChild(overlay);
}

let candleFlickerTimer = null;
let candleFlickerFrame = null;
function syncCandleFlicker(frame, lit) {
  if (lit && candleFlickerFrame === frame) return;
  if (candleFlickerTimer !== null) clearTimeout(candleFlickerTimer);
  candleFlickerTimer = null;
  candleFlickerFrame = lit ? frame : null;
  if (!lit) return;
  function flicker() {
    if (candleFlickerFrame !== frame || !frame.isConnected) {
      if (candleFlickerFrame === frame) {
        candleFlickerFrame = null;
        candleFlickerTimer = null;
      }
      return;
    }
    // Irregular independent gusts, not a repeating sinusoidal lighting wave.
    const intensity = .76 + Math.random() * .42;
    const lean = (Math.random() - .5) * 20;
    frame.style.setProperty("--flame-x", (.83 + Math.random() * .30).toFixed(3));
    frame.style.setProperty("--flame-y", intensity.toFixed(3));
    frame.style.setProperty("--flame-lean", lean.toFixed(1) + "deg");
    frame.style.setProperty("--flame-light", Math.min(1, intensity * .82).toFixed(3));
    frame.style.setProperty("--flame-glow", (.58 + (intensity - .76) * .85).toFixed(3));
    frame.style.setProperty("--glow-x", (91 + lean * .13).toFixed(1) + "%");
    candleFlickerTimer = setTimeout(flicker, 65 + Math.random() * 155);
  }
  flicker();
}

function ensureSceneImageElement() {
const mount = document.getElementById("sceneImageMount");
if (!mount) return null;

let wrap = document.getElementById("sceneImageFrame");
if (!wrap) {
wrap = document.createElement("div");
wrap.id = "sceneImageFrame";
wrap.className = "frame-wrap";

const tl = document.createElement("div"); tl.className = "frame-corner tl";
const tr = document.createElement("div"); tr.className = "frame-corner tr";
const bl = document.createElement("div"); bl.className = "frame-corner bl";
const br = document.createElement("div"); br.className = "frame-corner br";
wrap.appendChild(tl); wrap.appendChild(tr); wrap.appendChild(bl); wrap.appendChild(br);

mount.appendChild(wrap);
}

let img = document.getElementById("sceneImage");
if (!img) {
img = document.createElement("img");
img.id = "sceneImage";
img.alt = "Scene illustration";
// This image is hidden during loading; lazy loading would prevent the request.
img.loading = "eager";

const status = document.createElement("div");
status.id = "sceneImageStatus";
status.className = "scene-image-status";
status.setAttribute("role", "status");
wrap.appendChild(status);
img.onerror = () => {
  img.hidden = true;
  status.textContent = "Illustration unavailable. The adventure continues.";
  status.hidden = false;
};
img.onload = () => {
  img.hidden = false;
  status.hidden = true;
  requestAnimationFrame(() => img.classList.add("is-loaded"));
};

wrap.appendChild(img);
mountCarriedCandle(wrap);
}

return img;
}

function imageUrlForRoom(roomId) {
if (!CF_IMAGE_BASE) return "";

// Candlelight is a local rendering effect, not a separate illustration.
const flags = [];
if (roomId === "courtyard" && hasFlag("courtyard_ghost_seen")) flags.push("courtyard_ghost_seen");
if (roomId === "kitchen" && hasFlag("butcher_seen")) flags.push("butcher_seen");
if (roomId === "gate" && hasFlag("gate_unlocked")) flags.push("gate_unlocked");
if (roomId === "servicedoor" && hasFlag("service_unlocked")) flags.push("service_unlocked");
if (roomId === "library" && hasFlag("seal_placed")) flags.push("seal_placed");
if (roomId === "library" && hasFlag("librarian_seen")) flags.push("librarian_seen");
if (roomId === "chapel" && hasFlag("crypt_unlocked")) flags.push("crypt_unlocked");

// Stable scene identity for the persistent Schnell artwork service.
const IMAGE_PROMPT_VERSION = 45;
const stateSig = `f:${flags.sort().join(",")}|m:`;
return `${CF_IMAGE_BASE}?room=${encodeURIComponent(roomId)}&seed=${encodeURIComponent(roomId)}&state=${encodeURIComponent(stateSig)}&v=${IMAGE_PROMPT_VERSION}`;
}

// Retain each scene fetch and its resulting blob for this browser session.
// A room change does not cancel an inference or start a duplicate request on return.
const sceneAssets = new Map();
let activeSceneRequest = "";
function getSceneAsset(url) {
  if (sceneAssets.has(url)) return sceneAssets.get(url);
  const pending = fetch(url, {mode:"cors"}).then(async response => {
    if (!response.ok) throw Error("Illustration HTTP " + response.status);
    const blob = await response.blob();
    if (!blob.type.startsWith("image/") || !blob.size) throw Error("Invalid illustration");
    return URL.createObjectURL(blob);
  }).catch(err => {
    sceneAssets.delete(url);
    throw err;
  });
  sceneAssets.set(url, pending);
  return pending;
}

function displaySceneAsset(img, url) {
  if (activeSceneRequest === url) return;
  activeSceneRequest = url;
  img.hidden = true;
  img.classList.remove("is-loaded");
  img.removeAttribute("src");
  const status = document.getElementById("sceneImageStatus");
  if (status) { status.hidden = false; status.textContent = "Illustrating the scene…"; }
  getSceneAsset(url).then(src => {
    if (activeSceneRequest === url) img.src = src;
  }).catch(err => {
    if (activeSceneRequest !== url) return;
    if (status) {
      status.hidden = false;
      status.textContent = "Illustration unavailable. The adventure continues.";
    }
    console.warn("Gothic illustration", err);
  });
}

/* ---------------------------
IMAGE TRIGGER (for later AHK)
---------------------------- */
function emitImageTrigger(subject, beat) {
const block =
`===IMAGE_TRIGGER===
subject: ${subject}
style: Victorian gothic engraving, ink etching, chiaroscuro, 19th-century illustration, dark fantasy
beat: ${beat}
constraints: no modern objects, no neon, no text, moody shadows, subtle fog
===END===`;
addChron(block);
}

/* ---------------------------
MANUAL GPT OVERLAY (paste JSON)
---------------------------- */
function getOverlayChoiceText(intentId) {
if (!OVERLAY?.choices?.length) return null;
const found = OVERLAY.choices.find(c => c && c.id === intentId && typeof c.text === "string");
return found ? found.text : null;
}

function applyOverlayFromJsonText(jsonText) {
let parsed;
try {
parsed = JSON.parse(jsonText);
} catch {
throw new Error("Overlay JSON could not be parsed. Make sure it's valid JSON.");
}

const sceneText = (typeof parsed.sceneText === "string") ? parsed.sceneText.trim() : null;
const choices = Array.isArray(parsed.choices) ? parsed.choices : [];

const legalSet = new Set(getLegalIntents().map(i => i.id));

const filtered = choices
.filter(c => c && typeof c.id === "string" && typeof c.text === "string")
.map(c => ({ id: c.id.trim(), text: c.text.trim() }))
.filter(c => c.id && c.text && legalSet.has(c.id));

OVERLAY = { sceneText: sceneText || null, choices: filtered, ts: Date.now(), manual: true };
saveOverlay();

return { accepted: filtered.length, legal: legalSet.size };
}

/* ---------------------------
APPLY INTENT
---------------------------- */
function applyIntent(intent) {
const legal = getLegalIntents().find(candidate => candidate.id === intent?.id);
if (!legal) return;
intent = legal;
if (intent.type === "librarian") {
  if (!librarianAvailable()) return;
  clearOverlay();
  if (intent.id === "LIBRARIAN_TALK") {
    openLibrarianDialogue("The Librarian lowers his ledger. “Another question? Time is all we have.”");
  } else if (intent.id !== "LIBRARIAN_LEAVE") {
    const choice = LIBRARIAN_CHOICES.find(c=>c.id===intent.id);
    if (choice) {
      addChron(`Turn ${STATE.turn}: ${choice.text} ${choice.answer}`);
      if (intent.id === "LIBRARIAN_SILENT") playCutscene(choice.answer,"Return to the library.");
      else openLibrarianDialogue(choice.answer);
    }
  }
  saveState();
  render();
  return;
}
if (intent.type === "examine") {
  const it = WORLD.items[intent.itemId];
  if (!showItemIllustration(intent.itemId)) {
    showDrawer(it?.name || intent.itemId, it?.examine || "Nothing more yields itself.");
  }
  return;
}
if (intent.type === "inventory") {
  showDrawer("Inventory", inventoryText());
  return;
}
clearOverlay();
if (intent.id === "CUTSCENE_CONTINUE") {
  saveState();
  render();
  return;
}

// Turn advances on every action
STATE.turn += 1;

// Helper: fire "first visit" milestone for the CURRENT roomId
function handleFirstVisitForCurrentRoom() {
const rNow = room();
// count visit
STATE.visited[STATE.roomId] = (STATE.visited[STATE.roomId] || 0) + 1;

if (rNow.firstVisitMilestone && !STATE.milestones[rNow.firstVisitMilestone]) {
STATE.milestones[rNow.firstVisitMilestone] = true;
emitImageTrigger(rNow.name, rNow.descSeed);
}
}

if (intent.type === "move") {
const fromId = STATE.roomId;

// Move first (so "arrival" milestones/triggers are correct)
STATE.roomId = intent.to;

addChron(`Turn ${STATE.turn}: Moved ${intent.dir.toUpperCase()} to ${WORLD.rooms[intent.to]?.name || intent.to}.`);

// Arrival visit + arrival milestone image trigger
handleFirstVisitForCurrentRoom();
// Existing saves which already acquired the seal can meet him on arrival.
revealLibrarian();

saveState();
render();
// Replay the encounter sound once per arrival, only after its original reveal.
if (fromId !== STATE.roomId) {
  if (STATE.roomId === "courtyard" && hasFlag("courtyard_ghost_seen")) void playGhostScream();
  if (STATE.roomId === "kitchen" && hasFlag("butcher_seen")) void playButcherLaugh();
}
return;
}

// In-place actions are not new visits.
if (!STATE.visited[STATE.roomId]) handleFirstVisitForCurrentRoom();

const r = room();

if (intent.type === "take") {
const itemId = intent.itemId;
const hereItems = getRoomItemIds(STATE.roomId);
const acquired = hereItems.includes(itemId);
if (acquired) {
markTaken(STATE.roomId, itemId);
STATE.inventory.push(itemId);
addChron(`Turn ${STATE.turn}: Took ${WORLD.items[itemId]?.name || itemId}.`);

// ✅ Courtyard ghost appears AFTER taking the brass key (not on arrival)
if (STATE.roomId === "courtyard" && itemId === "brass_key" && !hasFlag("courtyard_ghost_seen")) {
setFlag("courtyard_ghost_seen", true);
void playGhostScream();

emitImageTrigger(
"Courtyard Apparition",
"The brass key warms in your palm. The fountain’s black water trembles—then stills. In the moonlit mist, a figure resolves beside the cracked basin, too tall, too pale, and watching you as if you were late."
);

addChron(`Turn ${STATE.turn}: The apparition appeared after taking the brass key.`);

playCutscene(
"The brass key warms in your palm.\n\nThe fountain’s black water trembles—then stills.\n\nAnd in the moonlit mist, a figure resolves beside the cracked basin—too tall, too pale—its face unfinished, as if memory refused to complete it.\n\nIt does not approach.\n\nIt simply stands there… certain you can see it.",
"Steady your breath…"
);
}

// The Silver Seal awakens the Librarian, and opens the first dialogue.
if (itemId === "silver_seal") revealLibrarian();

// ✅ Kitchen butcher appears AFTER taking the matchbook
if (STATE.roomId === "kitchen" && itemId === "matchbook" && !hasFlag("butcher_seen")) {
setFlag("butcher_seen", true);
void playButcherLaugh();

emitImageTrigger(
"Butcher Crowe",
"The matchbook shifts warm in your hand. Somewhere in the kitchen, a metal hook creaks once. When you look up, the room is no longer empty. A broad figure stands near the preparation block in a dark butcher's apron, motionless beneath the cold hearth, as if he had always been waiting there."
);

addChron(`Turn ${STATE.turn}: Butcher Crowe appeared after taking the matchbook.`);

playCutscene(
"The matchbook shifts warm in your hand.\n\nA hook creaks somewhere in the dark.\n\nWhen you look up, the kitchen is no longer empty.\n\nA broad man stands near the preparation block beneath the cold hearth, wrapped in a dark butcher's apron. His posture is calm. Deliberate. His face is pale as old wax, unreadable in the gloom.\n\nHe does not move toward you.\n\nHe simply watches—as if you have interrupted a task he expected to finish later.",
"Do not let him see you flinch…"
);
}

} else {
addChron(`Turn ${STATE.turn}: Tried to take ${itemId}, but it wasn't there.`);
}
saveState();
render();
if (acquired && WORLD.items[itemId]?.illustration) {
  if (!showItemIllustration(itemId)) {
    const item = WORLD.items[itemId];
    showDrawer(item.name, item.examine);
  }
}
return;
}

if (intent.type === "misc" && intent.action === "open_gate") {
setFlag("gate_unlocked", true);
addChron(`Turn ${STATE.turn}: The iron gate gives way. The estate accepts the sound.`);
emitImageTrigger("Iron Gate Opening", "A rusted iron gate groans open as fog pours through like something alive.");
saveState();
render();
return;
}

if (intent.type === "unlock") {
if (intent.flag === "service_unlocked") {
setFlag("service_unlocked", true);
addChron(`Turn ${STATE.turn}: Unlocked the service door.`);
saveState();
render();
return;
}

if (intent.flag === "crypt_unlocked") {
setFlag("crypt_unlocked", true);
addChron(`Turn ${STATE.turn}: Unlocked the chapel’s hidden trapdoor.`);
emitImageTrigger("Chapel Trapdoor", "A concealed trapdoor near the altar opens into darkness below, as cold air spills upward.");
saveState();
render();
return;
}

setFlag(intent.flag, true);
addChron(`Turn ${STATE.turn}: Unlocked ${intent.flag}.`);
saveState();
render();
return;
}

if (intent.type === "misc" && intent.action === "rattle_lock") {
addChron(`Turn ${STATE.turn}: The lock refuses you. It sounds… pleased.`);
saveState();
render();
return;
}

if (intent.type === "misc" && intent.action === "kneel_altar") {
addChron(`Turn ${STATE.turn}: You kneel. The altar does not forgive you. Something beneath the boards shifts—once.`);
saveState();
render();
return;
}

if (intent.type === "use" && intent.action === "light_candle") {
setFlag("candle_lit", true);
addChron(`Turn ${STATE.turn}: Lit the candle.`);
emitImageTrigger("Candlelight", "A candle flares to life, casting harsh, honest shadows.");
saveState();
render();
igniteCandleVisual();
void playMatchStrike();
return;
}

if (intent.type === "use" && intent.action === "place_seal") {
setFlag("seal_placed", true);
addChron(`Turn ${STATE.turn}: Placed the Silver Seal on the lectern. Stone answered.`);
emitImageTrigger("Sealed Passage", "A silver seal is set upon a lectern; hidden stonework slides aside, revealing a passage.");
saveState();
render();
return;
}

if (intent.type === "wait") {
addChron(`Turn ${STATE.turn}: Waited. The estate waited back.`);
saveState();
render();
return;
}

addChron(`Turn ${STATE.turn}: Did ${intent.id}.`);
saveState();
render();
}

function inventoryText() {
if (STATE.inventory.length === 0) return "You carry nothing but your nerve.";
let out = "You carry:\n";
for (const id of STATE.inventory) out += `- ${WORLD.items[id]?.name || id}\n`;
out += "\nItem notes:\n";
for (const id of STATE.inventory) {
const it = WORLD.items[id];
if (it?.examine) out += `\n${it.name}:\n${it.examine}\n`;
}
return out.trim();
}

/* ---------------------------
RENDER
---------------------------- */
function render() {
const sceneEl   = document.getElementById("scene");
const metaEl    = document.getElementById("meta");
const choicesEl = document.getElementById("choices");
if (!sceneEl || !metaEl || !choicesEl) return;

const r = room();
const intents = getLegalIntents();

if (AUTO_NARRATOR && !OVERLAY) {
OVERLAY = buildAutoOverlay(intents);
saveOverlay();
}

if (AUTO_IMAGES && isGameActive()) {
const img = ensureSceneImageElement();
if (img) {
const url = imageUrlForRoom(STATE.roomId);
if (url) {
const frame = document.getElementById("sceneImageFrame");
if (frame) {
  const lit = hasFlag("candle_lit");
  frame.classList.toggle("candle-lit", lit);
  syncCandleFlicker(frame, lit);
}
displaySceneAsset(img, url);
} else {
img.style.display = "none";
}
}
}

sceneEl.textContent =
(OVERLAY?.sceneText && OVERLAY.sceneText.length)
? OVERLAY.sceneText
: narrateSceneBase();

const visible = getRoomItemIds(STATE.roomId).map(id => WORLD.items[id]?.name || id);
metaEl.textContent =
`${r.name} • Turn ${STATE.turn} • ` +
(visible.length ? `You notice: ${visible.join(", ")}.` : `Nothing obvious presents itself.`);

choicesEl.innerHTML = "";
for (let i = 0; i < intents.length; i++) {
const intent = intents[i];
const btn = document.createElement("button");
btn.className = "choice";

const overlayText = getOverlayChoiceText(intent.id);
btn.textContent = `${i < 9 ? `${i + 1}) ` : ""}${overlayText || prettyChoiceBase(intent)}`;

btn.onclick = () => {
if (window.gcMusicKick) window.gcMusicKick();
hideDrawer();
applyIntent(intent);
};

choicesEl.appendChild(btn);
}

// keep content visible
requestAnimationFrame(() => safeScrollToTop());
}

/* ---------------------------
INPUT (bind once) — ✅ only active when game screen is active
---------------------------- */
window.addEventListener("keydown", (e) => {
if (e.repeat) return;

// ✅ ignore unless gameUI is active
if (!isGameActive() || e.ctrlKey || e.altKey || e.metaKey || document.getElementById("artifactDialog")?.open) return;
if (e.target?.closest?.("input, textarea, select, button, summary, [contenteditable=true]")) return;
if (e.key === "Enter") {
  const first = getLegalIntents()[0];
  if (first) { e.preventDefault(); hideDrawer(); applyIntent(first); }
  return;
}
if (e.key >= "1" && e.key <= "9") {
const i = parseInt(e.key, 10) - 1;
const intents = getLegalIntents();
if (intents[i]) {
hideDrawer();
applyIntent(intents[i]);
}
return;
}

const k = e.key.toLowerCase();
if (k === "i") showDrawer("Inventory", inventoryText());
if (k === "c") showDrawer("Chronicle", STATE.chronicle.slice(-140).join("\n\n"));
if (e.key === "Escape") hideDrawer();
});

/* ---------------------------
BUTTONS
---------------------------- */
function bindButtons() {
const btnInv     = document.getElementById("btnInv");
const btnChron   = document.getElementById("btnChron");
const btnSave    = document.getElementById("btnSave");
const btnReset   = document.getElementById("btnReset");
const btnOverlay = document.getElementById("btnOverlay");

// Music UI
const btnMusic   = document.getElementById("btnMusic");
const bgm        = document.getElementById("bgm");
const bgmVol     = document.getElementById("bgmVol");

if (btnInv) btnInv.onclick = () => showDrawer("Inventory", inventoryText());

if (btnChron) btnChron.onclick = () =>
showDrawer("Chronicle", STATE.chronicle.slice(-140).join("\n\n"));

if (btnSave) btnSave.onclick = () => {
if (saveState()) showDrawer("Saved", "State saved to localStorage.");
else showDrawer("Save failed", "Browser storage is unavailable. Your session is still active.");
};

if (btnReset) btnReset.onclick = () => {
if (!confirm("Erase your Gothic Chronicle save and restart?")) return;
localStorage.removeItem(SAVE_KEY);
localStorage.removeItem(OVERLAY_KEY);

// stop music + clear prefs
try {
if (window.gcMusicStop) window.gcMusicStop();
else if (bgm) { bgm.pause(); bgm.currentTime = 0; }
localStorage.removeItem("gothicChronicle.bgm.v1");
localStorage.removeItem("gothicChronicle.bgmVol.v1");
if (btnMusic) btnMusic.textContent = "Music: Off";
if (bgmVol) bgmVol.value = "45";
} catch {}

STATE = defaultState();
OVERLAY = null;
showDrawer("Reset", "Hard reset done. Reloading scene…");
render();
};

if (btnOverlay) btnOverlay.onclick = () => {
const legalIds = getLegalIntents().map(x => x.id);
const template = {
sceneText: "Optional: Replace the scene narration for this moment.",
choices: legalIds.map(id => ({ id, text: `Gothic text for ${id}...` }))
};

const pasted = prompt(
`Paste GPT overlay JSON here.\n\nLegal intent IDs right now:\n${legalIds.join(", ")}\n\nTip: IDs must match EXACTLY.`,
JSON.stringify(template, null, 2)
);

if (pasted === null) return;
if (!pasted.trim()) return;

try {
const res = applyOverlayFromJsonText(pasted);
addChron(`Manual overlay applied: accepted ${res.accepted}/${res.legal} choices.`);
render();
} catch (err) {
alert(err?.message || String(err));
}
};

// --- Music toggle + Autoplay on first interaction + Volume slider ---
if (btnMusic && bgm) {
const KEY_ON  = "gothicChronicle.bgm.v1";
const KEY_VOL = "gothicChronicle.bgmVol.v1";

if (localStorage.getItem(KEY_ON) === null) localStorage.setItem(KEY_ON, "1");

const savedVol = parseInt(localStorage.getItem(KEY_VOL) || "45", 10);
const volPct = Math.max(0, Math.min(100, isFinite(savedVol) ? savedVol : 45));
if (bgmVol) bgmVol.value = String(volPct);

let playing = false;
let starting = false;
let fade = null;
let musicEpoch = 0;
function clearFade() { if (fade !== null) { clearInterval(fade); fade = null; } }

function targetVolume() {
const v = parseInt(localStorage.getItem(KEY_VOL) || String(volPct), 10);
const clamped = Math.max(0, Math.min(100, isFinite(v) ? v : volPct));
return clamped / 100;
}

function syncLabel() {
const prefOn = localStorage.getItem(KEY_ON) === "1";
btnMusic.textContent = (playing || prefOn) ? "Music: On" : "Music: Off";
}

async function start() {
if (starting || playing) return;
starting = true;
const epoch = ++musicEpoch;
clearFade();
try {
bgm.volume = 0;
await bgm.play();
if (epoch !== musicEpoch) { if (!playing) bgm.pause(); return; }

playing = true;
localStorage.setItem(KEY_ON, "1");
syncLabel();

const target = targetVolume();
let v = 0;

fade = setInterval(() => {
v += 0.02;
bgm.volume = Math.min(v, target);
if (v >= target) clearFade();
}, 120);
} catch {
if (epoch === musicEpoch) { playing = false; syncLabel(); }
} finally { if (epoch === musicEpoch) starting = false; }
}

function stop() {
++musicEpoch;
starting = false;
clearFade();
playing = false;
localStorage.setItem(KEY_ON, "0");
bgm.pause();
bgm.currentTime = 0;
syncLabel();
}

syncLabel();

window.gcMusicStop = stop;
btnMusic.onclick = async () => {
if (playing || starting) stop();
else await start();
};

if (bgmVol) {
bgmVol.addEventListener("input", () => {
const v = parseInt(bgmVol.value, 10);
const clamped = Math.max(0, Math.min(100, isFinite(v) ? v : 45));
localStorage.setItem(KEY_VOL, String(clamped));
if (playing) { clearFade(); bgm.volume = clamped / 100; }
});
}

window.gcMusicKick = async () => {
if (localStorage.getItem(KEY_ON) !== "1") return;
if (!playing) await start();
};

const firstKick = async () => { await window.gcMusicKick(); };

window.addEventListener("touchstart", firstKick, { once: true, passive: true });
window.addEventListener("click", firstKick, { once: true });
window.addEventListener("pointerdown", firstKick, { once: true });
window.addEventListener("keydown", firstKick, { once: true });
}
}

/* ---------------------------
BOOT
---------------------------- */
bindButtons();
const buildLabel = document.getElementById("clientBuild");
if (buildLabel) buildLabel.textContent = `Build ${CLIENT_BUILD}`;

function showGame(fromContinue = false) {
const title = document.getElementById("titleScreen");
const game  = document.getElementById("gameUI");

if (title) title.classList.remove("is-active");
if (game)  game.classList.add("is-active");

if (!fromContinue) {
localStorage.removeItem(SAVE_KEY);
localStorage.removeItem(OVERLAY_KEY);
STATE = defaultState();
OVERLAY = null;
} else {
STATE = loadState();
OVERLAY = loadOverlay();
// Also handle a pre-update save resumed inside the library.
revealLibrarian();
}

saveState();
render();
if (window.gcMusicKick) window.gcMusicKick();
}

(function initTitleScreen() {
const btnStart = document.getElementById("btnStart");
const btnCont  = document.getElementById("btnContinue");

function refreshContinueVisibility() {
const hasSaveNow = !!localStorage.getItem(SAVE_KEY);
if (btnCont) btnCont.style.display = hasSaveNow ? "" : "none";
return hasSaveNow;
}

refreshContinueVisibility();

if (btnStart) btnStart.addEventListener("click", () => {
  if (!localStorage.getItem(SAVE_KEY) || confirm("Begin a new story and replace the existing save?")) showGame(false);
});
if (btnCont)  btnCont.addEventListener("click", () => showGame(true));

window.addEventListener("keydown", (e) => {
if (e.repeat) return;
if (e.key !== "Enter") return;

// only handle Enter while still on title screen
const title = document.getElementById("titleScreen");
if (!title || !title.classList.contains("is-active")) return;

const hasSaveNow = refreshContinueVisibility();
showGame(hasSaveNow);
});
})();

// Handy in console:
window.getLegalIntents = getLegalIntents;
