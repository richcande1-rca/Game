// Gothic Chronicle: persistent, canonical scene artwork.
const BUILD = "1.1.0";
const ART_VERSION = "1";
const DAILY_LIMIT = 2;
const MODEL = "@cf/leonardo/phoenix-1.0";
const ROOMS = new Set(["gate","wallpath","servicedoor","kitchen","courtyard","foyer","library","sealedpassage","chapel","gallery","upperlanding","masterbed","nursery","crypt","cellar"]);
const ROOM_DESCRIPTIONS = {
  gate: "rusted iron entrance gate of an ancient estate",
  wallpath: "outer stone wall path",
  servicedoor: "old wooden service door",
  sealedpassage: "secret stone passage",
  upperlanding: "upper staircase landing",
  masterbed: "master bedroom"
};
const ALLOWED_ORIGIN = "https://richcande1-rca.github.io";

function withCors(response, origin) {
  const headers = new Headers(response.headers);
  if (origin === ALLOWED_ORIGIN) headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  headers.set("Vary", "Origin");
  return new Response(response.body, {status:response.status, headers});
}
function json(data, status=200) {
  return new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
}
function failure(error, status=503) { return json({ok:false,error},status); }
function scene(room, state="") {
  if (!ROOMS.has(room)) return null;
  const flags = new Set(state.split("|").filter(p=>p.startsWith("f:")).flatMap(p=>p.slice(2).split(",")).map(s=>s.trim()));
  const candle = flags.has("candle_lit");
  const character = room === "courtyard" && flags.has("courtyard_ghost_seen") ? "ghost" :
    room === "kitchen" && flags.has("butcher_seen") ? "butcher" : "empty";
  const variant = (candle ? "lit" : "dark") + "-" + character;
  const visualFlags = [candle && "candle_lit", character==="ghost" && "courtyard_ghost_seen", character==="butcher" && "butcher_seen"].filter(Boolean).sort();
  return {room,variant,flags:visualFlags,key:"art/v"+ART_VERSION+"/"+room+"/"+variant};
}
function sceneFromPath(path) {
  const m = /^\/scene\/v1\/([a-z]+)\/(dark|lit)-(empty|ghost|butcher)$/.exec(path);
  if (!m) return null;
  const [,room,lighting,character] = m;
  const s = scene(room,"f:"+[lighting==="lit"&&"candle_lit",character==="ghost"&&"courtyard_ghost_seen",character==="butcher"&&"butcher_seen"].filter(Boolean).join(","));
  return s && s.variant===lighting+"-"+character ? s : null;
}
function scenePath(s) { return "/scene/v"+ART_VERSION+"/"+s.room+"/"+s.variant; }

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
async function legacyUrl(origin,s) {
  const room=s.room,state="f:"+s.flags.join(",")+"|m:",seed=room,v="42";
  const hash=await sha256Hex(JSON.stringify({room,state,seed,v,w:768,h:768}));
  return origin+"/api/image/img_"+hash+".jpg?room="+encodeURIComponent(room)+"&state="+encodeURIComponent(state)+"&seed="+encodeURIComponent(seed)+"&v="+v;
}
function buildPrompt(s) {
  const room=s.room,st={flags:new Set(s.flags)};
        const roomKey = room.toLowerCase();
        const isCourtyard = roomKey.includes('courtyard');

        // ===== PROMPT BUILD =====
        const sceneLine = isCourtyard
          ? 'Scene: a moonlit gothic stone courtyard with a central cracked stone fountain clearly visible at center frame.'
          : `Scene: ${ROOM_DESCRIPTIONS[room] || room}.`;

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
// Conditional creation is atomic in R2. A failed/abandoned attempt still consumes
// a slot, so failures cannot bypass the budget. Never delete today's reservations.
async function claim(bucket,key,value) {
  return Boolean(await bucket.put(key,value,{onlyIf:new Headers({"If-None-Match":"*"})}));
}
async function reserve(bucket,s,day) {
  // One generation attempt per scene/day; also prevents concurrent duplicates.
  if (!await claim(bucket,"quota/"+day+"/scene/"+s.room+"/"+s.variant,"reserved")) return "already-attempted";
  for(let i=0;i<DAILY_LIMIT;i++){
    if(await claim(bucket,"quota/"+day+"/slot/"+i,s.key)) return "reserved";
  }
  return "daily-limit";
}
function imageType(bytes) {
  const a=new Uint8Array(bytes);
  if(a.length>=4&&a[0]===255&&a[1]===216&&a[2]===255) return "image/jpeg";
  if(a.length>=8&&a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71&&a[4]===13&&a[5]===10&&a[6]===26&&a[7]===10) return "image/png";
  if(a.length>=12&&a[0]===82&&a[1]===73&&a[2]===70&&a[3]===70&&a[8]===87&&a[9]===69&&a[10]===66&&a[11]===80) return "image/webp";
  return null;
}
function imageResponse(object,source) {
  return new Response(object.body,{headers:{
    "Content-Type":object.httpMetadata?.contentType || "image/jpeg",
    "Cache-Control":"public, max-age=31536000, immutable",
    "X-Gothic-Art-Source":source,
    "X-Content-Type-Options":"nosniff"
  }});
}
// First writer wins, even if an old edge-cache migration races a new generation.
// Always serve the actual persisted object, never an uncommitted candidate.
async function persist(bucket,s,bytes,source) {
  const contentType=imageType(bytes);
  if(!contentType) throw Error("Image result is not a supported image");
  await bucket.put(s.key,bytes,{onlyIf:new Headers({"If-None-Match":"*"}),httpMetadata:{contentType},customMetadata:{source}});
  const stored=await bucket.get(s.key);
  if(!stored) throw Error("Persistent image unavailable after write");
  return stored;
}
async function serveScene(s,env,url,ctx) {
  const bucket=env.SCENE_ART;
  if(!bucket) return failure("SCENE_ART binding missing");
  const cache=caches.default;
  const cacheKey=new Request(url.origin+scenePath(s));
  // This namespace has only responses that were saved to persistent storage.
  const hot=await cache.match(cacheKey);
  if(hot) return hot;
  const remember=(obj,source)=>{
    const response=imageResponse(obj,source);
    ctx.waitUntil(cache.put(cacheKey,response.clone()).catch(err=>console.warn("Edge cache write failed",err)));
    return response;
  };
  let stored=await bucket.get(s.key);
  if(stored) return remember(stored,"r2");
  // Rescue an existing canonical v42 edge image when available, at zero AI cost.
  const legacy=await cache.match(new Request(await legacyUrl(url.origin,s)));
  if(legacy&&legacy.ok){
    const bytes=await legacy.arrayBuffer();
    if(imageType(bytes)){
      stored=await persist(bucket,s,bytes,"legacy-cache");
      return remember(stored,"legacy-cache");
    }
  }
  if(env.ENABLE_LIVE_IMAGES!=="true"||!env.AI) return failure("Scene not stored; generation disabled");
  const day=new Date().toISOString().slice(0,10);
  const reservation=await reserve(bucket,s,day);
  if(reservation!=="reserved"){
    stored=await bucket.get(s.key);
    if(stored) return remember(stored,"r2");
    return failure(reservation==="daily-limit"?"Daily scene generation limit reached":"Scene generation already attempted today; try again later",429);
  }
  // Another request may have imported the art while we acquired a reservation.
  stored=await bucket.get(s.key);
  if(stored) return remember(stored,"r2");
  const seed=parseInt((await sha256Hex(s.room+"::"+s.variant)).slice(0,8),16)>>>0;
  const result=await env.AI.run(MODEL,{prompt:buildPrompt(s),seed,width:1024,height:1024,num_steps:25});
  const bytes=await new Response(result?.image||result).arrayBuffer();
  stored=await persist(bucket,s,bytes,"ai");
  return remember(stored,"generated");
}

export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url),origin=request.headers.get("Origin");
    const send=r=>withCors(r,origin);
    try{
      if(request.method==="OPTIONS") return send(new Response(null,{status:204}));
      if(request.method==="POST"&&url.pathname==="/api/generate") return send(failure("Legacy endpoint retired",410));
      if(request.method!=="GET") return send(failure("Method not allowed",405));
      if(url.pathname==="/") return send(new Response("Gothic Chronicle Images"));
      if(url.pathname==="/health") return send(json({ok:true,service:"gothic-chronicle-images",build:BUILD,artVersion:ART_VERSION,storageBound:!!env.SCENE_ART,aiBound:!!env.AI,generationEnabled:env.ENABLE_LIVE_IMAGES==="true",dailyLimit:DAILY_LIMIT}));
      if(url.pathname==="/image"||url.pathname.startsWith("/api/image/")){
        const s=scene((url.searchParams.get("room")||"").trim(),url.searchParams.get("state")||"");
        if(!s) return send(failure("Unknown room",400));
        if(url.searchParams.get("debug")==="1") return send(json({ok:true,room:s.room,variant:s.variant,key:s.key,prompt:buildPrompt(s)}));
        return send(new Response(null,{status:302,headers:{Location:url.origin+scenePath(s),"Cache-Control":"no-store"}}));
      }
      const s=sceneFromPath(url.pathname);
      if(!s) return send(failure("Not found",404));
      if(url.search) return send(new Response(null,{status:302,headers:{Location:url.origin+scenePath(s),"Cache-Control":"no-store"}}));
      return send(await serveScene(s,env,url,ctx));
    }catch(err){
      console.error("Gothic scene request failed",err);
      return send(failure("Image service temporarily unavailable"));
    }
  }
};
