// Temporary FLUX.1 Schnell test Worker. Original Gothic prompts unchanged.
// No R2, paid services, or frontend changes. Deploy only to a free-plan Worker.
const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const STEPS = 4;
const VERSION = "schnell-test-1";
const ROOMS = new Set(["gate","wallpath","servicedoor","kitchen","courtyard","foyer","library","sealedpassage","chapel","gallery","upperlanding","masterbed","nursery","crypt","cellar"]);
function scene(room,state="") {
  if(!ROOMS.has(room))return null;
  const flags=new Set(state.split("|").filter(p=>p.startsWith("f:")).flatMap(p=>p.slice(2).split(",")).map(s=>s.trim()));
  const selected=[flags.has("candle_lit")&&"candle_lit",room==="courtyard"&&flags.has("courtyard_ghost_seen")&&"courtyard_ghost_seen",room==="kitchen"&&flags.has("butcher_seen")&&"butcher_seen"].filter(Boolean).sort();
  return {room,flags:selected,state:"f:"+selected.join(",")+"|m:"};
}
function buildPrompt(s){
  const room=s.room,st={flags:new Set(s.flags)};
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
  return url.origin+"/schnell/"+VERSION+"/"+s.room+"?state="+encodeURIComponent(s.state);
}
function decodeImage(result){
  if(typeof result?.image!=="string"||!result.image)throw Error("Expected base64 image");
  const bytes=Uint8Array.from(atob(result.image),ch=>ch.charCodeAt(0));
  if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error("Expected JPEG image");
  return bytes;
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
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url),send=res=>cors(res,request);
    try {
      if(request.method==="OPTIONS")return send(new Response(null,{status:204}));
      if(request.method!=="GET")return send(json({error:"Method not allowed"},405));
      if(url.pathname==="/health")return send(json({ok:true,build:VERSION,model:MODEL,steps:STEPS,aiBound:!!env.AI}));
      if(url.pathname==="/")return send(json({service:"Gothic Schnell test",model:MODEL}));
      const state=url.searchParams.get("state")||"";
      if(url.pathname==="/image"||url.pathname.startsWith("/api/image/")){
        const s=scene((url.searchParams.get("room")||"").trim(),state);
        if(!s)return send(json({error:"Unknown room"},400));
        if(url.searchParams.get("debug")==="1")return send(json({model:MODEL,steps:STEPS,room:s.room,prompt:buildPrompt(s)}));
        return send(new Response(null,{status:302,headers:{Location:canonical(url,s),"Cache-Control":"no-store"}}));
      }
      const match=/^\/schnell\/schnell-test-1\/([a-z]+)$/.exec(url.pathname);
      const s=match&&scene(match[1],state);
      if(!s)return send(json({error:"Not found"},404));
      const address=canonical(url,s);
      if(url.href!==address)return send(new Response(null,{status:302,headers:{Location:address,"Cache-Control":"no-store"}}));
      const key=new Request(address);
      const cached=await caches.default.match(key);
      if(cached){
        const headers=new Headers(cached.headers);
        headers.set("X-Gothic-Cache","HIT");
        headers.delete("Server-Timing");
        return send(new Response(cached.body,{headers}));
      }
      if(!env.AI)return send(json({error:"AI binding missing"},503));
      const prompt=buildPrompt(s);
      if(prompt.length>2048)return send(json({error:"Prompt exceeds Schnell limit"},400));
      const begin=Date.now();
      const result=await env.AI.run(MODEL,{prompt,steps:STEPS});
      const elapsed=Date.now()-begin;
      const bytes=decodeImage(result);
      console.log(JSON.stringify({model:MODEL,room:s.room,state:s.state,inferenceMs:elapsed,bytes:bytes.length}));
      const response=new Response(bytes,{headers:{"Content-Type":"image/jpeg","Cache-Control":"public, max-age=86400","X-Gothic-Model":MODEL}});
      ctx.waitUntil(caches.default.put(key,response.clone()).catch(err=>console.warn("Cache put failed",err)));
      const headers=new Headers(response.headers);
      headers.set("Server-Timing","ai;dur="+elapsed);
      headers.set("X-Gothic-Cache","MISS");
      return send(new Response(response.body,{headers}));
    }catch(err){
      console.error("Schnell test failed",err);
      return send(json({error:"Schnell image generation failed; check Worker logs"},503));
    }
  }
};
