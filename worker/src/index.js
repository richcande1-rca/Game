// Gothic Chronicle persistent Schnell Worker. SQLite Durable Object; no R2.
// One global object owns artwork and generation reservations.
const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const STEPS = 4;
const VERSION = "schnell-art-1";
// Revise only the nursery: all other canonical URLs and SQLite keys stay identical.
const NURSERY_VERSION = "schnell-art-2";
function artVersion(room){return room==="nursery"?NURSERY_VERSION:VERSION;}
const DAILY_LIMIT = 24;
const MAX_IMAGE_BYTES = 1800000;
const ROOMS = new Set(["gate","wallpath","servicedoor","kitchen","courtyard","foyer","library","sealedpassage","chapel","gallery","upperlanding","masterbed","nursery","crypt","cellar"]);
function scene(room,state="") {
  if(!ROOMS.has(room))return null;
  const flags=new Set(state.split("|").filter(p=>p.startsWith("f:")).flatMap(p=>p.slice(2).split(",")).map(s=>s.trim()));
  const selected=[room==="courtyard"&&flags.has("courtyard_ghost_seen")&&"courtyard_ghost_seen",room==="kitchen"&&flags.has("butcher_seen")&&"butcher_seen",room==="gate"&&flags.has("gate_unlocked")&&"gate_unlocked",room==="servicedoor"&&flags.has("service_unlocked")&&"service_unlocked",room==="library"&&flags.has("seal_placed")&&"seal_placed",room==="library"&&flags.has("librarian_seen")&&"librarian_seen",room==="chapel"&&flags.has("crypt_unlocked")&&"crypt_unlocked"].filter(Boolean).sort();
  return {room,flags:selected,state:"f:"+selected.join(",")+"|m:"};
}
function buildPrompt(s){
  const room=s.room,st={flags:new Set(s.flags)};
  if(room==="nursery")return "Ultra realistic cinematic gothic horror, abandoned late-Victorian children's nursery inside a country estate. Wide interior view from the doorway. An empty carved wooden rocking cradle with aged white linen is the clear central subject, fully visible on a worn wooden floor. Dusty porcelain dolls and a small wooden rocking horse and blocks are carefully arranged around the cradle. A little closed dark wooden coffin-shaped music box rests on a low side table. Faded floral wallpaper, peeling plaster, heavy old curtains, antique wooden furniture. Soft cold moonlight from a tall curtained window reveals recognizable furniture and toys, subtle deep shadows, extremely light dust haze only. The room is eerie but readable. No people, no electric lighting, no modern objects, no text or watermark.";
        const roomKey = room.toLowerCase();
        const isCourtyard = roomKey.includes('courtyard');

        // ===== PROMPT BUILD =====
        const sceneLine = isCourtyard
          ? 'Scene: a moonlit gothic stone courtyard with a central cracked stone fountain clearly visible at center frame.'
          : `Scene: ${room}.`;

        let prompt =
          'Ultra realistic cinematic gothic horror. ' +
          `${sceneLine} ` +
          'Fog, moonlight, ancient stone, dramatic shadows. ' +
          'High detail, cinematic lighting, moody atmosphere. ' +
          'No text, no watermark, no modern objects. ';

        // Courtyard anchor
        if (isCourtyard) {
          prompt +=
            ' The central cracked stone fountain MUST be clearly visible and centered; ' +
            'wet cobblestones, ivy-covered walls, weathered statues, wrought-iron gate in distance. ' +
            'Keep consistent layout across renders.';
        }

        // Physical transitions have separate persistent identities; existing art stays unchanged.
        if (room === "gate" && st.flags.has("gate_unlocked")) {
          prompt += " A tall pair of ornate rusted wrought-iron gate leaves is swung visibly open to either side of the entrance. Both leaves remain visible. A clear unobstructed central stone path leads through the open gateway toward the moonlit estate, framed by old stone pillars, drifting blue-green fog and dark trees. No closed gate across the path. ";
        }
        if (room === "servicedoor" && st.flags.has("service_unlocked")) {
          prompt += " The narrow weathered wooden service door is unlocked, slightly ajar, with a visible gap into the dark kitchen. The old iron latch and scratched wood remain visible; keep the surrounding ancient stone and moonlit exterior. ";
        }
        if (room === "library" && st.flags.has("seal_placed")) {
          prompt += " A silver seal rests on an old lectern among towering dusty bookshelves. Behind the lectern, a section of stone wall has visibly slid aside, revealing an open narrow stone passage into shadow. The exposed passage entrance is clearly visible in the same library scene. ";
        }
        if (room === "chapel" && st.flags.has("crypt_unlocked")) {
          prompt += " In the abandoned private chapel beside the stained altar, an open wooden trapdoor in the stone floor clearly reveals descending stone steps into a dark crypt. The raised trapdoor lid, altar, and ancient chapel interior are all visible. ";
        }

        // The librarian stays visible both before and after opening the passage.
        if (room === "library" && st.flags.has("librarian_seen")) {
          prompt += " A thin elderly Victorian librarian is clearly visible seated behind a worn wooden writing desk, slightly right of center, head and torso fully visible. Round antique spectacles, sunken pale face, moth-eaten dark velvet coat, ink-stained fingers turning a page of a large ledger. Towering dusty wooden bookshelves and the separate lectern remain visible. His quiet gaze is uncanny but nonthreatening. Interior of a grand Victorian library, readable furniture, restrained haze. ";
          if(st.flags.has("seal_placed"))prompt += " The open secret stone passage behind the lectern is clearly visible on the left, not hidden by the librarian or desk. ";
        }

        // Global candle lighting modifier
        if (st.flags.has('candle_lit')) {
          prompt +=
            ' Add warm candlelight and subtle amber highlights throughout the scene, ' +
            ' with deeper shadow contrast, gentle practical-light glow, ' +
            ' and richer illuminated details against the surrounding darkness. ';
        }

        // Ghost positioning (SAFE ZONE — visible, not cropped, not centered)
        if (isCourtyard && st.flags.has('courtyard_ghost_seen')) {
          prompt +=
            ' A tall mourning ghost is clearly present as a primary subject in the scene. ' +
            ' She stands beside the central cracked fountain, slightly off-center, fully visible in frame. ' +
            ' Her form is a translucent human silhouette, surrounded by an ethereal mist.' +
            ' The figure is pale and spectral, with moonlight passing through her body revealing the courtyard behind her. ' +
            ' Her outline is stable and clearly humanoid, though facial features remain indistinct and shadowed. ' +
            ' Thin wisps of mist trail from the edges of her form as if her body is slowly fading into the night air. ' +
            ' She stands quietly beside the fountain as if remembering something long lost. ' +
            ' The apparition must remain separate from the fountain and surrounding fog. ' +
            ' Full figure visible in frame, not cropped and not obscured. ';

          if (st.flags.has('candle_lit')) {
            prompt +=
              ' Warm candlelight softly illuminates parts of the apparition, creating subtle amber highlights along the edges of her fading form while moonlight still passes through her translucent body. ';
          }
        }

        // Butcher positioning (SAFE ZONE — visible, not cropped, not centered)
        if (roomKey.includes('kitchen') && st.flags.has('butcher_seen')) {
          prompt +=
            ' A sinister gothic butcher is clearly present ' +
            ' as a primary subject in the scene. ' +
            ' He stands slightly RIGHT OF CENTER near a wooden preparation block ' +
            ' beneath the cold hearth, fully visible in frame, ' +
            ' not cropped and not obscured. ' +
            ' He is tall and broad-shouldered, wearing a dark butcher apron, ' +
            ' with pale wax-like skin and an unreadable expression. ' +
            ' His posture is calm, deliberate, and unsettling. ' +
            ' One hand rests near a heavy cleaver or carving blade, ' +
            ' but he is not attacking and not in an action pose. ' +
            ' Hanging hooks, old iron tools, and shadowed kitchen details remain visible around him. ' +
            ' The atmosphere should feel tense, cinematic, and deeply uncanny, ' +
            ' as if he had been standing there silently for some time. ' +
            ' No cartoon gore, no exaggerated slasher styling. ';
        }


  return prompt;
}
function canonical(url,s) {
  return url.origin+"/schnell/"+artVersion(s.room)+"/"+s.room+"?state="+encodeURIComponent(s.state);
}
async function decodeImage(result){
  let value=result?.image ?? result?.result?.image ?? result;
  if(value instanceof Response){
    if(!value.ok)throw Error("AI returned HTTP "+value.status);
    if((value.headers.get("Content-Type")||"").includes("json"))return decodeImage(await value.json());
    value=await value.arrayBuffer();
  }
  let bytes;
  if(typeof value==="string"&&value){
    const encoded=value.replace(/^data:image\/[a-z0-9.+-]+;base64,/i,"").replace(/\s/g,"");
    bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
  }else if(value instanceof ArrayBuffer){
    bytes=new Uint8Array(value);
  }else if(ArrayBuffer.isView(value)){
    bytes=new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
  }else if(value instanceof ReadableStream){
    bytes=new Uint8Array(await new Response(value).arrayBuffer());
  }else{
    throw Error("AI response did not contain image data");
  }
  let type;
  if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)type="image/jpeg";
  else if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))type="image/png";
  else if(bytes.length>=12&&[82,73,70,70].every((b,i)=>bytes[i]===b)&&[87,69,66,80].every((b,i)=>bytes[8+i]===b))type="image/webp";
  else throw Error("AI returned unrecognized image bytes");
  return {bytes,type};
}
function diagnostic(err,stage){
  // Do not expose credentials, request payloads or arbitrary upstream messages.
  const message=String(err?.message||err||"");
  const code=message.match(/\b(?:AiError|AIError|InferenceError):?\s*([0-9]{4,5})\b/i)?.[1] ??
    (/^\d{3,5}$/.test(String(err?.code??""))?String(err.code):null);
  let reason="See Worker log for full exception";
  if(stage==="inference"){
    if(/quota|neurons|rate.limit|too many requests|daily limit|\b429\b/i.test(message))reason="AI quota or rate limit";
    else if(/model.*(?:not found|unavailable|deprecated|unsupported)|unknown model/i.test(message))reason="Model unavailable";
    else if(/unauthori[sz]ed|forbidden|permission|\b401\b|\b403\b/i.test(message))reason="AI authorization or permission error";
    else if(/timeout|timed out|overload/i.test(message))reason="AI timeout or overload";
    else if(/invalid|schema|parameter|validation/i.test(message))reason="AI input validation error";
    else reason="Workers AI inference threw an exception";
  }else if(stage==="decode"){
    reason=/unrecognized image bytes/.test(message)?"Unrecognized image format":/did not contain image/.test(message)?"Missing image data":"Image decoding failed";
  }
  return {error:"Schnell image generation failed",build:VERSION,stage,reason,...(code?{code}:{})};
}
function cors(res,request){
  const headers=new Headers(res.headers);
  if(request.headers.get("Origin")==="https://richcande1-rca.github.io")headers.set("Access-Control-Allow-Origin","https://richcande1-rca.github.io");
  headers.set("Access-Control-Allow-Methods","GET, OPTIONS");
  headers.set("Access-Control-Expose-Headers","Server-Timing, X-Gothic-Cache, X-Gothic-Model");
  headers.set("Vary","Origin");
  return new Response(res.body,{status:res.status,headers});
}
function json(data,status=200){return Response.json(data,{status,headers:{"Cache-Control":"no-store"}});}
// The synchronous transaction commits a reservation before any inference.
// A failed or interrupted attempt still counts; no duplicate attempt per scene/day.
function reserve(storage,day,key){
  return storage.transactionSync(()=>{
    const sql=storage.sql;
    if(sql.exec("SELECT 1 FROM art WHERE key = ?",key).toArray().length)return "stored";
    if(sql.exec("SELECT 1 FROM attempts WHERE day = ? AND scene = ?",day,key).toArray().length)return "already-attempted";
    const count=sql.exec("SELECT COUNT(*) AS n FROM attempts WHERE day = ?",day).one().n;
    if(count>=DAILY_LIMIT)return "daily-limit";
    sql.exec("INSERT INTO attempts(day, scene) VALUES (?, ?)",day,key);
    return "reserved";
  });
}
function artKey(s){return artVersion(s.room)+"/"+s.room+"/"+s.state;}
function imageResponse(row,source,elapsed){
  const headers=new Headers({"Content-Type":row.type,"Cache-Control":"public, max-age=31536000, immutable","X-Gothic-Cache":source,"X-Gothic-Model":MODEL,"X-Content-Type-Options":"nosniff"});
  if(elapsed!==undefined)headers.set("Server-Timing","ai;dur="+elapsed);
  return new Response(row.bytes,{headers});
}
export class GothicArt {
  constructor(ctx,env){
    this.storage=ctx.storage;
    this.env=env;
    const sql=this.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS art (key TEXT PRIMARY KEY, type TEXT NOT NULL, bytes BLOB NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS attempts (day TEXT NOT NULL, scene TEXT NOT NULL, PRIMARY KEY(day, scene))");
  }
  read(key){return this.storage.sql.exec("SELECT type, bytes FROM art WHERE key = ?",key).toArray()[0];}
  async fetch(request){
    const url=new URL(request.url);
    const match=/^\/schnell\/(schnell-art-[12])\/([a-z]+)$/.exec(url.pathname);
    const s=match&&scene(match[2],url.searchParams.get("state")||"");
    if(!s||match[1]!==artVersion(s.room)||request.method!=="GET")return json({error:"Invalid scene"},400);
    const key=artKey(s);
    let stage="storage";
    try{
      let row=this.read(key);
      if(row)return imageResponse(row,"STORED");
      if(!this.env.AI)return json({error:"AI binding missing"},503);
      if(this.env.ENABLE_LIVE_IMAGES!=="true")return json({error:"Generation disabled"},503);
      const prompt=buildPrompt(s);
      if(prompt.length>2048)return json({error:"Prompt exceeds Schnell limit"},400);
      const day=new Date().toISOString().slice(0,10);
      const result=reserve(this.storage,day,key);
      if(result==="stored"){
        row=this.read(key);
        if(!row)throw Error("Stored art missing");
        return imageResponse(row,"STORED");
      }
      if(result!=="reserved")return json({error:result==="daily-limit"?"Daily generation limit reached":"Scene already attempted today or currently generating",dailyLimit:DAILY_LIMIT},429);
      // Commit reservation before spending neurons, even if the request disconnects.
      await this.storage.sync();
      stage="inference";
      const begin=Date.now();
      const generated=await this.env.AI.run(MODEL,{prompt,steps:STEPS});
      const elapsed=Date.now()-begin;
      stage="decode";
      const {bytes,type}=await decodeImage(generated);
      if(bytes.byteLength>MAX_IMAGE_BYTES)throw Error("Artwork exceeds storage size limit");
      stage="storage";
      const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
      this.storage.sql.exec("INSERT OR IGNORE INTO art(key, type, bytes) VALUES (?, ?, ?)",key,type,buffer);
      await this.storage.sync();
      row=this.read(key);
      if(!row)throw Error("Artwork write failed");
      console.log(JSON.stringify({model:MODEL,room:s.room,state:s.state,inferenceMs:elapsed,bytes:bytes.byteLength}));
      return imageResponse(row,"GENERATED",elapsed);
    }catch(err){
      console.error("Gothic artwork failed",stage,err);
      return json(diagnostic(err,stage),503);
    }
  }
}
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url),send=res=>cors(res,request);
    try{
      if(request.method==="OPTIONS")return send(new Response(null,{status:204}));
      if(request.method!=="GET")return send(json({error:"Method not allowed"},405));
      if(url.pathname==="/health")return send(json({ok:true,build:VERSION,model:MODEL,steps:STEPS,aiBound:!!env.AI,storageBound:!!env.GOTHIC_ART,generationEnabled:env.ENABLE_LIVE_IMAGES==="true",dailyLimit:DAILY_LIMIT,sceneVariants:23,nurseryArtRevision:2,librarianEncounter:true}));
      if(url.pathname==="/")return send(json({service:"Gothic persistent art",model:MODEL}));
      const state=url.searchParams.get("state")||"";
      if(url.pathname==="/image"||url.pathname.startsWith("/api/image/")){
        const s=scene((url.searchParams.get("room")||"").trim(),state);
        if(!s)return send(json({error:"Unknown room"},400));
        if(url.searchParams.get("debug")==="1")return send(json({model:MODEL,steps:STEPS,room:s.room,prompt:buildPrompt(s)}));
        return send(new Response(null,{status:302,headers:{Location:canonical(url,s),"Cache-Control":"no-store"}}));
      }
      // Accept old Schnell redirects, but always canonicalize the image identity.
      const match=/^\/schnell\/(?:schnell-test-[12]|schnell-art-[12])\/([a-z]+)$/.exec(url.pathname);
      const s=match&&scene(match[1],state);
      if(!s)return send(json({error:"Not found"},404));
      const address=canonical(url,s);
      if(url.href!==address)return send(new Response(null,{status:302,headers:{Location:address,"Cache-Control":"no-store"}}));
      if(!env.GOTHIC_ART)return send(json({error:"GOTHIC_ART binding missing; deploy using Wrangler"},503));
      const key=new Request(address);
      try{
        const cached=await caches.default.match(key);
        if(cached){
          const headers=new Headers(cached.headers);
          headers.set("X-Gothic-Cache","EDGE");
          headers.delete("Server-Timing");
          return send(new Response(cached.body,{headers}));
        }
      }catch(err){console.warn("Cache read failed",err);}
      const stub=env.GOTHIC_ART.get(env.GOTHIC_ART.idFromName("estate-art-v1"));
      const response=await stub.fetch(new Request(address));
      if(response.ok){
        try{
          const copy=response.clone();
          ctx.waitUntil(caches.default.put(key,copy).catch(err=>console.warn("Cache write failed",err)));
        }catch(err){console.warn("Cache scheduling failed",err);}
      }
      return send(response);
    }catch(err){
      console.error("Gothic request failed",err);
      return send(json(diagnostic(err,"routing"),503));
    }
  }
};
