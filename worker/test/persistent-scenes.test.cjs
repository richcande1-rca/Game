// Run: node --test worker/test/persistent-scenes.test.cjs (Node 20+)
// Mock Workers runtime; no real AI, Durable Object, or network calls.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../src/index.js"),"utf8");
const jpeg=new Uint8Array([255,216,255,217]);
function harness(){
  const art=new Map(),attempts=new Map(),edge=new Map(),tasks=[];
  let calls=0,syncs=0,fail=false,hold=null;
  const storage={
    transactionSync(fn){return fn();},
    async sync(){syncs++;},
    sql:{exec(query,...args){
      let rows=[];
      if(query.startsWith("CREATE TABLE")){}
      else if(query==="SELECT 1 FROM art WHERE key = ?"){if(art.has(args[0]))rows=[{one:1}];}
      else if(query==="SELECT 1 FROM attempts WHERE day = ? AND scene = ?"){if(attempts.get(args[0])?.has(args[1]))rows=[{one:1}];}
      else if(query==="SELECT COUNT(*) AS n FROM attempts WHERE day = ?"){rows=[{n:attempts.get(args[0])?.size||0}];}
      else if(query==="INSERT INTO attempts(day, scene) VALUES (?, ?)"){
        if(!attempts.has(args[0]))attempts.set(args[0],new Set());
        if(attempts.get(args[0]).has(args[1]))throw Error("duplicate reservation");
        attempts.get(args[0]).add(args[1]);
      }else if(query==="SELECT type, bytes FROM art WHERE key = ?"){if(art.has(args[0]))rows=[art.get(args[0])];}
      else if(query==="INSERT OR IGNORE INTO art(key, type, bytes) VALUES (?, ?, ?)"){
        if(!art.has(args[0]))art.set(args[0],{type:args[1],bytes:args[2]});
      }else throw Error("Unexpected SQL: "+query);
      return {toArray:()=>rows,one:()=>rows[0]};
    }}
  };
  const caches={default:{
    async match(req){return edge.get(req.url)?.clone();},
    async put(req,res){edge.set(req.url,res.clone());}
  }};
  const module=Function("caches","console",source.replace("export class GothicArt","class GothicArt").replace("export default {","const worker = {")+"\nreturn {worker,GothicArt,reserve,scene,buildPrompt,artKey,decodeImage,ROOMS,DAILY_LIMIT};")(caches,{log(){},warn(){},error(){}});
  const env={ENABLE_LIVE_IMAGES:"true",AI:{async run(model,input){
    assert.ok(syncs>0,"reservation must be synced before inference");
    assert.equal(model,"@cf/black-forest-labs/flux-1-schnell");
    assert.equal(input.steps,4);
    assert.ok(input.prompt.length<=2048);
    calls++;
    if(hold)await hold;
    if(fail)throw Error("quota exceeded");
    return jpeg;
  }}};
  let instance=new module.GothicArt({storage},env);
  env.GOTHIC_ART={idFromName:name=>name,get:id=>{
    assert.equal(id,"estate-art-v1");return {fetch:req=>instance.fetch(req)};
  }};
  async function get(route,init){
    const url=route.startsWith("https://")?route:"https://test.example"+route;
    const response=await module.worker.fetch(new Request(url,init),env,{waitUntil(p){tasks.push(p);}});
    await Promise.all(tasks.splice(0));return response;
  }
  async function sceneRequest(room,state=""){
    const res=await get("/image?room="+room+"&state="+encodeURIComponent(state));
    assert.equal(res.status,302);
    return get(res.headers.get("location"));
  }
  return {get,sceneRequest,env,edge,art,attempts,storage,module,get calls(){return calls;},
    fail(){fail=true;},hold(p){hold=p;},restart(){instance=new module.GothicArt({storage},env);}};
}
test("canonical identities: 15 rooms, 3 encounters, 4 physical transitions and combined library state; no candle or incidental flags",async()=>{
  const h=harness(),ids=new Set();
  for(const room of h.module.ROOMS){
    for(const state of ["","f:candle_lit","f:courtyard_ghost_seen","f:butcher_seen","f:gate_unlocked","f:service_unlocked","f:seal_placed","f:librarian_seen","f:seal_placed,librarian_seen","f:crypt_unlocked","f:unrelated|m:note","f:gate_unlocked,service_unlocked,seal_placed,crypt_unlocked,courtyard_ghost_seen,butcher_seen,candle_lit"]){
      const res=await h.get("/image?room="+room+"&state="+encodeURIComponent(state)+"&v=999&seed=random");
      assert.equal(res.status,302);ids.add(res.headers.get("location"));
    }
  }
  assert.equal(ids.size,23);
  assert.equal((await h.get("/image?room=unknown")).status,400);
  assert.equal(h.calls,0);
  for(const room of h.module.ROOMS)for(const state of ["","f:courtyard_ghost_seen,butcher_seen,candle_lit,gate_unlocked,service_unlocked,seal_placed,crypt_unlocked"]){
    assert.ok(h.module.buildPrompt(h.module.scene(room,state)).length<=2048);
  }
});
test("stored art survives edge eviction, object restart and disabled inference",async()=>{
  const h=harness();
  const first=await h.sceneRequest("gate");
  assert.equal(first.status,200);
  assert.deepEqual(new Uint8Array(await first.arrayBuffer()),jpeg);
  assert.equal(first.headers.get("x-gothic-cache"),"GENERATED");
  const cached=await h.sceneRequest("gate");
  assert.equal(cached.headers.get("x-gothic-cache"),"EDGE");
  h.edge.clear();h.restart();h.env.ENABLE_LIVE_IMAGES="false";
  const stored=await h.sceneRequest("gate");
  assert.equal(stored.status,200);
  assert.equal(stored.headers.get("x-gothic-cache"),"STORED");
  assert.deepEqual(new Uint8Array(await stored.arrayBuffer()),jpeg);
  assert.equal(h.calls,1);
});
test("concurrent same-scene calls spend only one inference",async()=>{
  const h=harness();let release;
  h.hold(new Promise(resolve=>{release=resolve;}));
  const pending=h.sceneRequest("gate");
  // Await a bounded number of microtask turns until the mock AI is entered.
  for(let i=0;i<100&&h.calls===0;i++)await Promise.resolve();
  try{
    assert.equal(h.calls,1);
    const duplicate=await h.sceneRequest("gate","f:candle_lit");
    assert.equal(duplicate.status,429);
    assert.equal(h.calls,1);
  }finally{release();}
  assert.equal((await pending).status,200);
  assert.equal((await h.sceneRequest("gate")).status,200);
  assert.equal(h.calls,1);
});
test("failed inference is reserved, not retried the same day",async()=>{
  const h=harness();h.fail();
  const first=await h.sceneRequest("gate");
  assert.equal(first.status,503);
  assert.equal((await first.json()).reason,"AI quota or rate limit");
  assert.equal((await h.sceneRequest("gate")).status,429);
  assert.equal(h.calls,1);assert.equal(h.art.size,0);assert.equal(h.edge.size,0);
});
test("daily cap, UTC date rollover and stored precedence",()=>{
  const h=harness(),{reserve,DAILY_LIMIT}=h.module;
  for(let i=0;i<DAILY_LIMIT;i++)assert.equal(reserve(h.storage,"2026-11-28","test"+i),"reserved");
  assert.equal(reserve(h.storage,"2026-11-28","test0"),"already-attempted");
  assert.equal(reserve(h.storage,"2026-11-28","overflow"),"daily-limit");
  assert.equal(reserve(h.storage,"2026-11-29","test0"),"reserved");
  h.art.set("existing",{type:"image/jpeg",bytes:jpeg.buffer});
  assert.equal(reserve(h.storage,"2026-11-28","existing"),"stored");
});
test("missing storage and disabled generation fail closed; debug/health are free",async()=>{
  const h=harness();h.env.ENABLE_LIVE_IMAGES="false";
  assert.equal((await h.sceneRequest("gate")).status,503);
  delete h.env.GOTHIC_ART;
  assert.equal((await h.sceneRequest("gate")).status,503);
  const debug=await h.get("/image?room=courtyard&state=f:courtyard_ghost_seen&debug=1");
  assert.equal(debug.status,200);
  assert.match((await debug.json()).prompt,/mourning ghost/);
  const health=await h.get("/health");
  assert.equal((await health.json()).storageBound,false);
  assert.equal(h.calls,0);
});
test("CORS, method checks, canonical legacy redirect and image decoder",async()=>{
  const h=harness();
  const res=await h.get("/image?room=gate",{headers:{Origin:"https://richcande1-rca.github.io"}});
  assert.equal(res.headers.get("access-control-allow-origin"),"https://richcande1-rca.github.io");
  assert.equal((await h.get("/image?room=gate",{method:"OPTIONS"})).status,204);
  assert.equal((await h.get("/image?room=gate",{method:"POST"})).status,405);
  const legacy=await h.get("/schnell/schnell-test-2/gate?state=f:candle_lit");
  assert.equal(legacy.status,302);
  assert.equal(legacy.headers.get("location"),res.headers.get("location"));
  assert.equal((await h.module.decodeImage({image:jpeg})).type,"image/jpeg");
  await assert.rejects(h.module.decodeImage(new Uint8Array([1,2,3])),/unrecognized image/);
  assert.equal(h.calls,0);
});

test("physical transitions have distinct permanent keys and reuse existing art",async()=>{
  const h=harness();
  for(const [room,flag,description] of [
    ["gate","gate_unlocked","swung visibly open"],
    ["servicedoor","service_unlocked","slightly ajar"],
    ["library","seal_placed","slid aside"],
    ["chapel","crypt_unlocked","open wooden trapdoor"]
  ]){
    const original=h.module.scene(room);
    const changed=h.module.scene(room,"f:"+flag+",candle_lit|m:unrelated");
    assert.equal(h.module.artKey(original),"schnell-art-1/"+room+"/f:|m:");
    assert.equal(h.module.artKey(changed),"schnell-art-1/"+room+"/f:"+flag+"|m:");
    assert.ok(h.module.buildPrompt(changed).includes(description));
    const before=h.calls;
    assert.equal((await h.sceneRequest(room)).status,200);
    assert.equal((await h.sceneRequest(room,"f:"+flag)).status,200);
    assert.equal(h.calls,before+2);
    h.edge.clear();h.restart();
    assert.equal((await h.sceneRequest(room,"f:"+flag+",candle_lit")).headers.get("x-gothic-cache"),"STORED");
    assert.equal((await h.sceneRequest(room)).headers.get("x-gothic-cache"),"STORED");
    assert.equal(h.calls,before+2);
  }
});

test("nursery revision uses its own permanent cache identity without touching other artwork",async()=>{
  const h=harness();
  const old="schnell-art-1/nursery/f:|m:";
  const current="schnell-art-2/nursery/f:|m:";
  h.art.set(old,{type:"image/jpeg",bytes:new Uint8Array([255,216,255,1,217]).buffer});
  const debug=await h.get("/image?room=nursery&debug=1");
  const prompt=(await debug.json()).prompt;
  for(const detail of ["rocking cradle","porcelain dolls","coffin-shaped music box","Victorian","light dust haze"])assert.ok(prompt.includes(detail));
  const legacy=await h.get("/schnell/schnell-art-1/nursery?state=f%3A%7Cm%3A");
  assert.equal(legacy.status,302);
  assert.match(legacy.headers.get("location"),/\/schnell\/schnell-art-2\/nursery\?/);
  assert.equal(h.calls,0);
  assert.equal(h.module.artKey(h.module.scene("nursery","f:candle_lit")),current);
  assert.equal((await h.sceneRequest("nursery")).headers.get("x-gothic-cache"),"GENERATED");
  assert.equal((await h.sceneRequest("nursery","f:candle_lit")).headers.get("x-gothic-cache"),"EDGE");
  h.edge.clear();h.restart();
  assert.equal((await h.sceneRequest("nursery")).headers.get("x-gothic-cache"),"STORED");
  assert.equal(h.calls,1);
  assert.equal(h.art.size,2);
  assert.deepEqual(new Uint8Array(h.art.get(old).bytes),new Uint8Array([255,216,255,1,217]));
  assert.ok(h.art.has(current));
  const other=await h.get("/schnell/schnell-art-2/gate");
  assert.equal(other.status,302);
  assert.match(other.headers.get("location"),/\/schnell\/schnell-art-1\/gate\?/);
  assert.equal(h.calls,1);
  assert.equal((await (await h.get("/health")).json()).nurseryArtRevision,2);
});

test("Librarian persists independently of the seal puzzle and preserves previous library artwork",async()=>{
  const h=harness();
  for(const [state,key] of [["","f:|m:"],["f:seal_placed","f:seal_placed|m:"],["f:librarian_seen","f:librarian_seen|m:"],["f:seal_placed,librarian_seen,candle_lit","f:librarian_seen,seal_placed|m:"]]){
    const s=h.module.scene("library",state);
    assert.equal(h.module.artKey(s),"schnell-art-1/library/"+key);
    const prompt=h.module.buildPrompt(s);
    assert.equal(prompt.includes("elderly Victorian librarian"),state.includes("librarian_seen"));
    assert.equal(prompt.includes("slid aside"),state.includes("seal_placed"));
    assert.ok(prompt.length<=2048);
    assert.equal((await h.sceneRequest("library",state)).status,200);
  }
  assert.equal(h.calls,4);assert.equal(h.art.size,4);
  h.edge.clear();h.restart();
  for(const state of ["","f:seal_placed","f:librarian_seen","f:librarian_seen,seal_placed"])assert.equal((await h.sceneRequest("library",state)).headers.get("x-gothic-cache"),"STORED");
  assert.equal(h.calls,4);
  assert.equal(h.module.artKey(h.module.scene("gate","f:librarian_seen")),"schnell-art-1/gate/f:|m:");
  const health=await (await h.get("/health")).json();
  assert.equal(health.sceneVariants,23);assert.equal(health.librarianEncounter,true);
});
