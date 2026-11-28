// Run: node --test worker/test/persistent-scenes.test.cjs (Node 20+)
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {webcrypto}=require("node:crypto");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../src/index.js"),"utf8");
const jpeg=new Uint8Array([255,216,255,217]);
function harness(){
  const objects=new Map(),edge=new Map(),tasks=[];
  const bucket={
    async put(key,value,options={}){
      if(options.onlyIf?.get("If-None-Match")==="*"&&objects.has(key))return null;
      objects.set(key,{value,httpMetadata:options.httpMetadata,customMetadata:options.customMetadata});
      return {key};
    },
    async get(key){
      const o=objects.get(key);
      return o?{body:o.value,httpMetadata:o.httpMetadata}:null;
    }
  };
  const caches={default:{
    async match(req){return edge.get(req.url)?.clone();},
    async put(req,res){edge.set(req.url,res.clone());}
  }};
  const worker=Function("crypto","caches",source.replace("export default {","return {"))(webcrypto,caches);
  let calls=0;
  const env={SCENE_ART:bucket,ENABLE_LIVE_IMAGES:"true",AI:{async run(){calls++;return jpeg;}}};
  async function get(route){
    const response=await worker.fetch(new Request("https://test.example"+route),env,{waitUntil(p){tasks.push(p);}});
    await Promise.all(tasks.splice(0));
    return response;
  }
  return {get,env,edge,objects,get calls(){return calls;}};
}
test("canonical redirects ignore unrelated state, version and seed",async()=>{
  const h=harness();
  const a=await h.get("/image?room=gate&state=f:gate_unlocked|m:note&v=42");
  const b=await h.get("/image?room=gate&seed=random&v=999");
  assert.equal(a.headers.get("location"),b.headers.get("location"));
  assert.equal(a.headers.get("location"),"https://test.example/scene/v1/gate/dark-empty");
  assert.equal((await h.get("/image?room=unknown")).status,400);
  assert.equal((await h.get("/scene/v1/gate/dark-ghost")).status,404);
  assert.equal(h.calls,0);
});
test("stored art survives edge-cache eviction without new inference",async()=>{
  const h=harness();
  const first=await h.get("/scene/v1/gate/dark-empty");
  assert.equal(first.status,200);
  assert.deepEqual(new Uint8Array(await first.arrayBuffer()),jpeg);
  h.edge.clear();
  h.env.ENABLE_LIVE_IMAGES="false";
  const second=await h.get("/scene/v1/gate/dark-empty");
  assert.equal(second.status,200);
  assert.equal(second.headers.get("x-gothic-art-source"),"r2");
  assert.deepEqual(new Uint8Array(await second.arrayBuffer()),jpeg);
  assert.equal(h.calls,1);
});
test("concurrent generation is limited to two attempts and deduplicated",async()=>{
  const h=harness();
  const out=await Promise.all(["gate","gate","library","kitchen"].map(room=>h.get("/scene/v1/"+room+"/dark-empty")));
  assert.equal(h.calls,2);
  assert.ok(out.some(r=>r.status===429));
  assert.equal([...h.objects.keys()].filter(k=>k.startsWith("art/")).length,2);
});
test("generation fails closed without storage or opt-in",async()=>{
  const h=harness();
  h.env.ENABLE_LIVE_IMAGES="false";
  assert.equal((await h.get("/scene/v1/gate/dark-empty")).status,503);
  delete h.env.SCENE_ART;
  assert.equal((await h.get("/scene/v1/gate/dark-empty")).status,503);
  assert.equal(h.calls,0);
});
test("debug is inference free",async()=>{
  const h=harness();
  const res=await h.get("/image?room=courtyard&state=f:courtyard_ghost_seen&debug=1");
  assert.equal(res.status,200);
  assert.equal((await res.json()).variant,"dark-ghost");
  assert.equal(h.calls,0);
});
