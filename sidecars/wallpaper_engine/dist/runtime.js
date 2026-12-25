/*! SPDX-License-Identifier: MIT | agy-skins Copyright (c) 2026 CaptainMusX | Adapted from elysia395/dsh-wallpaper-engine, Copyright (c) 2026 elysia395 (MIT) */
(()=>{var ROOT_ID="agy-skins-backdrop-root",LIVE_READY_CLASS="agy-skins-backdrop-live-ready";var TRANSITION_BASE_MS={cut:0,fade:1800,push:700,wipe:700,iris:800,zoom:900,bars:800},TRANSITION_SPEED_FACTOR={fast:.6,normal:1,slow:1.6},SCENE_FITS={cover:"cover",contain:"contain",center:"contain",fill:"stretch",stretch:"stretch"},BARS_TEETH=9;function toSceneFit(fit){return SCENE_FITS[fit]||"cover"}var clamp=(value,min,max,fallback)=>{let n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback};function barsPolygon(direction,progress){let horizontal=direction==="left"||direction==="right",fromEnd=direction==="left"||direction==="up",outer=fromEnd?1:0,inward=fromEnd?-1:1,period=1/BARS_TEETH,depth=clamp(progress,0,1,0),spine=Math.min(.004,depth),slat=depth/BARS_TEETH,point=(a,t)=>horizontal?[outer+inward*a,t]:[t,outer+inward*a],points=[point(0,0)];for(let i=0;i<BARS_TEETH;i++){let start=i*period;points.push(point(depth,start),point(depth,start+slat)),i<BARS_TEETH-1&&points.push(point(spine,start+slat),point(spine,start+period))}return points.push(point(spine,1),point(0,1)),`polygon(${points.map(([x,y])=>`${(x*100).toFixed(2)}% ${(y*100).toFixed(2)}%`).join(", ")})`}function wipeInset(direction){return{left:"inset(0 100% 0 0)",right:"inset(0 0 0 100%)",up:"inset(100% 0 0 0)",down:"inset(0 0 100% 0)"}[direction]||"inset(0 100% 0 0)"}function pushOffset(direction,incoming=!0){let sign=incoming?1:-1;return{left:`translate3d(${100*sign}%, 0, 0)`,right:`translate3d(${-100*sign}%, 0, 0)`,up:`translate3d(0, ${100*sign}%, 0)`,down:`translate3d(0, ${-100*sign}%, 0)`}[direction]||`translate3d(${100*sign}%, 0, 0)`}function liveSceneUrl(project,options={}){if(!project?.token)throw new Error("Scene project has no media token");let origin=project.mediaOrigin||options.origin||"";if(!origin)throw new Error("Scene media origin is unavailable");let params=new URLSearchParams({type:"scene",fit:toSceneFit(options.fit),sceneFps:String(options.fps||30),muted:options.muted?"true":"false",src:project.token,mediaBase:`${origin}/api/agy-skins/scene/files`});return options.autoQuality===!1&&params.set("autoq","0"),Number(options.renderDpr)>0&&params.set("renderDpr",String(options.renderDpr)),Number(options.videoTexScale)>0&&params.set("vidscale",String(options.videoTexScale)),(project?.weAssetsAvailable||options?.localAssets)&&params.set("localAssets","1"),`${origin}/api/agy-skins/scene/live/index.html?${params.toString()}`}function liveWebUrl(project,file,options={}){if(!project?.base)throw new Error("Web project has no media base");let origin=project.mediaOrigin||options.origin||"";if(!origin)throw new Error("Scene media origin is unavailable");let cleanFile=String(file||"index.html").replace(/\\/g,"/").split("/").filter(Boolean).map(encodeURIComponent).join("/"),base=/^https?:\/\//i.test(project.base)?project.base:`${origin}${project.base}`,params=new URLSearchParams({type:"web",fit:toSceneFit(options.fit),sceneFps:String(options.fps||30),muted:options.muted?"true":"false",src:`${base}/${cleanFile}`,mediaBase:`${origin}/api/agy-skins/scene/files`});return options.autoQuality===!1&&params.set("autoq","0"),`${origin}/api/agy-skins/scene/live/index.html?${params.toString()}`}function normalizeMediaSource(input,type="image"){if(typeof input!="string"||!input.trim())return null;let source=input.trim();return/^https?:\/\//i.test(source)||type==="image"&&/^data:image\/(svg\+xml|png|jpeg|webp|gif);/i.test(source)?source:null}function computeScrimColor(isDark,occlusion=25,opacity=100){let alpha=clamp(opacity,0,100,100)/100,beta=clamp(occlusion,0,100,25)/100,veilAlpha=1-alpha*(1-beta);if(veilAlpha<=5e-4)return"transparent";if(!isDark)return`rgba(255, 255, 255, ${Number(veilAlpha.toFixed(4))})`;let baseShare=(1-beta)*(1-alpha)/veilAlpha,r=Math.round(10*baseShare),g=Math.round(10*baseShare),b=Math.round(12*baseShare);return`rgba(${r}, ${g}, ${b}, ${Number(veilAlpha.toFixed(4))})`}var BackdropManager=class{constructor({onMediaEnd=null,onVideoEnd=null}={}){this.root=null,this.layers=null,this.scrim=null,this.layer=null,this.previousLayer=null,this.sceneIframe=null,this.sceneProject=null,this.sceneType=null,this.liveReady=!1,this.liveFailed=!1,this.liveWatchdog=null,this.liveStats=null,this.currentKey=null,this.currentOptions=null,this.failedKeys=new Set,this.onVisibilityChange=null,this.onMediaEnd=onMediaEnd||onVideoEnd,this.pointerFrame=null,this.pendingPointer=null,this.pointerInitialized=!1,this.pauseReasons=new Set,this.battery=null,this.lastMaskColor=null,this.mediaSnapshot=null,this.holeObserver=null,this.holeSubtreeObserver=null,this.holeResizeObserver=null,this.observedHoleEl=null,this.holeRaf=null,this.lastClipPath="",this.coldBootHandled=!1,this.bootDelayTimer=null,this.lastPropSignature="",this.lastLiveOptSignature="",this.lastMediaSignature="",this.lastPausedState=null,this.handleSceneMessage=event=>{if(!this.sceneIframe||event.source!==this.sceneIframe.contentWindow)return;let data=event.data;!data||data.source!=="agy-skins-scene"||(data.type==="ready"?this.markLiveReady(this.layer,this.sceneIframe):data.type==="error"?(this.liveFailed=!0,this.liveWatchdog!==null&&clearTimeout(this.liveWatchdog),this.liveWatchdog=null,this.layer?.dataset&&(this.layer.dataset.liveState="error")):data.type==="stats"&&(this.liveStats=data,!this.liveReady&&Number(data.fps)>0&&this.markLiveReady(this.layer,this.sceneIframe)))},this.handleVisibility=()=>{document.hidden&&this.pointerLeave(),this.syncPlayback(),this.onVisibilityChange?.(),document.hidden||this.resumeDeferredLive()},this.handleFocus=()=>{this.syncPlayback(),this.onVisibilityChange?.(),this.resumeDeferredLive()},this.handleBlur=()=>{this.pointerLeave(),this.syncPlayback(),this.onVisibilityChange?.()},this.handleBattery=()=>{this.syncPlayback(),this.onVisibilityChange?.()}}ensureElements(){typeof document>"u"||!document.body||this.root?.isConnected||(this.root=document.getElementById(ROOT_ID)||document.createElement("div"),this.root.id=ROOT_ID,this.root.setAttribute("aria-hidden","true"),this.root.inert=!0,this.root.setAttribute?.("inert",""),this.root.style.cssText="position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;contain:strict;",this.layers=document.createElement("div"),this.layers.className="agy-skins-backdrop-layers",this.layers.style.cssText="position:absolute;inset:0;overflow:hidden;",this.scrim=document.createElement("div"),this.scrim.style.cssText="position:absolute;inset:0;pointer-events:none;",this.root.replaceChildren(this.layers,this.scrim),document.body.prepend(this.root),this.ensureListeners(),this.ensureHoleWatcher())}ensureListeners(){this.pointerInitialized||typeof window>"u"||(this.pointerInitialized=!0,this.onPointerMove=event=>{!this.sceneIframe||this.liveFailed||document.hidden||(this.pendingPointer={x:event.clientX,y:event.clientY,buttons:event.buttons||0,mods:{shift:event.shiftKey,ctrl:event.ctrlKey,alt:event.altKey,meta:event.metaKey}},this.pointerFrame===null&&(this.pointerFrame=window.requestAnimationFrame(()=>{this.pointerFrame=null;let sample=this.pendingPointer;this.pendingPointer=null,sample&&this.forwardPointer(sample,!0)})))},this.onPointerDown=event=>{!this.sceneIframe||this.liveFailed||this.forwardPointer({x:event.clientX,y:event.clientY,buttons:event.buttons||0,mods:{shift:event.shiftKey,ctrl:event.ctrlKey,alt:event.altKey,meta:event.metaKey}},!0)},this.onPointerUp=this.onPointerDown,this.onPointerLeave=()=>this.pointerLeave(),this.onWheel=event=>{!this.sceneIframe||this.liveFailed||this.postScene({type:"wheel",dx:event.deltaX,dy:event.deltaY,mode:event.deltaMode,mods:{shift:event.shiftKey,ctrl:event.ctrlKey,alt:event.altKey,meta:event.metaKey}})},window.addEventListener("pointermove",this.onPointerMove,{passive:!0,capture:!0}),window.addEventListener("pointerdown",this.onPointerDown,{passive:!0,capture:!0}),window.addEventListener("pointerup",this.onPointerUp,{passive:!0,capture:!0}),window.addEventListener("pointerleave",this.onPointerLeave),document.addEventListener("pointerleave",this.onPointerLeave),window.addEventListener("blur",this.handleBlur),window.addEventListener("focus",this.handleFocus),window.addEventListener("wheel",this.onWheel,{passive:!0,capture:!0}),document.addEventListener("visibilitychange",this.handleVisibility),window.addEventListener("message",this.handleSceneMessage),typeof navigator<"u"&&navigator.getBattery&&navigator.getBattery().then(battery=>{this.battery=battery,battery.addEventListener("chargingchange",this.handleBattery),battery.addEventListener("levelchange",this.handleBattery),this.syncPlayback()}).catch(()=>{}))}syncHoleSubtreeObserver(){if(typeof document>"u"||typeof MutationObserver!="function")return;let hasHole=document.body?.getAttribute?.("data-has-browser-hole")==="true";hasHole&&!this.holeSubtreeObserver?(this.holeSubtreeObserver=new MutationObserver(()=>this.scheduleBrowserHoleSync()),this.holeSubtreeObserver.observe(document.body,{attributes:!0,attributeFilter:["data-browser-hole"],childList:!0,subtree:!0})):!hasHole&&this.holeSubtreeObserver&&(this.holeSubtreeObserver.disconnect(),this.holeSubtreeObserver=null)}scheduleBrowserHoleSync(){this.holeRaf===null&&(typeof window<"u"&&typeof window.requestAnimationFrame=="function"?this.holeRaf=window.requestAnimationFrame(()=>{this.holeRaf=null,this.syncBrowserHole()}):this.syncBrowserHole())}ensureHoleWatcher(){typeof document>"u"||typeof MutationObserver!="function"||this.holeObserver||(this.holeObserver=new MutationObserver(()=>{this.syncHoleSubtreeObserver(),this.scheduleBrowserHoleSync()}),this.holeObserver.observe(document.body,{attributes:!0,attributeFilter:["data-has-browser-hole"]}),this.syncHoleSubtreeObserver(),typeof ResizeObserver=="function"&&(this.holeResizeObserver=new ResizeObserver(()=>this.scheduleBrowserHoleSync())),typeof window<"u"&&window.addEventListener("resize",this.syncBrowserHoleBound=()=>this.scheduleBrowserHoleSync(),{passive:!0}))}syncBrowserHole(){if(!this.root||typeof document>"u")return;let clearClip=()=>{this.holeResizeObserver&&this.observedHoleEl&&this.holeResizeObserver.disconnect(),this.observedHoleEl=null,(this.lastClipPath!==""||this.root.style?.clipPath)&&(this.root.style.removeProperty("clip-path"),this.lastClipPath="")};if(this.currentOptions?.browserHoleCutout===!1){clearClip();return}let holeEl=document.body?.getAttribute("data-has-browser-hole")==="true"?document.querySelector('[data-browser-hole]:not([data-browser-hole="false"])'):null;if(!holeEl){clearClip();return}this.holeResizeObserver&&this.observedHoleEl!==holeEl&&(this.holeResizeObserver.disconnect(),this.holeResizeObserver.observe(holeEl),this.observedHoleEl=holeEl);let rect=holeEl.getBoundingClientRect?.();if(!rect||rect.width<=1||rect.height<=1){(this.lastClipPath!==""||this.root.style?.clipPath)&&(this.root.style.removeProperty("clip-path"),this.lastClipPath="");return}let l=Math.max(0,Math.round(rect.left)),t=Math.max(0,Math.round(rect.top)),r=Math.max(l,Math.round(rect.right)),b=Math.max(t,Math.round(rect.bottom)),nextClip=`polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}px ${t}px, ${r}px ${t}px, ${r}px ${b}px, ${l}px ${b}px, ${l}px ${t}px)`;this.lastClipPath!==nextClip&&(this.root.style.clipPath=nextClip,this.lastClipPath=nextClip)}postScene(message){try{this.sceneIframe?.contentWindow?.postMessage({source:"agy-skins-host",...message},"*")}catch{}}forwardPointer(sample,active){let rect=this.sceneIframe?.getBoundingClientRect?.();if(!rect?.width||!rect?.height)return;let u=Math.min(1,Math.max(0,(sample.x-rect.left)/rect.width)),v=Math.min(1,Math.max(0,(sample.y-rect.top)/rect.height)),inside=active&&sample.x>=rect.left&&sample.x<=rect.right&&sample.y>=rect.top&&sample.y<=rect.bottom;this.postScene({type:"pointer",u,v,buttons:inside?sample.buttons:0,mods:sample.mods})}pointerLeave(){this.pointerFrame!==null&&window.cancelAnimationFrame(this.pointerFrame),this.pointerFrame=null,this.pendingPointer=null,this.postScene({type:"pointer-leave"})}setMediaSnapshot(media){this.mediaSnapshot=media&&typeof media=="object"?media:null,this.pushMediaSnapshot()}pushMediaSnapshot(){if(!this.sceneIframe)return;let media=this.mediaSnapshot;if(!media?.ok){if(this.lastMediaSignature==="none")return;this.lastMediaSignature="none",this.postScene({type:"command",command:"setMedia",args:[null]});return}let status=String(media.playing||"").toLowerCase(),posBucket=Math.floor((Number(media.position)||0)/2),dur=Math.round(Number(media.duration)||0),sig=JSON.stringify([media.title||"",media.artist||"",media.album||"",status,posBucket,dur]);sig!==this.lastMediaSignature&&(this.lastMediaSignature=sig,this.postScene({type:"command",command:"setMedia",args:[{hasMedia:!0,title:media.title||"",artist:media.artist||"",album:media.album||"",playing:status==="playing",state:status==="playing"?1:status==="paused"?2:0,position:Number(media.position)||0,duration:Number(media.duration)||0}]}))}update(options){let{enabled,type="image",src,scenePayload=null,webPreview=null,blur=0,occlusion=25,isDark=!0,mode="live",fit="cover",opacity=100,pauseOnHidden=!0,pauseOnBlur=!1,pauseOnBattery=!1,sound=!1,volume=100,playbackRate=1,sceneLive=!0,sceneLiveFps=30,sceneAutoQuality=!0,sceneRenderDpr=0,sceneVideoTexScale=0,liveBootDelay=0,slides=null,slideIntervalMs=null,transition="cut",transitionDir="left",transitionSpeed="normal",brightness=100,contrast=100,saturate=100,flip=!1,layerPositionX=50,layerPositionY=50,layerScale=100,loop=!0,userProps=null,sceneProps=null,browserHoleCutout=!0,paused=!1}=options,source=type==="scene"||type==="web"?scenePayload?.token?scenePayload.dir:null:enabled?normalizeMediaSource(src,type):null;if(!enabled||!source)return this.hide(),!1;let liveKeyTag=(type==="scene"||type==="web")&&mode!=="frame"&&sceneLive!==!1?scenePayload?.weAssetsAvailable?"live-la":"live":"frame",key=type==="scene"||type==="web"?`${type}:${source}:${liveKeyTag}`:`${type}:${source}:${mode==="frame"?"frame":"live"}`;return this.failedKeys.has(key)?(this.hide(),!1):(this.ensureElements(),this.root?(this.root.style.display="block",this.root.style.backgroundColor=isDark?"#0a0a0c":"#ffffff",document.body?.setAttribute?.("data-agy-skins-wallpaper","true"),this.currentOptions={type,src:source,scenePayload,webPreview,blur,occlusion,isDark,mode,fit,opacity,pauseOnHidden,pauseOnBlur,pauseOnBattery,sound,volume,playbackRate,sceneLive,sceneLiveFps,sceneAutoQuality,sceneRenderDpr,sceneVideoTexScale,liveBootDelay,slides,slideIntervalMs,transition,transitionDir,transitionSpeed,brightness,contrast,saturate,flip,layerPositionX,layerPositionY,layerScale,loop,userProps,sceneProps,browserHoleCutout,paused:!!paused},this.updateScrim(isDark,occlusion,opacity),this.syncBrowserHole(),key===this.currentKey&&this.layer?(this.applyOptionsToLayer(this.layer),this.applyLiveOptions(!1),this.syncPlayback(),!0):(this.currentKey=key,this.buildNextLayer(this.currentOptions,key),!0)):!1)}updateScrim(isDark,occlusion,opacity=100){let color=computeScrimColor(isDark,occlusion,opacity);this.scrim&&this.lastMaskColor!==color&&(this.scrim.style.backgroundColor=color,this.lastMaskColor=color)}buildLayer(){let layer=document.createElement("div");layer.className="agy-skins-backdrop-layer",layer.style.cssText="position:absolute;inset:0;overflow:hidden;opacity:0;background-color:#0a0a0c;";let surface=document.createElement("div");surface.className="agy-skins-backdrop-surface",surface.style.cssText="position:absolute;inset:0;transform-origin:center;";let poster=document.createElement("div");poster.className="agy-skins-backdrop-poster",poster.style.cssText="position:absolute;inset:0;background-size:cover;background-position:center;background-repeat:no-repeat;";let media=document.createElement("div");return media.className="agy-skins-backdrop-media",media.style.cssText="position:absolute;inset:0;overflow:hidden;",surface.appendChild(poster),surface.appendChild(media),layer.appendChild(surface),layer._surface=surface,layer._poster=poster,layer._media=media,layer}applyOptionsToLayer(layer){let options=this.currentOptions,blur=clamp(options.blur,0,60,0),brightness=clamp(options.brightness,40,160,100),contrast=clamp(options.contrast,40,200,100),saturate=clamp(options.saturate,0,200,100),posX=clamp(options.layerPositionX,0,100,50),posY=clamp(options.layerPositionY,0,100,50),layerScalePct=clamp(options.layerScale,50,150,100),objectFit=options.fit==="center"?"none":options.fit||"cover",sound=!!options.sound,volumePct=clamp(options.volume,0,100,100),playbackRate=clamp(options.playbackRate,.25,2,1),loop=options.loop!==!1,isDark=options.isDark!==!1,media=layer._media,posterCount=layer._poster?.childElementCount??0,optKey=`${blur}|${brightness}|${contrast}|${saturate}|${posX}|${posY}|${layerScalePct}|${!!options.flip}|${isDark}|${objectFit}|${sound}|${volumePct}|${playbackRate}|${loop}|${media.childElementCount}|${posterCount}`;if(layer._lastOptKey===optKey)return;layer._lastOptKey=optKey;let surface=layer._surface,filters=[];blur>0&&filters.push(`blur(${blur}px)`),brightness!==100&&filters.push(`brightness(${brightness}%)`),contrast!==100&&filters.push(`contrast(${contrast}%)`),saturate!==100&&filters.push(`saturate(${saturate}%)`),surface.style.filter=filters.length?filters.join(" "):"none",surface.style.inset=blur>0?`-${blur+8}px`:"0";let x=(50-posX)/2,y=(50-posY)/2,scale=layerScalePct/100,flip=options.flip?" scaleX(-1)":"";layer.style.transform="none",layer.style.backgroundColor=isDark?"#0a0a0c":"#ffffff",surface.style.transform=posX===50&&posY===50&&layerScalePct===100&&!options.flip?"none":`translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) scale(${scale.toFixed(3)})${flip}`,surface.style.opacity="1",media.style.opacity="1";for(let posterImg of layer._poster?.querySelectorAll?.("img")||[])posterImg.style.objectFit=objectFit,posterImg.style.objectPosition="center";for(let image of media.querySelectorAll("img"))image.style.objectFit=objectFit,image.style.objectPosition="center";let video=media.querySelector("video");if(video){video.style.objectFit=objectFit,video.style.objectPosition="center";let wantMuted=!sound;video.muted!==wantMuted&&(video.muted=wantMuted);let wantVol=volumePct/100;Math.abs((video.volume??1)-wantVol)>1e-4&&(video.volume=wantVol),video.playbackRate!==playbackRate&&(video.playbackRate=playbackRate),video.loop!==loop&&(video.loop=loop)}}buildNextLayer(options,key){let next=this.buildLayer();this.applyPoster(next,options),this.appendContent(next,options,key),this.applyOptionsToLayer(next),this.transitionTo(next,options,key)}applyPoster(layer,options){if(options.type==="image"||options.type==="video")return;let url=options.webPreview;if(!url||!/^https?:\/\//i.test(url))return;let fit=options.fit==="center"?"none":options.fit||"cover",image=document.createElement("img");image.alt="",image.style.cssText=`position:absolute;inset:0;width:100%;height:100%;object-fit:${fit};object-position:center;display:block;`,image.onerror=()=>image.remove(),image.src=url,layer._poster.appendChild(image)}appendContent(layer,options,key){if(options.type==="scene"||options.type==="web"){if(options.mode!=="frame"&&options.sceneLive){if(document.hidden){layer.dataset.liveState="deferred";return}let delayMs=!this.coldBootHandled&&Number(options.liveBootDelay)>0?Math.min(3e4,Number(options.liveBootDelay)*1e3):0;this.coldBootHandled=!0,delayMs>0?(layer.dataset.liveState="boot-delay",this.bootDelayTimer!==null&&clearTimeout(this.bootDelayTimer),this.bootDelayTimer=setTimeout(()=>{this.bootDelayTimer=null,this.currentKey===key&&this.layer===layer&&this.showLive(layer,this.currentOptions,key)},delayMs)):this.showLive(layer,options,key)}return}if(this.coldBootHandled=!0,options.type==="video"){this.showVideo(layer,options,key);return}this.showImage(layer,options,key)}showImage(layer,options,key){if(Array.isArray(options.slides)&&options.slides.length>1){let wrap=document.createElement("div");wrap.style.cssText="position:absolute;inset:0;overflow:hidden;";let first=document.createElement("img"),second=document.createElement("img"),fit2=options.fit==="center"?"none":options.fit;for(let image2 of[first,second])image2.alt="",image2.style.cssText=`position:absolute;inset:0;width:100%;height:100%;object-fit:${fit2};object-position:center;display:block;transition:opacity 800ms ease;`,wrap.appendChild(image2);first.src=options.slides[0],first.style.opacity="1",second.style.opacity="0",layer._media.appendChild(wrap);let index=0,interval=clamp(options.slideIntervalMs,1e3,1440*60*1e3,6e4);layer._slideTimer=setInterval(()=>{if(this.currentKey!==key||this.pauseReasons.size>0||typeof document<"u"&&document.hidden)return;index+=1;let incoming=index%2===0?first:second,outgoing=index%2===0?second:first;incoming.onload=()=>{this.currentKey===key&&(incoming.style.opacity="1",outgoing.style.opacity="0")},incoming.src=options.slides[index%options.slides.length]},interval);return}let image=document.createElement("img");image.alt="";let fit=options.fit==="center"?"none":options.fit;image.style.cssText=`width:100%;height:100%;object-fit:${fit};object-position:center;display:block;`,image.onerror=()=>this.fail(key),image.src=options.src,layer._media.appendChild(image)}showVideo(layer,options,key){let video=document.createElement("video");video.autoplay=!0,video.loop=options.loop!==!1,video.playsInline=!0,video.preload="auto",video.muted=!options.sound,video.volume=clamp(options.volume,0,100,100)/100,video.playbackRate=clamp(options.playbackRate,.25,2,1);let fit=options.fit==="center"?"none":options.fit;video.style.cssText=`width:100%;height:100%;object-fit:${fit};object-position:center;display:block;`,video.onerror=()=>this.fail(key),video.onended=()=>{this.currentKey===key&&options.loop===!1&&this.onMediaEnd?.()},video.src=options.src,layer._media.appendChild(video),options.mode==="frame"&&video.addEventListener("loadeddata",()=>{if(this.currentKey===key)try{let canvas=document.createElement("canvas"),scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.max(1,Math.round(video.videoWidth*scale)),canvas.height=Math.max(1,Math.round(video.videoHeight*scale)),canvas.getContext("2d")?.drawImage(video,0,0,canvas.width,canvas.height);let image=document.createElement("img");image.src=canvas.toDataURL("image/jpeg",.9),image.style.cssText=`width:100%;height:100%;object-fit:${fit};object-position:center;display:block;`,this.currentKey===key&&layer._media.replaceChildren(image)}catch{}finally{video.pause()}},{once:!0}),video.play().catch(error=>{error?.name==="AbortError"||error?.name==="NotAllowedError"||this.currentKey===key&&this.fail(key)})}showLive(layer,options,key){if(document.hidden){layer.dataset.liveState="deferred";return}let project=options.scenePayload;if(!project?.token){this.liveFailed=!0,layer.dataset.liveState="error:no-token";return}this.liveReady=!1,this.liveFailed=!1,this.lastPausedState=null,this.lastPropSignature="",this.lastLiveOptSignature="",this.lastMediaSignature="",this.sceneProject=project,this.sceneType=options.type,layer._poster&&(layer._poster.style.transition="",layer._poster.style.opacity="1");let muted=!options.sound||clamp(options.volume,0,100,100)<=0,url=options.type==="scene"?liveSceneUrl(project,{fit:options.fit,fps:options.sceneLiveFps,muted,autoQuality:options.sceneAutoQuality,renderDpr:options.sceneRenderDpr,videoTexScale:options.sceneVideoTexScale}):liveWebUrl(project,project.file||"index.html",{fit:options.fit,fps:options.sceneLiveFps,muted,autoQuality:options.sceneAutoQuality}),frame=document.createElement("iframe");frame.setAttribute("sandbox","allow-scripts allow-same-origin"),frame.setAttribute("allow","autoplay; fullscreen"),frame.setAttribute("aria-hidden","true"),frame.style.cssText="position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;opacity:0;transition:opacity 900ms ease;",frame.onload=()=>{this.sceneIframe===frame&&this.applyLiveOptions(!0)},this.sceneIframe=frame,this.liveWatchdog!==null&&clearTimeout(this.liveWatchdog),this.liveWatchdog=setTimeout(()=>{this.liveWatchdog=null,!(this.sceneIframe!==frame||this.liveReady)&&(this.liveFailed=!0)},6e4),frame.src=url,layer._media.appendChild(frame),layer.dataset.liveState="framed"}markLiveReady(layer,frame){!layer||!frame||this.liveReady&&frame.dataset?.ready==="1"||(this.liveReady=!0,this.liveFailed=!1,frame.dataset&&(frame.dataset.ready="1"),this.liveWatchdog!==null&&clearTimeout(this.liveWatchdog),this.liveWatchdog=null,frame.style&&(frame.style.opacity="1"),layer.dataset&&(layer.dataset.liveState="ready"),layer.classList?.add(LIVE_READY_CLASS),layer._posterTimer&&(clearTimeout(layer._posterTimer),layer._posterTimer=null),layer._posterCleanTimer&&(clearTimeout(layer._posterCleanTimer),layer._posterCleanTimer=null),layer._poster&&(layer._posterTimer=setTimeout(()=>{layer._posterTimer=null,!(this.layer!==layer||!this.liveReady||this.liveFailed||!layer._poster)&&(layer._poster.style.transition="opacity 260ms ease",layer._poster.style.opacity="0",layer._posterCleanTimer=setTimeout(()=>{layer._posterCleanTimer=null,!(this.layer!==layer||!this.liveReady||this.liveFailed)&&layer._poster?.replaceChildren?.()},280))},950)),this.applyLiveOptions(!0),this.pushMediaSnapshot(),this.lastPausedState=null,this.syncPlayback())}resumeDeferredLive(){!this.layer||!this.currentOptions||this.layer.dataset.liveState!=="deferred"||this.showLive(this.layer,this.currentOptions,this.currentKey)}applyLiveOptions(forceProps=!1){if(!this.sceneIframe||!this.currentOptions)return;let options=this.currentOptions,volume=options.sound?clamp(options.volume,0,100,100)/100:0,fit=toSceneFit(options.fit),fps=Number(options.sceneLiveFps)||30,dpr=Number(options.sceneRenderDpr)||0,autoQuality=options.sceneAutoQuality!==!1,liveSig=`${fit}|${fps}|${dpr}|${volume.toFixed(3)}|${autoQuality}`;(forceProps||liveSig!==this.lastLiveOptSignature)&&(this.lastLiveOptSignature=liveSig,this.postScene({type:"command",command:"setFit",args:[fit]}),this.postScene({type:"command",command:"setSceneFps",args:[fps]}),this.postScene({type:"command",command:"setRenderDpr",args:[dpr]}),this.postScene({type:"command",command:"setVolume",args:[volume]}),this.postScene({type:"command",command:"setQuality",args:[{autoQuality}]}));let props=options.sceneProps||options.userProps;if(props&&typeof props=="object"&&Object.keys(props).length>0){let propJson=JSON.stringify(props);(forceProps||propJson!==this.lastPropSignature)&&(this.lastPropSignature=propJson,this.postScene({type:"command",command:"updateWebProps",args:[props]}))}}syncPlayback(){if(!this.currentOptions)return;let reasons=new Set;this.currentOptions.paused===!0&&reasons.add("user"),this.currentOptions.pauseOnHidden!==!1&&typeof document<"u"&&document.hidden&&reasons.add("hidden");let hostFocused=typeof document>"u"||typeof document.hasFocus!="function"||document.hasFocus()||document.activeElement?.tagName==="IFRAME";this.currentOptions.pauseOnBlur===!0&&!hostFocused&&reasons.add("blur"),this.currentOptions.pauseOnBattery===!0&&this.battery&&this.battery.charging===!1&&reasons.add("battery");let paused=reasons.size>0;this.pauseReasons=reasons;let video=this.layer?._media?.querySelector("video");video&&(paused&&!video.paused?video.pause():!paused&&video.paused&&this.currentOptions.mode!=="frame"&&video.play().catch(()=>{})),this.sceneIframe&&this.liveReady===!0&&paused!==this.lastPausedState&&(this.lastPausedState=paused,this.postScene({type:"command",command:paused?"pause":"resume"}))}transitionDuration(options){let base=TRANSITION_BASE_MS[options.transition]??TRANSITION_BASE_MS.fade,factor=TRANSITION_SPEED_FACTOR[options.transitionSpeed]??1;return Math.round(base*factor)}transitionTo(next,options,key){let prev=this.layer;this.previousLayer&&this.previousLayer!==prev&&this.retireLayer(this.previousLayer),this.previousLayer=prev,this.layer=next;let duration=prev?this.transitionDuration(options):0,dir=options.transitionDir||"left",kind=options.transition||"cut";if(duration<=0||kind==="cut"){next.style.opacity="1",this.layers.appendChild(next),prev&&this.retireLayer(prev),this.previousLayer=null,this.syncPlayback();return}if(kind==="push")next.style.opacity="1",next.style.transform=pushOffset(dir,!0),next.style.transition=`transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,this.layers.appendChild(next),prev&&(prev.style.transition=`transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`),requestAnimationFrame(()=>{this.currentKey===key&&(next.style.transform="translate3d(0, 0, 0)",prev&&(prev.style.transform=pushOffset(dir,!1)))});else if(kind==="wipe")next.style.opacity="1",next.style.clipPath=wipeInset(dir),next.style.transition=`clip-path ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,this.layers.appendChild(next),requestAnimationFrame(()=>{this.currentKey===key&&(next.style.clipPath="inset(0 0 0 0)")});else if(kind==="iris")next.style.opacity="1",next.style.clipPath="circle(0% at 50% 50%)",next.style.transition=`clip-path ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,this.layers.appendChild(next),requestAnimationFrame(()=>{this.currentKey===key&&(next.style.clipPath="circle(150% at 50% 50%)")});else if(kind==="zoom")next.style.opacity="0",next.style.transform="scale(1.12)",next.style.transition=`opacity ${duration}ms ease, transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,this.layers.appendChild(next),requestAnimationFrame(()=>{this.currentKey===key&&(next.style.opacity="1",next.style.transform="scale(1)")});else if(kind==="bars"){next.style.opacity="1",next.style.clipPath=barsPolygon(dir,0),this.layers.appendChild(next);let started=performance.now(),step=now=>{if(this.currentKey!==key||this.layer!==next)return;let p=Math.min(1,(now-started)/duration),eased=1-Math.pow(1-p,3);next.style.clipPath=barsPolygon(dir,eased),p<1?requestAnimationFrame(step):next.style.clipPath="none"};requestAnimationFrame(step)}else next.style.opacity="0",next.style.transition=`opacity ${duration}ms ease`,this.layers.appendChild(next),requestAnimationFrame(()=>{this.currentKey===key&&(next.style.opacity="1")});setTimeout(()=>{prev&&prev!==this.layer&&this.retireLayer(prev),this.previousLayer===prev&&(this.previousLayer=null)},duration+60),this.syncPlayback()}retireLayer(layer){if(!layer)return;layer._slideTimer&&clearInterval(layer._slideTimer),layer._posterTimer&&(clearTimeout(layer._posterTimer),layer._posterTimer=null),layer._posterCleanTimer&&(clearTimeout(layer._posterCleanTimer),layer._posterCleanTimer=null);let frame=layer._media?.querySelector("iframe");if(frame){frame===this.sceneIframe&&(this.sceneIframe=null);try{frame.contentWindow?.postMessage({source:"agy-skins-host",type:"command",command:"destroy"},"*")}catch{}try{frame.src="about:blank"}catch{}}let video=layer._media?.querySelector("video");if(video)try{video.pause(),video.removeAttribute("src"),video.load()}catch{}layer.remove()}fail(key){this.failedKeys.add(key),this.currentKey===key&&this.hide()}hide(){this.bootDelayTimer!==null&&clearTimeout(this.bootDelayTimer),this.bootDelayTimer=null,this.liveWatchdog!==null&&clearTimeout(this.liveWatchdog),this.liveWatchdog=null,this.previousLayer&&(this.retireLayer(this.previousLayer),this.previousLayer=null),this.layer&&(this.retireLayer(this.layer),this.layer=null),this.currentKey=null,this.sceneIframe=null,this.lastPropSignature="",this.lastLiveOptSignature="",this.lastMediaSignature="",this.lastPausedState=null,this.lastClipPath="",typeof document<"u"&&document.body?.removeAttribute?.("data-agy-skins-wallpaper"),this.root&&(this.root.style.display="none",this.root.style.removeProperty("clip-path"))}destroy(){this.hide(),this.holeRaf!==null&&typeof window<"u"&&typeof window.cancelAnimationFrame=="function"&&window.cancelAnimationFrame(this.holeRaf),this.holeRaf=null,this.holeSubtreeObserver&&(this.holeSubtreeObserver.disconnect(),this.holeSubtreeObserver=null),this.pointerInitialized&&typeof window<"u"&&(window.removeEventListener("pointermove",this.onPointerMove,{capture:!0}),window.removeEventListener("pointerdown",this.onPointerDown,{capture:!0}),window.removeEventListener("pointerup",this.onPointerUp,{capture:!0}),window.removeEventListener("pointerleave",this.onPointerLeave),document.removeEventListener("pointerleave",this.onPointerLeave),window.removeEventListener("blur",this.handleBlur),window.removeEventListener("focus",this.handleFocus),window.removeEventListener("wheel",this.onWheel,{capture:!0}),document.removeEventListener("visibilitychange",this.handleVisibility),window.removeEventListener("message",this.handleSceneMessage),this.holeResizeObserver&&this.holeResizeObserver.disconnect(),this.holeObserver&&this.holeObserver.disconnect(),this.syncBrowserHoleBound&&window.removeEventListener("resize",this.syncBrowserHoleBound)),this.root?.remove(),this.root=null,this.layers=null,this.scrim=null}};var GLASS_COLOR_PRESETS=["#ffffff","#0d1524","#1e293b","#e0f2fe","#dbeafe","#ede9fe","#fce7f3","#dcfce7","#fef3c7"],ACCENT_PRESETS=["#4f8cff","#0a84ff","#6366f1","#8b5cf6","#ec4899","#ef4444","#f59e0b","#10b981","#06b6d4"],CARET_COLOR_PRESETS=["#4f8cff","#ffffff","#0a0a0c","#22c55e","#f59e0b","#ec4899","#38bdf8"],HEX_RE=/^#([0-9a-f]{6})$/i;function parseHexRgb(hex){let m=typeof hex=="string"?hex.trim().match(HEX_RE):null;if(!m)return null;let n=parseInt(m[1],16);return[n>>16&255,n>>8&255,n&255]}function rgbToHex([r,g,b]){let ch=v=>Math.min(255,Math.max(0,Math.round(v))).toString(16).padStart(2,"0");return`#${ch(r)}${ch(g)}${ch(b)}`}function relativeLuminance(rgb){let[r,g,b]=rgb.map(v=>{let s=Math.min(255,Math.max(0,v))/255;return s<=.03928?s/12.92:Math.pow((s+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b}function contrastRatio(rgbA,rgbB){let lA=relativeLuminance(rgbA),lB=relativeLuminance(rgbB),hi=Math.max(lA,lB),lo=Math.min(lA,lB);return(hi+.05)/(lo+.05)}function weClampSurfaceColor(hex,isDark,fidelityPct=100){let dark=isDark===!0||isDark==="dark",fallbackRgb=dark?[13,21,36]:[255,255,255],rawHex=typeof hex=="string"&&HEX_RE.test(hex.trim())?hex.trim().toLowerCase():rgbToHex(fallbackRgb),rawRgb=parseHexRgb(rawHex)||fallbackRgb,fid=Math.min(100,Math.max(0,Number.isFinite(Number(fidelityPct))?Number(fidelityPct):100))/100,clampedRgb=[...rawRgb];if(dark){clampedRgb=[...rawHex==="#ffffff"?[13,21,36]:rawRgb];for(let i=0;i<24&&!(relativeLuminance(clampedRgb)<=.024);i++)clampedRgb=clampedRgb.map(v=>v*.84)}else for(let i=0;i<24;i++){let compositeOnBlack=clampedRgb.map(v=>v*.48);if(contrastRatio(compositeOnBlack,[10,10,12])>=4.5)break;clampedRgb=clampedRgb.map(v=>v+(255-v)*.25)}let finalRgb=fid<=0?rawRgb:fid>=1?clampedRgb:[0,1,2].map(i=>Math.round(rawRgb[i]+(clampedRgb[i]-rawRgb[i])*fid));return{hex:rgbToHex(finalRgb),rgb:`${Math.round(finalRgb[0])}, ${Math.round(finalRgb[1])}, ${Math.round(finalRgb[2])}`}}function weAccentInk(hex){let rgb=parseHexRgb(hex)||[79,140,255];return contrastRatio(rgb,[10,10,12])>=contrastRatio(rgb,[255,255,255])?"#0a0a0c":"#ffffff"}var GLASS_PRESET_KEYS=["glassEnabled","panelGlass","bubbleOpacity","composerFrost","surfaceFrost","glassSaturation","glassBorder","glassHighlight","glassColor","glassDarkSeparate","glassFidelity","chatGlassFidelity","settingsWindowTransparency","settingsWindowBlur","settingsMaskStrength","sidebarGlass","sidebarFollowGlobal","sidebarBlur","sidebarAlpha","sidebarColor","leftSidebarGlass","leftSidebarCornerRadius","leftSidebarSquareTL","leftSidebarSquareTR","leftSidebarSquareBR","leftSidebarSquareBL","rightSidebarCornerRadius","rightSidebarSquareTL","rightSidebarSquareTR","rightSidebarSquareBR","rightSidebarSquareBL","sidebarFullClear","titlebarGlass","thinkingMode","floaterSolidBase","maskOcclusion","accent","uiColorCustom","glassMode","leftSidebarTransparency","leftSidebarBlur","titlebarTransparency","titlebarBlur","sidebarContentAlpha","sidebarContentColor","conversationColor","settingsWindowColor"],FACTORY_GLASS_PRESETS=[{id:"factory-default",origin:"builtin",nameZh:"默认晶透",nameEn:"Crystal Default",values:{glassEnabled:!0,panelGlass:68,bubbleOpacity:65,composerFrost:22,surfaceFrost:20,glassSaturation:175,glassBorder:32,glassHighlight:!0,glassColor:{light:"#ffffff",dark:"#0d1524"},glassDarkSeparate:!0,glassFidelity:100,chatGlassFidelity:100,settingsWindowTransparency:18,settingsWindowBlur:24,settingsMaskStrength:55,sidebarGlass:!0,sidebarFollowGlobal:!0,leftSidebarGlass:!0,sidebarFullClear:!1,titlebarGlass:!0,thinkingMode:"glass",floaterSolidBase:!0,maskOcclusion:24}},{id:"factory-frosted",origin:"builtin",nameZh:"重磨砂",nameEn:"Heavy Frosted",values:{glassEnabled:!0,panelGlass:56,bubbleOpacity:72,composerFrost:40,surfaceFrost:36,glassSaturation:185,glassBorder:40,glassHighlight:!0,glassColor:{light:"#ffffff",dark:"#101827"},glassDarkSeparate:!0,glassFidelity:100,chatGlassFidelity:100,settingsWindowTransparency:18,settingsWindowBlur:36,settingsMaskStrength:60,sidebarGlass:!0,sidebarFollowGlobal:!0,leftSidebarGlass:!0,sidebarFullClear:!1,titlebarGlass:!0,thinkingMode:"glass",floaterSolidBase:!0,maskOcclusion:28}},{id:"factory-readable",origin:"builtin",nameZh:"可读优先",nameEn:"High Readability",values:{glassEnabled:!0,panelGlass:35,bubbleOpacity:82,composerFrost:30,surfaceFrost:28,glassSaturation:160,glassBorder:38,glassHighlight:!0,glassColor:{light:"#ffffff",dark:"#0d1524"},glassDarkSeparate:!0,glassFidelity:100,chatGlassFidelity:100,settingsWindowTransparency:12,settingsWindowBlur:28,settingsMaskStrength:65,sidebarGlass:!0,sidebarFollowGlobal:!0,leftSidebarGlass:!0,sidebarFullClear:!1,titlebarGlass:!0,thinkingMode:"native",floaterSolidBase:!0,maskOcclusion:34}},{id:"factory-airy",origin:"builtin",nameZh:"极简通透",nameEn:"Ultra Airy",values:{glassEnabled:!0,panelGlass:84,bubbleOpacity:45,composerFrost:18,surfaceFrost:14,glassSaturation:170,glassBorder:22,glassHighlight:!0,glassColor:{light:"#ffffff",dark:"#0d1524"},glassDarkSeparate:!0,glassFidelity:72,chatGlassFidelity:78,settingsWindowTransparency:32,settingsWindowBlur:20,settingsMaskStrength:45,sidebarGlass:!0,sidebarFollowGlobal:!0,leftSidebarGlass:!1,sidebarFullClear:!0,titlebarGlass:!1,thinkingMode:"off",floaterSolidBase:!0,maskOcclusion:18}},{id:"factory-ocean",origin:"builtin",nameZh:"深海冰蓝",nameEn:"Ocean Ice",values:{glassEnabled:!0,panelGlass:68,bubbleOpacity:64,composerFrost:26,surfaceFrost:22,glassSaturation:180,glassBorder:36,glassHighlight:!0,glassColor:{light:"#eef5ff",dark:"#0c192c"},glassDarkSeparate:!0,glassFidelity:95,chatGlassFidelity:95,settingsWindowTransparency:22,settingsWindowBlur:26,settingsMaskStrength:55,sidebarGlass:!0,sidebarFollowGlobal:!0,leftSidebarGlass:!0,sidebarFullClear:!1,titlebarGlass:!0,thinkingMode:"glass",floaterSolidBase:!0,accent:"#4f8cff",maskOcclusion:24}}];function extractGlassPresetValues(config={}){let out={};for(let key of GLASS_PRESET_KEYS)config[key]!==void 0&&(out[key]=structuredClone(config[key]));return out}var PRESET_ID_RE=/^[A-Za-z0-9_-]{1,64}$/;function sanitizeUserPresets(list){if(!Array.isArray(list))return[];let out=[];for(let raw of list){if(!raw||typeof raw!="object"||Array.isArray(raw))continue;let id=typeof raw.id=="string"&&PRESET_ID_RE.test(raw.id)?raw.id:"";if(!id||id.startsWith("factory-")||out.some(p=>p.id===id))continue;let name=typeof raw.name=="string"&&raw.name.trim()?raw.name.trim().slice(0,60):"自定义预设",vals=raw.values&&typeof raw.values=="object"&&!Array.isArray(raw.values)?raw.values:{};if(out.push({id,name,origin:"user",values:extractGlassPresetValues(vals)}),out.length>=8)break}return out}var STYLE_ID="agy-skins-runtime-css";function isXtermTerminal(value){return!!(value&&typeof value=="object"&&value.options&&value._core&&typeof value.refresh=="function"&&value._core.optionsService&&typeof value._core.optionsService.onSpecificOptionChange=="function")}function isXtermAddon(value){return!!(value&&typeof value=="object"&&value._terminal&&"_renderer"in value&&typeof value.dispose=="function")}function findXtermTerminal(host){if(!host||typeof host!="object")return null;let fiberKey=Object.keys(host).find(name=>name.startsWith("__reactFiber$"));if(!fiberKey)return null;let fiber=host[fiberKey],seen=new Set,terminal=null,addon=null;for(let depth=0;fiber&&depth<14;depth++,fiber=fiber.return)for(let candidate of[fiber,fiber.alternate]){if(!candidate||seen.has(candidate))continue;seen.add(candidate);let hook=candidate.memoizedState;for(let i=0;hook&&i<80;i++,hook=hook.next){let value=hook.memoizedState?.current;if(!terminal&&isXtermTerminal(value)&&(terminal=value),!addon&&isXtermAddon(value)&&(addon=value),terminal&&addon)return{terminal,addon}}}return terminal?{terminal,addon}:null}function pct(v,fb){let n=Number(v);return Number.isFinite(n)?Math.min(100,Math.max(0,n)):fb}function cornerRadiusString(mode,sqTL,sqTR,sqBR,sqBL){if(mode==="native"&&!sqTL&&!sqTR&&!sqBR&&!sqBL)return"0px";let c=sq=>sq||mode==="native"?"0px":`${mode}px`;return`${c(sqTL)} ${c(sqTR)} ${c(sqBR)} ${c(sqBL)}`}function setRuleProp(rule,prop,val,important=!0){if(!rule)return;let strVal=String(val??"");important?(rule.getPropertyValue(prop).trim()!==strVal||rule.getPropertyPriority?.(prop)!=="important")&&rule.setProperty(prop,strVal,"important"):(rule.getPropertyValue(prop).trim()!==strVal||rule.getPropertyPriority?.(prop)==="important")&&rule.setProperty(prop,strVal)}var GlassController=class{constructor(){this.styleEl=null,this.materialRule=null,this.rules=null,this.lastMaterialKey=null,this.lastRootKey=null,this.lastPickerKey=null,this.terminalObserver=null,this.terminalRecords=new Map}update(params={}){if(typeof document>"u")return;let{enabled=!1,wallpaperEnabled=enabled,glassEnabled=!0,isPreview=!1,glassTransparency=68,bubbleOpacity=65,composerFrost=22,surfaceFrost=20,saturation=175,border=32,highlight=!0,accent="#4f8cff",glassColor=null,glassDarkSeparate=!0,glassFidelity=100,chatGlassFidelity=100,settingsWindowTransparency=18,settingsWindowBlur=24,settingsMaskStrength=55,sidebarGlass=!0,sidebarFollowGlobal=!0,sidebarBlur=18,sidebarAlpha=72,sidebarColor="#ffffff",sidebarFullClear=!1,leftSidebarGlass=!0,leftSidebarCornerRadius="native",leftSidebarSquareTL=!1,leftSidebarSquareTR=!1,leftSidebarSquareBR=!1,leftSidebarSquareBL=!1,rightSidebarCornerRadius="native",rightSidebarSquareTL=!1,rightSidebarSquareTR=!1,rightSidebarSquareBR=!1,rightSidebarSquareBL=!1,titlebarGlass=!0,thinkingMode="glass",floaterSolidBase=!0,glassMode={},leftSidebarTransparency=72,leftSidebarBlur=18,titlebarTransparency=72,titlebarBlur=18,sidebarContentAlpha=20,sidebarContentColor="",conversationColor="",settingsWindowColor="",isDark=!0}=params,root=document.documentElement,body=document.body;if(!body)return;let active=!!enabled||!!(glassEnabled&&wallpaperEnabled);if(!active&&glassEnabled===!1&&!wallpaperEnabled){this.clearAll(body);return}if(!enabled&&!glassEnabled){this.clearAll(body);return}(!this.styleEl||!document.head.contains(this.styleEl))&&(this.materialRule=null,this.rules=null,this.lastMaterialKey=null,this.lastRootKey=null,this.lastPickerKey=null,this.styleEl=document.getElementById(STYLE_ID)||document.createElement("style"),this.styleEl.id=STYLE_ID,this.styleEl.dataset.plugin="agy-skins",this.styleEl.isConnected||document.head.appendChild(this.styleEl));let glassOn=glassEnabled!==!1,modeCustom=surface=>glassMode&&typeof glassMode=="object"&&glassMode[surface]==="custom",pick=(surface,customVal,globalVal)=>modeCustom(surface)&&customVal!==void 0&&customVal!==null&&customVal!==""?customVal:globalVal,rawFid=Math.min(100,Math.max(0,pct(glassFidelity,100))),rawChatFid=Math.min(100,Math.max(0,pct(pick("conversation",chatGlassFidelity,rawFid),rawFid))),floorBase=isDark?.59:.48,floor=floorBase*(rawFid/100),chatFloor=floorBase*(rawChatFid/100),defaultTintLight="#ffffff",defaultTintDark="#0d1524",userLightColor=glassColor?.light||defaultTintLight,userDarkColor=glassDarkSeparate?glassColor?.dark||defaultTintDark:userLightColor,globalColorRaw=isDark?userDarkColor:userLightColor,clampedGlobal=weClampSurfaceColor(globalColorRaw,isDark,rawFid),chatColorRaw=pick("conversation",conversationColor,globalColorRaw),clampedChat=weClampSurfaceColor(chatColorRaw,isDark,rawChatFid),settingsColorRaw=pick("settingsWindow",settingsWindowColor,globalColorRaw),clampedSettings=weClampSurfaceColor(settingsColorRaw,isDark,rawFid),transPct=pct(glassTransparency,68),glassAlpha=glassOn?Math.max(.04,1-transPct/100)*(isDark?.62:.78):.92,bubbleAlpha=glassOn?Math.max(.04,pct(bubbleOpacity,65)/100)*(isDark?.56:.72):.92,gBlur=Math.min(60,Math.max(0,pct(surfaceFrost,20))),cBlur=Math.min(60,Math.max(0,pct(composerFrost,22))),sBlur=Math.min(60,Math.max(0,pct(pick("settingsWindow",settingsWindowBlur,gBlur),gBlur))),fBlur=glassOn?Math.min(60,Math.max(20,gBlur)):0,saturate=Math.min(220,Math.max(100,Number.isFinite(Number(saturation))?Number(saturation):175)),surfaceFrostCss=glassOn&&gBlur>0?`blur(${gBlur}px) saturate(${saturate}%) brightness(${isDark?1.04:1.01}) contrast(1.01)`:"none",composerFrostCss=glassOn&&cBlur>0?`blur(${cBlur}px) saturate(${saturate}%) brightness(${isDark?1.04:1.01}) contrast(1.01)`:"none",settingsFrostCss=glassOn&&sBlur>0?`blur(${sBlur}px) saturate(${saturate}%) brightness(${isDark?1.04:1.01}) contrast(1.01)`:"none",floatingFrostCss=glassOn&&fBlur>0?`blur(${fBlur}px) saturate(${Math.max(saturate,175)}%) brightness(${isDark?1.05:1.02}) contrast(1.01)`:"none",borderRgb=isDark?"255, 255, 255":"15, 23, 42",rawBorder=Math.min(.9,Math.max(0,pct(border,32)/100)),borderAlpha=isDark?rawBorder*.42:rawBorder*.24,borderColorCss=`rgba(${borderRgb}, ${borderAlpha.toFixed(3)})`,highlightAlpha=highlight?isDark?.16:.48:0,sheenTop=isDark?.08:.16,shadowAlpha=isDark?.26:.08,mixFormula=(baseHex,tintRgb,alphaVal,floorVal)=>`color-mix(in srgb, ${baseHex} ${(floorVal*100).toFixed(1)}%, rgba(${tintRgb}, ${Math.min(1,Math.max(0,alphaVal)).toFixed(3)}) ${((1-floorVal)*100).toFixed(1)}%)`,layer1Tint=mixFormula(clampedGlobal.hex,clampedGlobal.rgb,glassAlpha*.85,floor),layer2Tint=mixFormula(clampedGlobal.hex,clampedGlobal.rgb,glassAlpha,floor),layer3Tint=mixFormula(clampedGlobal.hex,clampedGlobal.rgb,glassAlpha*1.15,floor),elevatedTint=mixFormula(clampedGlobal.hex,clampedGlobal.rgb,glassAlpha*1.24,Math.max(floor,isDark?.62:.56)),floaterFloor=floaterSolidBase!==!1?floor*(isDark?.9:.7):floor*(isDark?.6:.44),floatingTint=mixFormula(clampedGlobal.hex,clampedGlobal.rgb,glassAlpha*1.1,floaterFloor),inputMajorTint=mixFormula(clampedChat.hex,clampedChat.rgb,glassAlpha,chatFloor),bubbleTint=mixFormula(clampedChat.hex,clampedChat.rgb,bubbleAlpha,chatFloor),codeBlockTint=mixFormula(clampedGlobal.hex,clampedGlobal.rgb,glassAlpha*.85,floor),capsuleTint=`rgba(${clampedGlobal.rgb}, ${Math.min(.45,Math.max(.08,glassAlpha*.45)).toFixed(3)})`,sTrans=pct(pick("settingsWindow",settingsWindowTransparency,transPct),18),sAlpha=glassOn?Math.max(.1,1-sTrans/100)*(isDark?.72:.84):.96,settingsFloor=Math.max(floor*.85,isDark?.54:.44),settingsTint=mixFormula(clampedSettings.hex,clampedSettings.rgb,sAlpha,settingsFloor),maskNum=pct(settingsMaskStrength,55)/100,maskStrength=maskNum.toFixed(2),modalBackdrop=isDark?`rgba(0, 0, 0, ${(.44*maskNum).toFixed(3)})`:`rgba(15, 23, 42, ${(.14*maskNum).toFixed(3)})`,inner1=isDark?"rgba(255, 255, 255, 0.055)":"rgba(10, 10, 14, 0.042)",inner2=isDark?"rgba(255, 255, 255, 0.09)":"rgba(10, 10, 14, 0.07)",inner3=isDark?"rgba(255, 255, 255, 0.14)":"rgba(10, 10, 14, 0.11)",lsAlphaPct=pct(pick("leftSidebar",leftSidebarTransparency,transPct),transPct),lsBlurPx=Math.min(60,Math.max(0,pct(pick("leftSidebar",leftSidebarBlur,gBlur),gBlur))),lsAlpha=Math.max(.04,1-lsAlphaPct/100)*(isDark?.62:.78),lsActive=glassOn&&leftSidebarGlass&&!sidebarFullClear,leftSidebarTint=lsActive?mixFormula(clampedGlobal.hex,clampedGlobal.rgb,lsAlpha,floor):"transparent",leftSidebarFrost=lsActive&&lsBlurPx>0?`blur(${lsBlurPx}px) saturate(${saturate}%) brightness(${isDark?1.04:1.01})`:"none",leftSidebarSheen=lsActive?`linear-gradient(180deg, rgba(255, 255, 255, ${sheenTop}), rgba(255, 255, 255, 0.025) 38%, rgba(255, 255, 255, 0.015))`:"none",tbAlphaPct=pct(pick("titlebar",titlebarTransparency,transPct),transPct),tbBlurPx=Math.min(60,Math.max(0,pct(pick("titlebar",titlebarBlur,gBlur),gBlur))),tbAlpha=Math.max(.04,1-tbAlphaPct/100)*(isDark?.62:.78),tbActive=glassOn&&titlebarGlass&&!sidebarFullClear,titlebarTint=tbActive?mixFormula(clampedGlobal.hex,clampedGlobal.rgb,tbAlpha,floor):"transparent",titlebarFrost=tbActive&&tbBlurPx>0?`blur(${tbBlurPx}px) saturate(${saturate}%) brightness(${isDark?1.04:1.01})`:"none",titlebarSheen=tbActive?`linear-gradient(180deg, rgba(255, 255, 255, ${sheenTop}), rgba(255, 255, 255, ${sheenTop}))`:"none",rsFollow=sidebarFollowGlobal!==!1&&!modeCustom("sidebar"),rsBlurPx=rsFollow?gBlur:Math.min(60,Math.max(0,pct(sidebarBlur,18))),rsAlphaPct=rsFollow?transPct:pct(sidebarAlpha,68),rsAlpha=Math.max(.04,1-rsAlphaPct/100)*(isDark?.62:.78),rsColorClamped=weClampSurfaceColor(rsFollow?globalColorRaw:sidebarColor||globalColorRaw,isDark,rawFid),rsActive=glassOn&&sidebarGlass&&!sidebarFullClear,rightSidebarTint=sidebarFullClear?"transparent":rsActive?mixFormula(rsColorClamped.hex,rsColorClamped.rgb,rsAlpha,floor):isDark?"#18191e":"#ffffff",rightSidebarFrost=rsActive&&rsBlurPx>0?`blur(${rsBlurPx}px) saturate(${saturate}%) brightness(${isDark?1.04:1.01})`:"none",validAccent=/^#[0-9a-f]{6}$/i.test(accent||"")?accent:"#4f8cff",accentInk=weAccentInk(validAccent),resolvedThinking=["off","glass","native"].includes(thinkingMode)?thinkingMode:"glass",scCustom=modeCustom("sidebarContent")||!!sidebarContentColor||Number(sidebarContentAlpha)!==20,scColorClamped=weClampSurfaceColor(sidebarContentColor||globalColorRaw,isDark,rawFid),scAlpha=pct(sidebarContentAlpha,20)/100*(isDark?.42:.52),sidebarRowRestBg=scCustom&&glassOn?`rgba(${scColorClamped.rgb}, ${scAlpha.toFixed(3)})`:"transparent",sidebarRowSelectedBg=scCustom&&glassOn?`color-mix(in srgb, ${validAccent} 18%, rgba(${scColorClamped.rgb}, ${Math.min(.85,scAlpha+.12).toFixed(3)}))`:`color-mix(in srgb, ${validAccent} 14%, ${inner2})`,leftRadius=cornerRadiusString(leftSidebarCornerRadius,leftSidebarSquareTL,leftSidebarSquareTR,leftSidebarSquareBR,leftSidebarSquareBL),rightRadius=cornerRadiusString(rightSidebarCornerRadius,rightSidebarSquareTL,rightSidebarSquareTR,rightSidebarSquareBR,rightSidebarSquareBL),materialKey=JSON.stringify({active,wallpaperEnabled:!!wallpaperEnabled,glassOn,isDark,layer1Tint,layer2Tint,layer3Tint,elevatedTint,floatingTint,inner1,inner2,inner3,inputMajorTint,bubbleTint,codeBlockTint,capsuleTint,settingsTint,sBlur,maskStrength,modalBackdrop,surfaceFrostCss,composerFrostCss,settingsFrostCss,floatingFrostCss,leftSidebarTint,leftSidebarFrost,leftSidebarSheen,lsActive,titlebarTint,titlebarFrost,titlebarSheen,tbActive,rightSidebarTint,rightSidebarFrost,rsActive,sidebarRowRestBg,sidebarRowSelectedBg,leftRadius,rightRadius,borderRgb,borderAlpha,highlightAlpha,sheenTop,shadowAlpha,validAccent,accentInk,resolvedThinking,floaterSolidBase:!!floaterSolidBase,sidebarFullClear:!!sidebarFullClear});if(this.lastMaterialKey===materialKey&&this.styleEl.isConnected&&(isPreview||this.lastRootKey===materialKey))return;for(let target of[root,body])target?.getAttribute?.("data-agy-skins-active")!=="true"&&target?.setAttribute?.("data-agy-skins-active","true"),wallpaperEnabled?target?.getAttribute?.("data-agy-skins-wallpaper")!=="true"&&target?.setAttribute?.("data-agy-skins-wallpaper","true"):target?.getAttribute?.("data-agy-skins-wallpaper")&&target?.removeAttribute?.("data-agy-skins-wallpaper");body.getAttribute("data-agy-thinking-mode")!==resolvedThinking&&body.setAttribute("data-agy-thinking-mode",resolvedThinking),floaterSolidBase!==!1?body.setAttribute("data-agy-floater-solid","true"):body.removeAttribute("data-agy-floater-solid"),sidebarFullClear?body.setAttribute("data-agy-sidebar-fullclear","true"):body.removeAttribute("data-agy-sidebar-fullclear"),titlebarGlass&&!sidebarFullClear?body.setAttribute("data-agy-titlebar-glass","true"):body.removeAttribute("data-agy-titlebar-glass"),leftSidebarGlass&&!sidebarFullClear?body.setAttribute("data-agy-left-sidebar","true"):body.removeAttribute("data-agy-left-sidebar");let vars={"--we-readability-base":clampedGlobal.hex,"--we-readability-floor":String(floor.toFixed(3)),"--we-chat-readability-base":clampedChat.hex,"--we-chat-readability-floor":String(chatFloor.toFixed(3)),"--we-accent-src":validAccent,"--we-accent":validAccent,"--we-accent-ink":accentInk,"--agy-skins-accent":validAccent,"--we-layer-1":layer1Tint,"--we-layer-2":layer2Tint,"--we-layer-3":layer3Tint,"--we-inner-1":inner1,"--we-inner-2":inner2,"--we-inner-3":inner3,"--we-elevated-fill":elevatedTint,"--we-floating-tint":floatingTint,"--we-input-major":inputMajorTint,"--we-bubble-fill":bubbleTint,"--we-code-block-fill":codeBlockTint,"--we-capsule-fill":capsuleTint,"--we-settings-tint":settingsTint,"--we-settings-frost":settingsFrostCss,"--we-settings-blur-px":`${sBlur}px`,"--we-mask-strength":maskStrength,"--we-modal-backdrop":modalBackdrop,"--we-surface-frost":surfaceFrostCss,"--we-composer-frost":composerFrostCss,"--we-floating-frost":floatingFrostCss,"--we-sidebar-tint":leftSidebarTint,"--we-sidebar-frost":leftSidebarFrost,"--we-sidebar-sheen":leftSidebarSheen,"--we-titlebar-tint":titlebarTint,"--we-titlebar-frost":titlebarFrost,"--we-titlebar-sheen":titlebarSheen,"--we-right-sidebar-tint":rightSidebarTint,"--we-right-sidebar-frost":rightSidebarFrost,"--we-sidebar-row-bg":sidebarRowRestBg,"--we-border-rgb":borderRgb,"--we-border-alpha":String(borderAlpha.toFixed(3)),"--we-highlight-alpha":String(highlightAlpha.toFixed(3)),"--we-sheen-top":String(sheenTop),"--we-shadow-alpha":String(shadowAlpha),"--we-left-radius":leftRadius,"--we-right-radius":rightRadius,"--agy-skins-chrome-tint":layer2Tint,"--agy-skins-card-tint":inputMajorTint,"--agy-skins-sidebar-tint":leftSidebarTint,"--agy-skins-floating-tint":floatingTint,"--agy-skins-overlay-tint":settingsTint,"--agy-skins-bubble-tint":bubbleTint,"--agy-skins-frost":surfaceFrostCss,"--agy-skins-composer-frost":composerFrostCss,"--agy-skins-overlay-frost":settingsFrostCss},rootImportantVars={"--onyx-frame":"transparent","--onyx-well":inner1,"--onyx-raised":elevatedTint,"--onyx-selected":`color-mix(in srgb, ${validAccent} 18%, ${elevatedTint})`,"--onyx-key":inner2,"--sidebar-secondary":`color-mix(in srgb, ${validAccent} 14%, ${inner2})`,"--sidebar-muted":inner1,"--secondary":inner2,"--color-secondary":inner2,"--muted":inner1,"--color-muted":inner1,"--card":layer2Tint,"--color-card":layer2Tint,"--popover":floatingTint,"--color-popover":floatingTint,"--glass":inputMajorTint,"--border":borderColorCss,"--color-border":borderColorCss,"--card-border":borderColorCss,"--glass-border":borderColorCss,"--menu-border":borderColorCss,"--color-menu-border":borderColorCss,"--color-overlay-default":floatingTint,"--rt-color-white":floatingTint,"--rt-color-dark":floatingTint,"--rt-opacity":"1","--sdk-toolbar-bg":floatingTint,"--sdk-scrollbar-popover-bg":floatingTint,"--sdk-comment-card-bg":layer2Tint,"--glass-highlight":`rgba(255, 255, 255, ${highlightAlpha.toFixed(3)})`},composerSheen=`linear-gradient(180deg, rgba(255, 255, 255, ${sheenTop}), rgba(255, 255, 255, 0.04) 38%, rgba(255, 255, 255, 0.015))`,composerShadow=`inset 0 1px 0 rgba(255, 255, 255, ${highlightAlpha.toFixed(3)}), inset 0 0 0 1px ${borderColorCss}, 0 14px 36px -10px rgba(0, 0, 0, ${shadowAlpha})`,bubbleSheen=`linear-gradient(180deg, rgba(255, 255, 255, ${sheenTop}), rgba(255, 255, 255, 0.04) 40%, rgba(255, 255, 255, 0.01))`,bubbleShadow=`inset 0 1px 0 rgba(255, 255, 255, ${highlightAlpha.toFixed(3)}), inset 0 0 0 1px ${borderColorCss}`,settingsSheen=`linear-gradient(180deg, rgba(255, 255, 255, ${sheenTop}), rgba(255, 255, 255, 0.025) 38%, rgba(255, 255, 255, 0.04))`,settingsShadow=`inset 0 1px 0 rgba(255, 255, 255, ${highlightAlpha.toFixed(3)}), inset 0 0 0 1px ${borderColorCss}, 0 24px 80px rgba(0, 7, 18, 0.28)`,floatingSheen=glassOn?`linear-gradient(180deg, rgba(255, 255, 255, ${sheenTop}), rgba(255, 255, 255, 0.03) 42%, rgba(255, 255, 255, 0.01))`:"none",floatingShadow=`inset 0 1px 0 rgba(255, 255, 255, ${highlightAlpha.toFixed(3)}), inset 0 0 0 1px ${borderColorCss}, 0 16px 42px -10px rgba(0, 0, 0, ${(shadowAlpha*1.15).toFixed(3)}), 0 4px 12px -2px rgba(0, 0, 0, ${(shadowAlpha*.6).toFixed(3)})`,selectedBorderColor=`color-mix(in srgb, ${validAccent} 24%, ${borderColorCss})`,selectedRowShadow=`inset 0 1px 0 rgba(255, 255, 255, ${(highlightAlpha*.6).toFixed(3)}), inset 0 0 0 1px ${selectedBorderColor}`;if(this.rules){setRuleProp(this.rules.topbar,"background-color",tbActive?titlebarTint:"transparent"),setRuleProp(this.rules.topbar,"background-image",tbActive?titlebarSheen:"none"),setRuleProp(this.rules.topbar,"backdrop-filter",tbActive?titlebarFrost:"none"),setRuleProp(this.rules.topbar,"-webkit-backdrop-filter",tbActive?titlebarFrost:"none"),setRuleProp(this.rules.leftSidebar,"background-color",leftSidebarTint),setRuleProp(this.rules.leftSidebar,"background-image",leftSidebarSheen),setRuleProp(this.rules.leftSidebar,"backdrop-filter",leftSidebarFrost),setRuleProp(this.rules.leftSidebar,"-webkit-backdrop-filter",leftSidebarFrost),setRuleProp(this.rules.leftSidebar,"border-radius",leftRadius),setRuleProp(this.rules.rightSidebar,"background-color",rightSidebarTint),setRuleProp(this.rules.rightSidebar,"background-image",leftSidebarSheen),setRuleProp(this.rules.rightSidebar,"backdrop-filter",rightSidebarFrost),setRuleProp(this.rules.rightSidebar,"-webkit-backdrop-filter",rightSidebarFrost),setRuleProp(this.rules.rightSidebar,"border-radius",rightRadius),setRuleProp(this.rules.newChatBtn,"background-color",inner2),setRuleProp(this.rules.newChatBtn,"border-color",borderColorCss),setRuleProp(this.rules.newChatBtn,"box-shadow",bubbleShadow),setRuleProp(this.rules.selectedRow,"background-color",sidebarRowSelectedBg),setRuleProp(this.rules.selectedRow,"box-shadow",selectedRowShadow),setRuleProp(this.rules.composerCard,"background-color",inputMajorTint),setRuleProp(this.rules.composerCard,"background-image",composerSheen),setRuleProp(this.rules.composerCard,"box-shadow",composerShadow),setRuleProp(this.rules.composerBefore,"backdrop-filter",composerFrostCss),setRuleProp(this.rules.composerBefore,"-webkit-backdrop-filter",composerFrostCss),setRuleProp(this.rules.bubbles,"background-color",resolvedThinking==="native"?"":bubbleTint),setRuleProp(this.rules.bubbles,"background-image",resolvedThinking==="native"?"":bubbleSheen),setRuleProp(this.rules.bubbles,"border-color",borderColorCss),setRuleProp(this.rules.bubbles,"box-shadow",resolvedThinking==="native"?"":bubbleShadow),setRuleProp(this.rules.bubbles,"backdrop-filter",resolvedThinking==="glass"?surfaceFrostCss:"none"),setRuleProp(this.rules.bubbles,"-webkit-backdrop-filter",resolvedThinking==="glass"?surfaceFrostCss:"none"),setRuleProp(this.rules.chatPre,"background-color",resolvedThinking==="native"?inner2:codeBlockTint),setRuleProp(this.rules.chatPre,"border-color",borderColorCss),setRuleProp(this.rules.chatPre,"backdrop-filter",resolvedThinking==="glass"?surfaceFrostCss:"none"),setRuleProp(this.rules.chatPre,"-webkit-backdrop-filter",resolvedThinking==="glass"?surfaceFrostCss:"none"),setRuleProp(this.rules.settingsBackdrop,"background-color",modalBackdrop),setRuleProp(this.rules.settingsModal,"background-color",settingsTint),setRuleProp(this.rules.settingsModal,"background-image",settingsSheen),setRuleProp(this.rules.settingsModal,"backdrop-filter",settingsFrostCss),setRuleProp(this.rules.settingsModal,"-webkit-backdrop-filter",settingsFrostCss),setRuleProp(this.rules.settingsModal,"border-color",borderColorCss),setRuleProp(this.rules.settingsModal,"box-shadow",settingsShadow),setRuleProp(this.rules.floaters,"background-color",floatingTint),setRuleProp(this.rules.floaters,"background-image",floatingSheen),setRuleProp(this.rules.floaters,"backdrop-filter",floatingFrostCss),setRuleProp(this.rules.floaters,"-webkit-backdrop-filter",floatingFrostCss),setRuleProp(this.rules.floaters,"border-color",borderColorCss),setRuleProp(this.rules.floaters,"box-shadow",floatingShadow);let pickerKey=`${inner1}|${inner2}|${inner3}|${borderRgb}|${borderAlpha}|${validAccent}|${accentInk}|${clampedGlobal.hex}`;if(this.lastPickerKey!==pickerKey&&this.rules.pickerVars&&(setRuleProp(this.rules.pickerVars,"--we-inner-1",inner1,!1),setRuleProp(this.rules.pickerVars,"--we-inner-2",inner2,!1),setRuleProp(this.rules.pickerVars,"--we-inner-3",inner3,!1),setRuleProp(this.rules.pickerVars,"--we-border-rgb",borderRgb,!1),setRuleProp(this.rules.pickerVars,"--we-border-alpha",String(borderAlpha.toFixed(3)),!1),setRuleProp(this.rules.pickerVars,"--we-readability-base",clampedGlobal.hex,!1),setRuleProp(this.rules.pickerVars,"--we-accent-src",validAccent,!1),setRuleProp(this.rules.pickerVars,"--we-accent-ink",accentInk,!1),this.lastPickerKey=pickerKey),!isPreview&&this.materialRule){for(let[k,v]of Object.entries(vars))setRuleProp(this.materialRule,k,v,!1);for(let[k,v]of Object.entries(rootImportantVars))setRuleProp(this.materialRule,k,v,!0);this.lastRootKey=materialKey}this.lastMaterialKey=materialKey;return}let varLines=Object.entries(vars).map(([k,v])=>`  ${k}: ${v};`).join(`
`),importantVarLines=Object.entries(rootImportantVars).map(([k,v])=>`  ${k}: ${v} !important;`).join(`
`),css=`
/* 0. Root material tokens (synced on commit only, not 60fps drags) */
html[data-agy-skins-active="true"],
body[data-agy-skins-active="true"] {
${varLines}
${importantVarLines}
}

/* 1. Scoped .we-picker tokens (never invalidates host workbench DOM) */
.we-picker {
  --we-inner-1: ${inner1};
  --we-inner-2: ${inner2};
  --we-inner-3: ${inner3};
  --we-border-rgb: ${borderRgb};
  --we-border-alpha: ${borderAlpha.toFixed(3)};
  --we-readability-base: ${clampedGlobal.hex};
  --we-accent-src: ${validAccent};
  --we-accent-ink: ${accentInk};
}

/* 2. Top bar rule */
body[data-agy-skins-active="true"] .agy-shell > .shrink-0 {
  background-color: ${tbActive?titlebarTint:"transparent"} !important;
  background-image: ${tbActive?titlebarSheen:"none"} !important;
  backdrop-filter: ${tbActive?titlebarFrost:"none"} !important;
  -webkit-backdrop-filter: ${tbActive?titlebarFrost:"none"} !important;
  border-bottom: none !important;
  box-shadow: none !important;
}

/* 3. Left sidebar rule */
body[data-agy-skins-active="true"] [data-testid="sidebar-split"] > :first-child {
  background-color: ${leftSidebarTint} !important;
  background-image: ${leftSidebarSheen} !important;
  backdrop-filter: ${leftSidebarFrost} !important;
  -webkit-backdrop-filter: ${leftSidebarFrost} !important;
  border-radius: ${leftRadius} !important;
  border-right: none !important;
  box-shadow: none !important;
}

/* 4. Right side panel unified from y=30 top strip through body */
body[data-agy-skins-active="true"] [data-side-panel-focus-scope]:not([data-has-browser-hole="true"]):not(:has([data-browser-hole]:not([data-browser-hole="false"]))) {
  background-color: ${rightSidebarTint} !important;
  background-image: ${leftSidebarSheen} !important;
  backdrop-filter: ${rightSidebarFrost} !important;
  -webkit-backdrop-filter: ${rightSidebarFrost} !important;
  border-radius: ${rightRadius} !important;
  box-shadow: none !important;
}

/* 5. Sidebar elevated button */
body[data-agy-skins-active="true"] :is(.agy-sidebar-raised, [data-testid="new-conversation-button"]) {
  background-color: ${inner2} !important;
  border-color: ${borderColorCss} !important;
  box-shadow: ${bubbleShadow} !important;
}

/* 6. Selected sidebar row */
body[data-agy-skins-active="true"] .agy-sidebar-row[data-selected="true"] {
  background-color: ${sidebarRowSelectedBg} !important;
  --row-bg: transparent !important;
  box-shadow: ${selectedRowShadow} !important;
}

/* 7. Composer card */
body[data-agy-skins-active="true"] .surface-composer > .surface-composer-card {
  position: relative;
  isolation: isolate;
  background-color: ${inputMajorTint} !important;
  background-image: ${composerSheen} !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  box-shadow: ${composerShadow} !important;
}

/* 8. Composer ::before frost carrier */
body[data-agy-skins-active="true"] .surface-composer > .surface-composer-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  z-index: -1;
  backdrop-filter: ${composerFrostCss} !important;
  -webkit-backdrop-filter: ${composerFrostCss} !important;
}

/* 9. User message bubbles */
body[data-agy-skins-active="true"]:not([data-agy-thinking-mode="native"]) :is([data-testid="user-message-bubble"], .agy-user-bubble) {
  background-color: ${bubbleTint} !important;
  background-image: ${bubbleSheen} !important;
  border-color: ${borderColorCss} !important;
  box-shadow: ${bubbleShadow} !important;
  backdrop-filter: ${resolvedThinking==="glass"?surfaceFrostCss:"none"} !important;
  -webkit-backdrop-filter: ${resolvedThinking==="glass"?surfaceFrostCss:"none"} !important;
}

/* 10. Markdown code/tables */
body[data-agy-skins-active="true"]:not([data-agy-thinking-mode="native"]) [data-markdown-root] :is(pre, table) {
  background-color: ${codeBlockTint} !important;
  border-color: ${borderColorCss} !important;
  backdrop-filter: ${resolvedThinking==="glass"?surfaceFrostCss:"none"} !important;
  -webkit-backdrop-filter: ${resolvedThinking==="glass"?surfaceFrostCss:"none"} !important;
}

/* 11. Settings modal backdrop scrim (no fullscreen video blur pass!) */
body[data-agy-skins-active="true"] .settings-modal-backdrop,
#agy-skins-studio-backdrop {
  background-color: ${modalBackdrop} !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

/* 12. Settings modal & Alt+Shift+W frosted sheet */
body[data-agy-skins-active="true"] :is(
  .settings-modal-container,
  #agy-skins-studio-dialog,
  .agy-dialog:not([data-testid^="overview-panel"]),
  [role="alertdialog"],
  [role="dialog"]:not(#agy-skins-studio-dialog):not([data-testid^="overview-panel"]):not(.agy-overlay):not(.surface-glass)
) {
  background-color: ${settingsTint} !important;
  background-image: ${settingsSheen} !important;
  backdrop-filter: ${settingsFrostCss} !important;
  -webkit-backdrop-filter: ${settingsFrostCss} !important;
  border-color: ${borderColorCss} !important;
  box-shadow: ${settingsShadow} !important;
}

/* 13. Floating menus, context menus, tooltips, overview panels, toasts & portals */
body[data-agy-skins-active="true"] :is(
  .agy-overlay,
  .agy-popover,
  .agy-fastpick,
  .agy-toast,
  .agy-tip-card,
  .agy-selection-pill,
  .agy-scroll-bottom,
  .compact-tooltip,
  .quick-input-widget,
  .toast-root,
  .aux-drawer-popup,
  .toolbar-overflow-dropdown,
  .scrollbar-markers-popover,
  .floating-comment-card,
  .reactTooltipComponenttooltip,
  .reactTooltipComponentlight,
  .reactTooltipComponentdark,
  .surface-glass:not(.surface-composer-card):not(.agy-user-bubble),
  .surface-opaque:not([data-browser-hole]):not([data-has-browser-hole="true"]),
  .agy-skins-context-menu,
  .agy-skins-context-submenu,
  .monaco-menu,
  .context-view .monaco-menu-container,
  [data-select-popup],
  [data-testid="context-menu-popup"],
  [data-testid="context-menu-submenu-popup"],
  [data-testid="overview-panel-host-overlay"],
  [data-testid="overview-panel-host-gutter"],
  [data-testid="overview-panel-host-sibling"],
  [data-testid="in-tab-sidebar-overlay"],
  [data-testid="dictation-languages-popover"],
  [data-testid="side-panel-popover"],
  [data-radix-popper-content-wrapper] > *,
  [data-base-ui-portal] :is([role="listbox"], [role="menu"], [role="tooltip"], .agy-overlay, .surface-glass, [data-select-popup]),
  [role="menu"],
  [role="menubar"],
  [role="listbox"],
  [role="tooltip"]
) {
  background-color: ${floatingTint} !important;
  background-image: ${floatingSheen} !important;
  backdrop-filter: ${floatingFrostCss} !important;
  -webkit-backdrop-filter: ${floatingFrostCss} !important;
  border-color: ${borderColorCss} !important;
  box-shadow: ${floatingShadow} !important;
}

/* Static structural clears */
html[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"],
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] {
  --background: transparent !important;
  --color-background: transparent !important;
  --shell: transparent !important;
  --shell-canvas: transparent !important;
  --content: transparent !important;
  --home-glow: transparent !important;
  background-color: transparent !important;
}

body[data-agy-skins-active="true"] :is(
  .settings-modal-container,
  #agy-skins-studio-dialog,
  [data-testid="sidebar-split"] > :first-child,
  [data-side-panel-focus-scope]
) {
  --card: var(--we-inner-1) !important;
  --color-card: var(--we-inner-1) !important;
  --onyx-raised: var(--we-inner-2) !important;
  --onyx-well: var(--we-inner-1) !important;
}

body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] :is(
  .agy-shell,
  .agy-sheet,
  .agy-inset-shell,
  [data-split-root],
  [data-split-fill-edge],
  [data-main-content-header],
  [data-main-content-body],
  [class*="@container/titlebar"],
  [data-tiling-pane]:not([data-browser-hole]),
  [data-pane-id]:not([data-browser-hole])
) {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-color: transparent !important;
  box-shadow: none !important;
}

body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] .agy-sheet[data-sheet-inset] [data-main-content-body],
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] .agy-inset-shell [data-side-panel-body] {
  margin: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  background-color: transparent !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] .agy-sheet[data-sheet-inset] [data-main-content-body]::after,
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] .agy-sheet[data-sheet-inset] [data-main-content-body]::before,
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] .agy-inset-shell [data-side-panel-body]::after,
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-split-panes] .agy-sheet[data-sheet-inset] [data-tiling-pane]::after,
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-split-panes] .agy-sheet[data-sheet-inset] [data-main-content-body] > [data-testid="bottom-terminal-panel"]::after,
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] .agy-sheet[data-sheet-inset] [data-hoisted-slot-rim="side"] {
  content: none !important;
  display: none !important;
  box-shadow: none !important;
}
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-split-fill-edge] > .shrink-0,
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] .agy-inset-shell [data-side-panel-strip],
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-split-panes] .agy-sheet[data-sheet-inset] [data-main-content-body] > [data-testid="bottom-terminal-panel"],
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-split-panes] .agy-sheet[data-sheet-inset] [data-testid="tiling-splitter"] > [data-splitter-band] {
  background: transparent !important;
  background-color: transparent !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  box-shadow: none !important;
  border-color: transparent !important;
}
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] .agy-shell {
  position: relative !important;
  z-index: 1 !important;
}

body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-main-content-body] .pointer-events-none.absolute.bottom-0,
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-main-content-body] [class*="from-background"],
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-main-content-body] [class*="to-background"],
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-main-content-body] :has(> .surface-composer),
body[data-agy-skins-active="true"][data-agy-skins-wallpaper="true"] [data-main-content-body] :has(> .surface-composer) > [class*="bg-gradient"] {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
}

body[data-agy-skins-active="true"] [data-testid="sidebar-split"] .bg-sidebar:not(.surface-opaque):not(.agy-overlay):not([data-browser-occluder="true"]),
body[data-agy-skins-active="true"] .agy-shell > .shrink-0 .bg-sidebar:not(.surface-opaque):not(.agy-overlay):not([data-browser-occluder="true"]),
body[data-agy-skins-active="true"] [data-testid="conversation-list-sidebar"],
body[data-agy-skins-active="true"] [data-testid="sidebar-navigation-items"],
body[data-agy-skins-active="true"] .agy-sidebar-row .agy-row-actions,
body[data-agy-skins-active="true"] .agy-status-overflow,
body[data-agy-skins-active="true"] .surface-composer,
body[data-agy-skins-active="true"] .settings-modal-container [data-testid="settings-sidebar"],
body[data-agy-skins-active="true"] .settings-modal-container .bg-background,
body[data-agy-skins-active="true"] .settings-modal-container .bg-sidebar {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  box-shadow: none !important;
}

body[data-agy-skins-active="true"][data-has-browser-hole="true"] [data-has-browser-hole="true"],
body[data-agy-skins-active="true"][data-has-browser-hole="true"] [data-browser-hole]:not([data-browser-hole="false"]),
body[data-agy-skins-active="true"][data-has-browser-hole="true"] .browser-hole-opaque:not([data-has-browser-hole="true"]) {
  background: transparent !important;
  background-color: transparent !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

body[data-agy-skins-active="true"][data-agy-thinking-mode="glass"] :is([data-testid="tool-group-collapsible"], [data-testid="worked-for-collapsible"]) {
  backdrop-filter: blur(16px) !important;
  -webkit-backdrop-filter: blur(16px) !important;
}
body[data-agy-skins-active="true"]:not([data-agy-thinking-mode="native"]) [data-markdown-root] th {
  background-color: var(--we-inner-1) !important;
}
body[data-agy-skins-active="true"]:not([data-agy-thinking-mode="native"]) [data-markdown-root] :not(pre) > code {
  background-color: var(--we-capsule-fill) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

body[data-agy-skins-active="true"] .settings-modal-container [data-testid="settings-sidebar"] {
  border-right: 1px solid var(--border) !important;
}
body[data-agy-skins-active="true"] .settings-modal-container .bg-card {
  background-color: var(--we-inner-1) !important;
  border-color: var(--border) !important;
}
body[data-agy-skins-active="true"] .reactTooltipComponentcontent {
  background: transparent !important;
  color: var(--foreground) !important;
}
body[data-agy-skins-active="true"] .reactTooltipCorearrow {
  background-color: var(--we-floating-tint) !important;
}
body[data-agy-skins-active="true"] .agy-takeover-card {
  background-color: var(--we-input-major) !important;
  backdrop-filter: var(--we-composer-frost) !important;
  -webkit-backdrop-filter: var(--we-composer-frost) !important;
  border-color: var(--border) !important;
}
body[data-agy-skins-active="true"] :is(.agy-card, .artifact-card, .agy-spotlight-card, .agy-callout:not([role="alert"])) {
  background-color: var(--we-inner-1) !important;
  border-color: var(--border) !important;
}
body[data-agy-skins-active="true"] :is([data-testid="modal-backdrop"], .aux-drawer-backdrop, [data-testid="in-tab-sidebar-scrim"]) {
  background-color: var(--we-modal-backdrop) !important;
}
body[data-agy-skins-active="true"] :is(
  .agy-overlay-item:is(:hover, :focus-visible, [data-highlighted], [data-popup-open], [aria-expanded="true"]),
  .agy-skins-ctx-item:is(:hover, :focus-visible, [data-highlighted="true"], [data-submenu-open="true"]),
  [role="menuitem"]:is(:hover, :focus-visible, [data-highlighted], [data-popup-open]),
  [role="menuitemcheckbox"]:is(:hover, :focus-visible, [data-highlighted]),
  [role="menuitemradio"]:is(:hover, :focus-visible, [data-highlighted]),
  [role="option"]:is(:hover, :focus-visible, [data-highlighted], [aria-selected="true"]),
  [data-testid="title-menu-bar-option"]:is(:hover, :focus-visible),
  [data-testid^="overview-panel-row-"]:is(:hover, :focus-visible)
) {
  background-color: color-mix(in srgb, var(--we-accent) 14%, var(--we-inner-2)) !important;
}
body[data-agy-skins-active="true"] :is(.xterm, .xterm-screen, .xterm-viewport) {
  background-color: transparent !important;
}

@keyframes agySkinsCtxIn {
  from {
    opacity: 0;
    transform: translateY(-3px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.agy-skins-context-menu {
  position: fixed !important;
  z-index: 2147483000 !important;
  box-sizing: border-box !important;
  min-width: 176px !important;
  max-width: 320px !important;
  padding: 4px !important;
  border-radius: 11px !important;
  border-width: 1px !important;
  border-style: solid !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 1px !important;
  color: var(--foreground, inherit) !important;
  font-family: var(--agy-skins-font-family, inherit) !important;
  font-size: 13px !important;
  line-height: 1.35 !important;
  outline: none !important;
  user-select: none !important;
  transform-origin: top left !important;
  animation: agySkinsCtxIn 120ms cubic-bezier(0.2, 0.9, 0.25, 1) !important;
}

.agy-skins-ctx-item {
  width: 100% !important;
  box-sizing: border-box !important;
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  padding: 5px 8px !important;
  margin: 0 !important;
  border: none !important;
  border-radius: 7px !important;
  background: transparent !important;
  color: inherit !important;
  font-family: inherit !important;
  font-size: 13px !important;
  font-weight: 450 !important;
  line-height: 1.35 !important;
  text-align: left !important;
  cursor: pointer !important;
  outline: none !important;
  transition: background-color 110ms ease, color 110ms ease !important;
}

.agy-skins-ctx-item[disabled],
.agy-skins-ctx-item[data-disabled="true"] {
  opacity: 0.42 !important;
  cursor: not-allowed !important;
}

.agy-skins-ctx-item[data-destructive="true"] {
  color: var(--destructive, #ef4444) !important;
}

.agy-skins-ctx-item[data-destructive="true"]:is(:hover, :focus-visible, [data-highlighted="true"]) {
  background-color: color-mix(in srgb, var(--destructive, #ef4444) 14%, transparent) !important;
}

.agy-skins-ctx-icon {
  width: 16px !important;
  height: 16px !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex-shrink: 0 !important;
  opacity: 0.86 !important;
}

.agy-skins-ctx-label {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}

.agy-skins-ctx-shortcut {
  margin-left: auto !important;
  padding-left: 16px !important;
  flex-shrink: 0 !important;
  font-size: 11.5px !important;
  opacity: 0.65 !important;
}

.agy-skins-ctx-arrow {
  margin-left: auto !important;
  padding-left: 8px !important;
  display: inline-flex !important;
  align-items: center !important;
  flex-shrink: 0 !important;
  opacity: 0.7 !important;
}

.agy-skins-ctx-sep {
  height: 1px !important;
  margin: 4px 6px !important;
  background-color: var(--border, rgba(128, 136, 152, 0.25)) !important;
  opacity: 0.85 !important;
}

body[data-agy-skins-active="true"] .agy-sidebar-row:not([data-selected="true"]):not(:hover) {
  background-color: var(--we-sidebar-row-bg, transparent);
}

@keyframes agySkinsModalIn {
  from {
    opacity: 0;
    transform: translate3d(0, 6px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@keyframes agySkinsModalOut {
  from {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
  to {
    opacity: 0;
    transform: translate3d(0, 4px, 0);
  }
}

/* Keep Settings glass steady without scale() + nested backdrop-filter RenderPass thrashing */
body[data-agy-skins-active="true"] .settings-modal-container {
  contain: layout paint;
  transition: border-color 160ms ease, box-shadow 160ms ease !important;
}
body[data-agy-skins-active="true"] .settings-modal-container.animate-modalScaleIn {
  animation: agySkinsModalIn 160ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
}
body[data-agy-skins-active="true"] .settings-modal-container.animate-modalScaleOut {
  animation: agySkinsModalOut 140ms ease forwards !important;
}
body[data-agy-skins-active="true"] :is(.settings-modal-container, #agy-skins-studio-dialog) :is(.surface-opaque, .surface-glass, [role="listbox"], [role="menubar"]):not(.agy-skins-context-menu):not(.agy-skins-context-submenu) {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
`;this.styleEl.textContent=css;let cssRules=this.styleEl.sheet?.cssRules;this.materialRule=cssRules?.[0]?.style||null,cssRules&&cssRules.length>=14&&(this.rules={rootVars:cssRules[0].style,pickerVars:cssRules[1].style,topbar:cssRules[2].style,leftSidebar:cssRules[3].style,rightSidebar:cssRules[4].style,newChatBtn:cssRules[5].style,selectedRow:cssRules[6].style,composerCard:cssRules[7].style,composerBefore:cssRules[8].style,bubbles:cssRules[9].style,chatPre:cssRules[10].style,settingsBackdrop:cssRules[11].style,settingsModal:cssRules[12].style,floaters:cssRules[13].style}),this.lastMaterialKey=materialKey,isPreview||(this.lastRootKey=materialKey),this.lastPickerKey=`${inner1}|${inner2}|${inner3}|${borderRgb}|${borderAlpha}|${validAccent}|${accentInk}|${clampedGlobal.hex}`,this.syncTerminalObserver()}clearAll(body){let root=typeof document<"u"?document.documentElement:null;for(let attr of["data-agy-skins-active","data-agy-skins-wallpaper","data-agy-thinking-mode","data-agy-floater-solid","data-agy-sidebar-fullclear","data-agy-titlebar-glass","data-agy-left-sidebar"])body?.removeAttribute?.(attr),root?.removeAttribute?.(attr);(this.styleEl||document.getElementById(STYLE_ID))?.remove(),this.styleEl=null,this.materialRule=null,this.rules=null,this.lastMaterialKey=null,this.lastRootKey=null,this.lastPickerKey=null,this.releaseTerminalObserver()}syncTerminalObserver(){if(typeof MutationObserver!="function"||typeof document>"u"||this.terminalObserver)return;let pendingRoots=new Set,rafId=0;this.terminalObserver=new MutationObserver(entries=>{for(let entry of entries)for(let node of entry.addedNodes||[])node?.nodeType===1&&(node.id?.startsWith?.("agy-skins-")||node.classList?.contains?.("settings-modal-backdrop")||node.classList?.contains?.("agy-overlay")||node.hasAttribute?.("data-base-ui-portal")||pendingRoots.add(node));if(!pendingRoots.size||rafId)return;rafId=(typeof requestAnimationFrame=="function"?requestAnimationFrame:cb=>setTimeout(cb,0))(()=>{rafId=0;for(let[term,rec]of this.terminalRecords)rec.host&&!rec.host.isConnected&&this.terminalRecords.delete(term);for(let root of pendingRoots)root.isConnected&&this.applyTerminalSurface(root);pendingRoots.clear()})}),this.terminalObserver.observe(document.body,{childList:!0,subtree:!0}),this.applyTerminalSurface(document.body)}applyTerminalSurface(root){if(!root?.querySelectorAll)return;let hosts=[];root.matches?.(".xterm")&&hosts.push(root),hosts.push(...root.querySelectorAll(".xterm"));for(let host of hosts){let found=findXtermTerminal(host);if(!found?.terminal)continue;let{terminal,addon}=found,rec=this.terminalRecords.get(terminal);rec?rec.host=host:(rec={host,terminal,addon,hostTheme:{...terminal.options?.theme||{}},originalAlpha:terminal.options?.allowTransparency},this.terminalRecords.set(terminal,rec));try{terminal.options.allowTransparency=!0,terminal.options.theme={...terminal.options?.theme||{},background:"rgba(0, 0, 0, 0)"},addon?.clearTextureAtlas?.(),terminal.refresh(0,Math.max(0,terminal.rows-1))}catch{}}}releaseTerminalObserver(){this.terminalObserver?.disconnect(),this.terminalObserver=null;for(let rec of this.terminalRecords.values())try{rec.terminal.options.allowTransparency=rec.originalAlpha,rec.terminal.options.theme={...rec.hostTheme},rec.addon?.clearTextureAtlas?.(),rec.terminal.refresh(0,Math.max(0,rec.terminal.rows-1))}catch{}this.terminalRecords.clear()}destroy(){this.update({enabled:!1,glassEnabled:!1,wallpaperEnabled:!1})}};var FONT_STYLE_ID="agy-skins-font-css",SURFACES=':is([data-main-content-body], [data-testid="conversation-view"], [data-testid="sidebar-split"] > :first-child, .surface-composer, [class*="@container/titlebar"])',COMPONENT_SELECTORS={markdown:"[data-markdown-root]",codeBlock:"[data-markdown-root] :is(pre, code, kbd)",terminal:".xterm",table:"[data-markdown-root] :is(table, th, td)"},ROLE_SELECTORS={"markdown-h1":"[data-markdown-root] h1","markdown-h2":"[data-markdown-root] h2","markdown-h3":"[data-markdown-root] h3","markdown-h4":"[data-markdown-root] h4","markdown-base":"[data-markdown-root]","markdown-small":"[data-markdown-root] :is(small, .text-xs)","markdown-code":"[data-markdown-root] :not(pre) > code","markdown-code-block":"[data-markdown-root] :is(pre, pre code)","markdown-table":"[data-markdown-root] :is(table, th, td)","markdown-table-head":"[data-markdown-root] th","xs-13":'[class*="@container/titlebar"], [data-main-content-header]',"xxs-12":"[data-markdown-root] :is(.text-xs, small)"},TEXT_TOKEN_ROLES={primary:"--foreground",secondary:"--secondary-foreground",tertiary:"--muted-foreground",caption:"--placeholder",dimmed:"--muted-foreground"},safeFamily=value=>typeof value=="string"?value.replace(/[;{}<>"'\\\u0000-\u001f\u007f]/g,"").trim().slice(0,200):"";function fontFamilyStack(value){let family=safeFamily(value);return!family||family==="inherit"?"inherit":family.includes(",")?family:`"${family}", system-ui, sans-serif`}function roleCss(config){let blocks=[];for(let[role,selector]of Object.entries(ROLE_SELECTORS)){let size=Number(config.themeSize?.[role])||0,weight=Number(config.themeWeight?.[role])||0,family=safeFamily(config.themeFamily?.[role]),decl=[];size>=8&&size<=48&&decl.push(`font-size:${size}px !important`),weight>=100&&weight<=900&&decl.push(`font-weight:${weight} !important`),family&&decl.push(`font-family:${fontFamilyStack(family)} !important`),decl.length&&blocks.push(`body[data-agy-skins-font="true"] ${selector}{${decl.join(";")}}`)}return blocks.join(`
`)}function componentCss(config){let blocks=[];for(let[id,selector]of Object.entries(COMPONENT_SELECTORS)){let value=config.componentFonts?.[id];if(!value)continue;let decl=[];Number(value.size)>=8&&decl.push(`font-size:${Math.round(Number(value.size))}px !important`),Number(value.weight)>=100&&decl.push(`font-weight:${Math.round(Number(value.weight))}px !important`.replace("px",""));let family=safeFamily(value.family);family&&decl.push(`font-family:${fontFamilyStack(family)} !important`),decl.length&&blocks.push(`body[data-agy-skins-font="true"] ${selector}{${decl.join(";")}}`)}return blocks.join(`
`)}function colorCss(config){let blocks=[];for(let mode of["light","dark"]){let decl=[];for(let[role,token]of Object.entries(TEXT_TOKEN_ROLES)){let pair=config.themeColors?.[role],color=pair?.[config.themeDarkSeparate?mode:"light"]||pair?.dark||pair?.light;/^#[0-9a-f]{6}$/i.test(color||"")&&decl.push(`${token}:${color}`)}if(decl.length){let modeSel=mode==="light"?"body.theme-light":"body:not(.theme-light)";blocks.push(`${modeSel}[data-agy-skins-text-colors="true"]{${decl.join(";")}}`)}}return blocks.join(`
`)}function uiColorCss(config){if(!config.uiColorCustom)return"";let accent=/^#[0-9a-f]{6}$/i.test(config.accent||"")?config.accent:"#4f8cff",send=/^#[0-9a-f]{6}$/i.test(config.uiColorSend||"")?config.uiColorSend:accent,link=/^#[0-9a-f]{6}$/i.test(config.uiColorLink||"")?config.uiColorLink:accent,file=/^#[0-9a-f]{6}$/i.test(config.uiColorFileIcon||"")?config.uiColorFileIcon:link,tab=/^#[0-9a-f]{6}$/i.test(config.uiColorTab||"")?config.uiColorTab:accent,deep=/^#[0-9a-f]{6}$/i.test(config.uiColorDeepDiving||"")?config.uiColorDeepDiving:accent;return`
    body[data-agy-skins-ui-colors="true"] {
      --we-accent:${accent};
      --primary:${accent};
      --cta:${accent};
      --nux-focus-ring:color-mix(in srgb, ${accent} 55%, transparent);
    }
    body[data-agy-skins-ui-colors="true"] .surface-composer button[type="submit"],
    body[data-agy-skins-ui-colors="true"] .surface-composer [data-testid="input-send-button"] {
      background-color:${send} !important;
    }
    body[data-agy-skins-ui-colors="true"] [data-markdown-root] a,
    body[data-agy-skins-ui-colors="true"] [data-markdown-root] .text-primary {
      color:${link} !important;
    }
    body[data-agy-skins-ui-colors="true"] [data-testid="tool-group-collapsible"] svg {
      color:${file};
    }
    body[data-agy-skins-ui-colors="true"] [data-panel-header] [aria-selected="true"] {
      color:${tab} !important;
      border-color:${tab} !important;
    }
    body[data-agy-skins-ui-colors="true"] [data-testid="worked-for-collapsible"] {
      color:${deep};
    }
  `}var FontController=class{constructor(){this.styleEl=null,this.lastKey=null}update(config={}){if(typeof document>"u"||!document.body)return;let body=document.body,fontOn=config.fontCustom===!0,colorsOn=fontOn&&Object.keys(config.themeColors||{}).length>0,uiColorsOn=config.uiColorCustom===!0,caret=/^#[0-9a-f]{6}$/i.test(config.caretColor||"")?config.caretColor:"",globalFamily=safeFamily(config.globalFamily),key=JSON.stringify({fontOn,colorsOn,uiColorsOn,caret,globalFamily,themeSize:config.themeSize,themeWeight:config.themeWeight,themeFamily:config.themeFamily,componentFonts:config.componentFonts,themeColors:config.themeColors,themeDarkSeparate:config.themeDarkSeparate,accent:config.accent,send:config.uiColorSend,link:config.uiColorLink,file:config.uiColorFileIcon,tab:config.uiColorTab,deep:config.uiColorDeepDiving});if(key===this.lastKey&&(!this.styleEl||this.styleEl.isConnected))return;this.lastKey=key,fontOn?body.setAttribute("data-agy-skins-font","true"):body.removeAttribute("data-agy-skins-font"),colorsOn?body.setAttribute("data-agy-skins-text-colors","true"):body.removeAttribute("data-agy-skins-text-colors"),uiColorsOn?body.setAttribute("data-agy-skins-ui-colors","true"):body.removeAttribute("data-agy-skins-ui-colors"),fontOn&&globalFamily?body.style.setProperty("--agy-skins-font-family",fontFamilyStack(globalFamily)):body.style.removeProperty("--agy-skins-font-family");let css=[fontOn?`
        body[data-agy-skins-font="true"] ${SURFACES} {
          font-family:var(--agy-skins-font-family, inherit) !important;
        }
        ${roleCss(config)}
        ${componentCss(config)}
      `:"",caret?`
        body :is(input, textarea, [contenteditable="true"]) {
          caret-color:${caret} !important;
        }
      `:"",colorCss(config),uiColorCss(config)].filter(Boolean).join(`
`);if(!css.trim()){this.styleEl?.remove(),this.styleEl=null;return}(!this.styleEl||!this.styleEl.isConnected)&&(this.styleEl=document.getElementById(FONT_STYLE_ID)||document.createElement("style"),this.styleEl.id=FONT_STYLE_ID,this.styleEl.dataset.plugin="agy-skins",this.styleEl.isConnected||document.head.appendChild(this.styleEl)),this.styleEl.textContent=css}destroy(){this.update({fontCustom:!1,uiColorCustom:!1,caretColor:""})}};var CANVAS_ID="agy-skins-fx-canvas",TIER_PARAMS={full:{intervalMs:16,maxRipples:10,maxParticles:160,maxTrail:28,burstCount:14,shadowScale:1,dustMult:1},reduced:{intervalMs:22,maxRipples:6,maxParticles:96,maxTrail:18,burstCount:9,shadowScale:.7,dustMult:.65},minimal:{intervalMs:33,maxRipples:4,maxParticles:48,maxTrail:12,burstCount:5,shadowScale:.35,dustMult:.35}},VALID_BLEND=new Set(["screen","normal","overlay","multiply","lighten"]),clamp2=(value,min,max,fb)=>{let n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fb};function hexToRgb(hex){if(typeof hex!="string")return[79,140,255];let m=hex.trim().match(/^#?([0-9a-f]{6})$/i);if(!m)return[79,140,255];let n=parseInt(m[1],16);return[n>>16&255,n>>8&255,n&255]}function hslToRgb(h,s=.85,l=.62){let hue=(h%360+360)%360,c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs(hue/60%2-1)),m=l-c/2,r=0,g=0,b=0;return hue<60?[r,g,b]=[c,x,0]:hue<120?[r,g,b]=[x,c,0]:hue<180?[r,g,b]=[0,c,x]:hue<240?[r,g,b]=[0,x,c]:hue<300?[r,g,b]=[x,0,c]:[r,g,b]=[c,0,x],[Math.round((r+m)*255),Math.round((g+m)*255),Math.round((b+m)*255)]}var FxOverlay=class{constructor(){this.canvas=null,this.ctx=null,this.config=null,this.ripples=[],this.particles=[],this.trail=[],this.hue=210,this.raf=null,this.lastRender=0,this.lastMove=0,this.needsClear=!1,this.tier="full",this.slowFrames=0,this.fastFrames=0,this.lastStamp=0,this.listenersAttached=!1,this.onPointerDown=e=>this.handlePointerDown(e),this.onPointerMove=e=>this.handlePointerMove(e),this.onResize=()=>this.resize(),this.onVisibility=()=>{document.hidden?this.pauseLoop():(this.ripples.length||this.particles.length||this.trail.length)&&this.scheduleLoop()}}ensureCanvas(){if(typeof document>"u"||!document.body)return;(!this.canvas||!this.canvas.isConnected)&&(this.canvas=document.getElementById(CANVAS_ID)||document.createElement("canvas"),this.canvas.id=CANVAS_ID,this.canvas.setAttribute("aria-hidden","true"),this.canvas.inert=!0,this.canvas.setAttribute?.("inert",""),this.canvas.style.cssText="position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483000;pointer-events:none;",document.body.appendChild(this.canvas),this.ctx=this.canvas.getContext("2d"),this.resize());let blend=VALID_BLEND.has(this.config?.fxBlend)?this.config.fxBlend:"screen";this.canvas.style.mixBlendMode=blend,this.attachListeners()}attachListeners(){this.listenersAttached||typeof window>"u"||(this.listenersAttached=!0,window.addEventListener("pointerdown",this.onPointerDown,{passive:!0,capture:!0}),window.addEventListener("pointermove",this.onPointerMove,{passive:!0,capture:!0}),window.addEventListener("resize",this.onResize,{passive:!0}),document.addEventListener("visibilitychange",this.onVisibility))}detachListeners(){!this.listenersAttached||typeof window>"u"||(this.listenersAttached=!1,window.removeEventListener("pointerdown",this.onPointerDown,{capture:!0}),window.removeEventListener("pointermove",this.onPointerMove,{capture:!0}),window.removeEventListener("resize",this.onResize),document.removeEventListener("visibilitychange",this.onVisibility))}resize(){if(!this.canvas||typeof window>"u")return;let dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(window.innerWidth)),h=Math.max(1,Math.round(window.innerHeight));this.canvas.width=Math.round(w*dpr),this.canvas.height=Math.round(h*dpr),this.dpr=dpr}resolveRgb(shift=0){let mode=this.config?.fxColorMode||"accent";return mode==="rainbow"?hslToRgb(this.hue+shift):hexToRgb(mode==="custom"?this.config?.fxColor||"#4f8cff":this.config?.accent||"#4f8cff")}handlePointerDown(e){if(!this.config?.fxEnabled||this.config.fxClick===!1)return;let tier=TIER_PARAMS[this.tier],style=this.config.fxClickStyle||"both",size=clamp2(this.config.fxClickSize,40,400,140)/140,rgb=this.resolveRgb(18);if((style==="ripple"||style==="both")&&(this.ripples.length>=tier.maxRipples&&this.ripples.shift(),this.ripples.push({x:e.clientX,y:e.clientY,r:4*size,maxR:64*size,life:1,rgb})),style==="spark"||style==="both"){let count=tier.burstCount;for(let i=0;i<count;i++){this.particles.length>=tier.maxParticles&&this.particles.shift();let angle=Math.PI*2*i/count+(Math.random()-.5)*.4,speed=(1.6+Math.random()*2.8)*size;this.particles.push({x:e.clientX,y:e.clientY,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,radius:(1.5+Math.random()*2.2)*size,life:1,decay:.032+Math.random()*.025,rgb:this.config.fxColorMode==="rainbow"?hslToRgb(this.hue+i*16):rgb})}}this.scheduleLoop()}handlePointerMove(e){if(!this.config?.fxEnabled||this.config.fxTrail===!1)return;let now=performance.now();if(now-this.lastMove<10)return;this.lastMove=now,this.hue=(this.hue+4)%360;let tier=TIER_PARAMS[this.tier],style=this.config.fxTrailStyle||"comet",rgb=this.resolveRgb(),widthScale=Math.max(.4,clamp2(this.config.fxTrailWidth,1,12,3)/3),trailMs=clamp2(this.config.fxTrailLength,80,2e3,420),decayRate=Math.max(.015,Math.min(.22,16/trailMs));if(style==="dust"){let n=Math.max(1,Math.round(2*tier.dustMult));for(let i=0;i<n;i++)this.particles.length>=tier.maxParticles&&this.particles.shift(),this.particles.push({x:e.clientX+(Math.random()-.5)*8,y:e.clientY+(Math.random()-.5)*8,vx:(Math.random()-.5)*.9,vy:-.35-Math.random()*.7,radius:(1.4+Math.random()*1.8)*widthScale,life:1,decay:decayRate+Math.random()*.015,rgb})}else{let cap=Math.max(6,Math.min(tier.maxTrail,Math.round(trailMs/420*18)));for(;this.trail.length>=cap;)this.trail.shift();this.trail.push({x:e.clientX,y:e.clientY,life:1,decay:decayRate,rgb})}this.scheduleLoop()}adaptTier(dt){dt>24?(this.slowFrames+=1,this.fastFrames=0,this.slowFrames>=8&&(this.tier=this.tier==="full"?"reduced":"minimal",this.slowFrames=0)):dt<17&&(this.fastFrames+=1,this.slowFrames=0,this.fastFrames>=90&&this.tier!=="full"&&(this.tier=this.tier==="minimal"?"reduced":"full",this.fastFrames=0))}scheduleLoop(){if(this.raf!==null||typeof window>"u"||document.hidden)return;let step=ts=>{if(this.raf=null,!this.config?.fxEnabled)return;let tier=TIER_PARAMS[this.tier];this.lastStamp&&this.adaptTier(ts-this.lastStamp),this.lastStamp=ts,(this.ripples.length>0||this.particles.length>0||this.trail.length>0||this.needsClear)&&ts-this.lastRender>=tier.intervalMs&&(this.lastRender=ts,this.renderFrame(),this.needsClear=this.ripples.length>0||this.particles.length>0||this.trail.length>0),this.ripples.length||this.particles.length||this.trail.length||this.needsClear?this.raf=window.requestAnimationFrame(step):this.lastStamp=0};this.raf=window.requestAnimationFrame(step)}pauseLoop(){this.raf!==null&&typeof window<"u"&&window.cancelAnimationFrame(this.raf),this.raf=null,this.lastStamp=0}renderFrame(){if(!this.ctx||!this.canvas)return;let ctx=this.ctx,dpr=this.dpr||1;ctx.setTransform(dpr,0,0,dpr,0,0),ctx.clearRect(0,0,this.canvas.width/dpr,this.canvas.height/dpr);let tier=TIER_PARAMS[this.tier],opacity=clamp2(this.config.fxOpacity,10,100,85)/100,clickGlow=clamp2(this.config.fxClickGlow,0,100,60)/100*18*tier.shadowScale,trailGlow=clamp2(this.config.fxTrailGlow,0,100,60)/100*18*tier.shadowScale,widthBase=clamp2(this.config.fxTrailWidth,1,12,3),hasTrailGlow=trailGlow>.2,hasClickGlow=clickGlow>.2;if(this.trail.length>1){ctx.shadowBlur=hasTrailGlow?trailGlow:0;for(let i=1;i<this.trail.length;i++){let prev=this.trail[i-1],cur=this.trail[i],t=i/this.trail.length,alpha=cur.life*t*opacity*.78;alpha<=.01||(ctx.beginPath(),ctx.moveTo(prev.x,prev.y),ctx.lineTo(cur.x,cur.y),ctx.strokeStyle=`rgba(${cur.rgb[0]},${cur.rgb[1]},${cur.rgb[2]},${alpha.toFixed(3)})`,ctx.lineWidth=Math.max(.8,widthBase*t*1.8),ctx.lineCap="round",hasTrailGlow&&(ctx.shadowColor=`rgb(${cur.rgb[0]},${cur.rgb[1]},${cur.rgb[2]})`),ctx.stroke())}for(let i=this.trail.length-1;i>=0;i--)this.trail[i].life-=this.trail[i].decay||.045,this.trail[i].life<=0&&this.trail.splice(i,1)}else this.trail.length===1&&(this.trail[0].life-=.08,this.trail[0].life<=0&&(this.trail.length=0));this.ripples.length&&(ctx.shadowBlur=hasClickGlow?clickGlow:0);for(let i=this.ripples.length-1;i>=0;i--){let rp=this.ripples[i];if(rp.r+=(rp.maxR-rp.r)*.14,rp.life-=.04,rp.life<=0){this.ripples.splice(i,1);continue}ctx.beginPath(),ctx.arc(rp.x,rp.y,rp.r,0,Math.PI*2),ctx.strokeStyle=`rgba(${rp.rgb[0]},${rp.rgb[1]},${rp.rgb[2]},${(rp.life*opacity).toFixed(3)})`,ctx.lineWidth=2.2,hasClickGlow&&(ctx.shadowColor=`rgb(${rp.rgb[0]},${rp.rgb[1]},${rp.rgb[2]})`),ctx.stroke()}this.particles.length&&(ctx.shadowBlur=hasTrailGlow?trailGlow:0);for(let i=this.particles.length-1;i>=0;i--){let p=this.particles[i];if(p.x+=p.vx,p.y+=p.vy,p.vx*=.96,p.vy*=.96,p.life-=p.decay,p.life<=0){this.particles.splice(i,1);continue}ctx.beginPath(),ctx.arc(p.x,p.y,Math.max(.6,p.radius*p.life),0,Math.PI*2),ctx.fillStyle=`rgba(${p.rgb[0]},${p.rgb[1]},${p.rgb[2]},${(p.life*opacity).toFixed(3)})`,hasTrailGlow&&(ctx.shadowColor=`rgb(${p.rgb[0]},${p.rgb[1]},${p.rgb[2]})`),ctx.fill()}ctx.shadowBlur=0}update(config={}){if(this.config=config,!config.fxEnabled){this.pauseLoop(),this.detachListeners(),this.ripples=[],this.particles=[],this.trail=[],this.canvas?.remove(),this.canvas=null,this.ctx=null;return}this.ensureCanvas()}destroy(){this.update({fxEnabled:!1})}};var PARALLAX_STYLE_ID="agy-skins-parallax-css",UI_GROUPS=[{key:"parallaxUiChatDepth",selector:'[data-testid="conversation-view"]',defaultDepth:3},{key:"parallaxUiComposerDepth",selector:".surface-composer",defaultDepth:6},{key:"parallaxUiSidebarDepth",selector:'[data-testid="sidebar-split"] > :first-child',defaultDepth:2},{key:"parallaxUiBubbleDepth",selector:'[data-testid="user-message-bubble"], .agy-user-bubble',defaultDepth:8}],clamp3=(value,min,max,fb)=>{let n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fb};function discoverExtensionSlots(doc=typeof document<"u"?document:null){if(!doc)return[];let seen=new Set,out=[];for(let el2 of doc.querySelectorAll("[data-slot]")){let slot=el2.getAttribute("data-slot")?.trim();!slot||seen.has(slot)||(seen.add(slot),out.push(slot))}return out}var ParallaxController=class{constructor(){this.styleEl=null,this.config=null,this.lastStyleKey="",this.targetX=0,this.targetY=0,this.curX=0,this.curY=0,this.raf=null,this.active=!1,this.onPointerMove=e=>this.handleMove(e),this.onPointerLeave=()=>{this.targetX=0,this.targetY=0,this.scheduleTick()},this.onVisibility=()=>{typeof document<"u"&&document.hidden&&this.raf!==null&&typeof window<"u"&&(window.cancelAnimationFrame(this.raf),this.raf=null)}}ensureStyle(config){if(typeof document>"u"||!document.head)return;(!this.styleEl||!this.styleEl.isConnected)&&(this.styleEl=document.getElementById(PARALLAX_STYLE_ID)||document.createElement("style"),this.styleEl.id=PARALLAX_STYLE_ID,this.styleEl.dataset.plugin="agy-skins",this.lastStyleKey="",this.styleEl.isConnected||document.head.appendChild(this.styleEl));let bgPct=clamp3(config.parallaxBg,0,10,1),bgPx=bgPct*10,bgScale=(1+bgPct*.025).toFixed(4),uiDepths=config.parallaxUi?UI_GROUPS.map(grp=>clamp3(config[grp.key],0,20,grp.defaultDepth)):null,slots=config.parallaxPlugin?discoverExtensionSlots():[],pluginKey=config.parallaxPlugin?slots.map(s=>`${s}:${clamp3(config.parallaxPluginDepths?.[s],0,20,4)}`).join("|"):"",styleKey=`${bgPx}|${bgScale}|${uiDepths?uiDepths.join(","):"off"}|${pluginKey}`;if(styleKey===this.lastStyleKey)return;this.lastStyleKey=styleKey;let blocks=[`
        body[data-agy-skins-parallax="true"] .agy-skins-backdrop-layers {
          transform: translate3d(
            calc(var(--agy-px, 0) * ${bgPx.toFixed(2)}px),
            calc(var(--agy-py, 0) * ${bgPx.toFixed(2)}px),
            0
          ) scale(${bgScale});
          will-change: transform;
        }
      `];if(config.parallaxUi&&UI_GROUPS.forEach((grp,idx)=>{let depth=uiDepths[idx];depth<=0||blocks.push(`
          body[data-agy-skins-parallax="true"] ${grp.selector} {
            transform: translate3d(
              calc(var(--agy-px, 0) * ${(-depth).toFixed(2)}px),
              calc(var(--agy-py, 0) * ${(-depth).toFixed(2)}px),
              0
            );
            will-change: transform;
          }
        `)}),config.parallaxPlugin)for(let slot of slots){let rawDepth=config.parallaxPluginDepths?.[slot],depth=clamp3(rawDepth,0,20,4);if(depth<=0)continue;let safeSlot=slot.replace(/["\\]/g,"");blocks.push(`
          body[data-agy-skins-parallax="true"] [data-slot="${safeSlot}"] {
            transform: translate3d(
              calc(var(--agy-px, 0) * ${(-depth).toFixed(2)}px),
              calc(var(--agy-py, 0) * ${(-depth).toFixed(2)}px),
              0
            );
          }
        `)}this.styleEl.textContent=blocks.join(`
`)}handleMove(e){if(!this.active||typeof window>"u"||typeof document<"u"&&document.hidden)return;let w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight);this.targetX=(e.clientX/w-.5)*2,this.targetY=(e.clientY/h-.5)*2,this.scheduleTick()}scheduleTick(){if(this.raf!==null||!this.active||typeof window>"u"||typeof document<"u"&&document.hidden)return;let step=()=>{if(this.raf=null,!this.active||!document.body||document.hidden)return;let alpha=.04+(100-clamp3(this.config?.parallaxSmooth,1,100,35))*.0022;this.curX+=(this.targetX-this.curX)*alpha,this.curY+=(this.targetY-this.curY)*alpha,document.body.style.setProperty("--agy-px",this.curX.toFixed(4)),document.body.style.setProperty("--agy-py",this.curY.toFixed(4)),(Math.abs(this.targetX-this.curX)>.002||Math.abs(this.targetY-this.curY)>.002)&&(this.raf=window.requestAnimationFrame(step))};this.raf=window.requestAnimationFrame(step)}update(config={}){if(this.config=config,typeof document>"u"||!document.body)return;if(!(config.parallaxEnabled===!0&&config.wallpaperEnabled===!0)){this.active=!1,this.lastStyleKey="",this.raf!==null&&typeof window<"u"&&window.cancelAnimationFrame(this.raf),this.raf=null,document.body.removeAttribute("data-agy-skins-parallax"),document.body.style.removeProperty("--agy-px"),document.body.style.removeProperty("--agy-py"),this.styleEl?.remove(),this.styleEl=null,typeof window<"u"&&(window.removeEventListener("pointermove",this.onPointerMove,{capture:!0}),window.removeEventListener("pointerleave",this.onPointerLeave)),document.removeEventListener("visibilitychange",this.onVisibility);return}document.body.setAttribute("data-agy-skins-parallax","true"),this.ensureStyle(config),!this.active&&typeof window<"u"&&(this.active=!0,window.addEventListener("pointermove",this.onPointerMove,{passive:!0,capture:!0}),window.addEventListener("pointerleave",this.onPointerLeave),document.addEventListener("visibilitychange",this.onVisibility))}destroy(){this.update({parallaxEnabled:!1,wallpaperEnabled:!1})}};var FOLLOW_STYLE_ID="agy-skins-theme-follow-css";function rgbToHex2(r,g,b){return`#${[r,g,b].map(v=>Math.min(255,Math.max(0,Math.round(v))).toString(16).padStart(2,"0")).join("")}`}function relativeLuminance2(r,g,b){let linear=[r,g,b].map(v=>{let s=v/255;return s<=.03928?s/12.92:Math.pow((s+.055)/1.055,2.4)});return .2126*linear[0]+.7152*linear[1]+.0722*linear[2]}function ensureLegibleAccent([r,g,b],isDark){let cr=r,cg=g,cb=b;for(let i=0;i<8;i++){let lum=relativeLuminance2(cr,cg,cb);if(isDark&&lum>=.24||!isDark&&lum<=.34)break;isDark?(cr=cr+(255-cr)*.2,cg=cg+(255-cg)*.2,cb=cb+(255-cb)*.2):(cr*=.82,cg*=.82,cb*=.82)}return rgbToHex2(cr,cg,cb)}function extractDominantColorFromPixels(data,isDark=!0){let bestScore=-1,bestRgb=null;for(let i=0;i<data.length;i+=4){if(data[i+3]<180)continue;let r=data[i],g=data[i+1],b=data[i+2],max=Math.max(r,g,b),min=Math.min(r,g,b),sat=max===0?0:(max-min)/max,luma=(.299*r+.587*g+.114*b)/255;if(luma<.08||luma>.94)continue;let score=sat*1.8+(1-Math.abs(luma-.52))*.4;score>bestScore&&(bestScore=score,bestRgb=[r,g,b])}return bestRgb?ensureLegibleAccent(bestRgb,isDark):null}var ThemeFollowController=class{constructor(){this.styleEl=null,this.lastSrc=null,this.lastIsDark=null,this.requestId=0}applyAccentCss(accent){if(!(typeof document>"u"||!document.body)){if(!accent){document.body.removeAttribute("data-agy-skins-theme-follow"),this.styleEl?.remove(),this.styleEl=null;return}(!this.styleEl||!this.styleEl.isConnected)&&(this.styleEl=document.getElementById(FOLLOW_STYLE_ID)||document.createElement("style"),this.styleEl.id=FOLLOW_STYLE_ID,this.styleEl.dataset.plugin="agy-skins",this.styleEl.isConnected||document.head.appendChild(this.styleEl)),document.body.setAttribute("data-agy-skins-theme-follow","true"),this.styleEl.textContent=`
      body[data-agy-skins-theme-follow="true"] {
        --we-accent: ${accent};
        --primary: ${accent};
        --cta: ${accent};
        --nux-focus-ring: color-mix(in srgb, ${accent} 55%, transparent);
      }
    `}}async sampleUrl(url,isDark){let id=++this.requestId;if(!(typeof Image>"u"||typeof document>"u"))try{let img=new Image;if(img.crossOrigin="anonymous",await new Promise((resolve,reject)=>{img.onload=resolve,img.onerror=reject,img.src=url}),id!==this.requestId)return;let canvas=document.createElement("canvas");canvas.width=48,canvas.height=27;let ctx=canvas.getContext("2d",{willReadFrequently:!0});ctx.drawImage(img,0,0,48,27);let data=ctx.getImageData(0,0,48,27).data,hex=extractDominantColorFromPixels(data,isDark);id===this.requestId&&this.applyAccentCss(hex)}catch{id===this.requestId&&this.applyAccentCss(null)}}update({enabled,previewUrl,isDark=!0}={}){if(!enabled||!previewUrl){this.lastSrc=null,this.applyAccentCss(null);return}this.lastSrc===previewUrl&&this.lastIsDark===isDark&&this.styleEl?.isConnected||(this.lastSrc=previewUrl,this.lastIsDark=isDark,this.sampleUrl(previewUrl,isDark))}destroy(){this.requestId++,this.applyAccentCss(null)}};function detectIsDark(doc=typeof document<"u"?document:null){if(!doc||!doc.body||!doc.documentElement)return!0;if(doc.body.classList.contains("theme-light"))return!1;if(doc.body.classList.contains("dark"))return!0;try{let scheme=getComputedStyle(doc.documentElement).colorScheme;if(scheme==="light")return!1;if(scheme==="dark")return!0}catch{}return!0}var ThemeWatcher=class{constructor(onThemeChange){this.onThemeChange=onThemeChange,this.bodyObserver=null,this.rootObserver=null,this.timer=null,this.lastDark=null}start(){if(typeof document>"u"||typeof MutationObserver!="function"||this.bodyObserver)return;this.lastDark=detectIsDark(document);let notify=()=>{this.timer&&clearTimeout(this.timer),this.timer=setTimeout(()=>{this.timer=null;let nextDark=detectIsDark(document);nextDark!==this.lastDark&&(this.lastDark=nextDark,this.onThemeChange?.(nextDark))},40)};this.bodyObserver=new MutationObserver(notify),this.bodyObserver.observe(document.body,{attributes:!0,attributeFilter:["class","data-agy-theme"]}),this.rootObserver=new MutationObserver(notify),this.rootObserver.observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme","data-color-scheme"]})}destroy(){this.timer&&clearTimeout(this.timer),this.timer=null,this.bodyObserver?.disconnect(),this.rootObserver?.disconnect(),this.bodyObserver=null,this.rootObserver=null}};var TitlebarController=class{constructor(){this.lastKey=null}update({enabled,isDark=!0}={}){if(typeof window>"u"||!window.electronNative?.setTitleBarOverlay)return;let key=`${!!enabled}:${!!isDark}`;if(key!==this.lastKey){this.lastKey=key;try{let symbolColor=isDark?"#f1f5f9":"#0f172a",color=enabled?"#00000000":void 0;window.electronNative.setTitleBarOverlay(enabled?{color:"#00000000",symbolColor}:{symbolColor})}catch{}}}destroy(){this.update({enabled:!1,isDark:!0})}};var SETTINGS_SIDEBAR_LABELS={en:"Wallpaper",zh:"壁纸"},I18N_DICTIONARY={en:{pluginName:"Wallpaper Engine",pluginDesc:"Scene · Web · Video · Picture & Liquid Glass",navSettingsLabel:SETTINGS_SIDEBAR_LABELS.en,syncingStatus:"Syncing Wallpaper Engine…",resetModuleTitle:"Reset this section to defaults",customColorTitle:"Custom color",closeDialog:"Close",wallpaperEngineTitle:"Wallpaper Engine",wallpaperEngineDesc:"Scene, Web, Video and Picture wallpapers with unified iOS Liquid Glass.",playableBadge:count=>`${count} playable`,tabLibrary:"Library",tabAppearance:"Appearance",tabEffects:"Playback",tabAudio:"Audio",tabAdvanced:"System",tabExtensions:"Extensions",tabAbout:"About",currentWallpaper:"Current Wallpaper",noWallpaperSelected:"No wallpaper selected",selectWallpaperFirst:"Choose a wallpaper below to enable it.",chooseWallpaper:"Choose Wallpaper",back:"Back",wallpaperPropsBtn:"Properties",pause:"Pause",play:"Play",audioOnBtn:"🔊 Audio On",audioOffBtn:"🔇 Audio Off",clear:"Clear",refresh:"Rescan",refreshing:"Scanning…",statusPlaying:" · Playing",statusPaused:" · Paused",typeVideoLabel:"Video Wallpaper",typeWebLabel:"Web Wallpaper",typeImageLabel:"Picture Wallpaper",typeSceneLiveLabel:"Scene (Live Render)",typeSceneFrameLabel:"Scene (Static Frame)",normalListTab:count=>`Library (${count})`,hiddenListTab:count=>`Hidden (${count})`,batchMode:"Batch",exitBatch:"Done Batch",batchHide:"Hide Selected",batchSelectedCount:count=>`${count} selected`,confirmBtn:"Confirm",cancelBtn:"Cancel",restoreAll:"Restore All",closeCard:"✕ Close",sectionGlass:"Liquid Glass UI",sectionGlassDesc:"Unified two-stage readability glass across sidebar, composer, chat and Settings.",sectionPlayback:"Video & Real-time Render",sectionPlaybackDesc:"Scene quality, frame cap and power-saving pause rules.",sectionLibrary:"Wallpaper Library",sectionLibraryDesc:"Browse Steam Workshop projects, local media, URLs and Bing daily.",sectionSystem:"System",sectionSystemDesc:"Layout, native integrations, power policy, cache & diagnostics.",exportPreset:"Export…",importPreset:"Import…",savePresetBtn:"Save Current…",presetExported:"Preset exported.",presetImported:"Preset applied.",presetInvalid:"This file does not contain a valid agy-skins preset.",defaultValue:"Default",sectionTypography:"Global Typography",sectionTypographyDesc:"Font sets, system fonts, text roles and color tokens.",fontCustom:"Custom typography",fontFamily:"Default font",fontFamilyPlaceholder:"Follow Antigravity",scanFonts:"Rescan",fontScanning:"Scanning…",caretColor:"Caret color",sectionFx:"Click & Trail FX",sectionFxDesc:"Pointer ripple and cursor trail rendered cleanly behind the UI.",fxEnabled:"Enable pointer effects",fxClick:"Click effect",fxClickStyle:"Click style",fxStyleRipple:"Ripple",fxStyleSpark:"Spark",fxStyleBoth:"Both",fxClickSize:"Click radius",fxClickGlow:"Click glow",fxTrail:"Cursor trail",fxTrailStyle:"Trail style",fxTrailComet:"Comet",fxTrailSparkle:"Dust",fxTrailLength:"Trail duration",fxTrailWidth:"Trail width",fxTrailGlow:"Trail glow",fxOpacity:"Effect opacity",fxBlend:"Blend mode",fxBlendScreen:"Screen",fxBlendNormal:"Normal",fxBlendAdd:"Lighten",fxBlendOverlay:"Overlay",fxBlendMultiply:"Multiply",fxColorMode:"Color source",fxColorAccent:"Theme Accent",fxColorRainbow:"Rainbow",fxColorCustom:"Custom",fxColor:"Effect color",sectionParallax:"3D Parallax",sectionParallaxDesc:"Pointer-driven depth for wallpaper, UI layers and extension slots.",parallaxEnabled:"Enable 3D parallax",parallaxBgDepth:"Wallpaper depth",parallaxUi:"Follow UI elements",parallaxUiChat:"Conversation flow depth",parallaxUiComposer:"Composer card depth",parallaxUiSidebar:"Sidebar depth",parallaxUiBubble:"User bubble depth",parallaxSmooth:"Smoothing",rotationEnabled:"Auto rotation",rotationInterval:"Rotation interval",rotationHint:"Cycles through non-hidden wallpapers while Antigravity is running.",enableWallpaper:"Wallpaper Enabled",enableWallpaperDesc:"Render Scene, Web, Video or Picture backdrop behind Antigravity",wallpaperType:"Wallpaper Type",wallpaperSource:"Source URL or Local Path",wallpaperSourcePlaceholder:"https://... or C:/path/to/wallpaper.jpg",wallpaperBlur:"Wallpaper Blur",wallpaperBlurDesc:"Gaussian blur applied directly to the wallpaper layer (0 - 60px)",maskOcclusion:"Dimming Scrim",maskOcclusionDesc:"Theme-aware veil above wallpaper to balance contrast (0 - 90%)",panelGlass:"Glass Transparency",panelGlassDesc:"Higher percentage makes surfaces more translucent above readability floor",weTitle:"Wallpaper Library",weDescription:"Browse local Steam Workshop projects and uploads read-only via signed loopback origin.",weChooseFolder:"+ Add Folder",weRefresh:"Rescan",weScanning:"Scanning…",weFound:count=>`${count} playable wallpapers · click to apply`,weSearch:"Search wallpaper title…",weEmpty:"No playable wallpapers match current filters.",weUse:"Apply",weHide:"Hide",weRestore:"Restore",weShowHidden:count=>`Hidden (${count})`,weShowVisible:count=>`Library (${count})`,weSelected:"Active",weTypeVideo:"Video",weTypeScene:"Scene",weTypeImage:"Picture",weTypeWeb:"Web",weTypeOther:"Other",bubbleOpacity:"Message Bubble Opacity",composerFrost:"Composer Frost Blur",surfaceFrost:"Global Frost Blur",wallpaperMode:"Playback mode",wallpaperModeLive:"Live Render",wallpaperModeFrame:"Static Frame",wallpaperFit:"Fit",wallpaperFitCover:"Cover",wallpaperFitContain:"Contain",wallpaperFitFill:"Fill",wallpaperFitCenter:"Center",wallpaperTransition:"Switch Transition",transitionCut:"Cut",transitionFade:"Fade",transitionPush:"Push",transitionSlide:"Push",transitionWipe:"Wipe",transitionZoom:"Zoom",transitionIris:"Iris",transitionBars:"Bars",dirLeft:"Left",dirRight:"Right",dirUp:"Up",dirDown:"Down",speedFast:"Fast",speedNormal:"Normal",speedSlow:"Slow",wallpaperOpacity:"Wallpaper Opacity",wallpaperOpacityDesc:"Lower values make the wallpaper subtler so text stays crisp (default 38%)",pauseOnHidden:"Pause when minimized/hidden",pauseOnBlur:"Pause when unfocused",pauseOnBattery:"Pause on battery power",startPaused:"Start paused on launch",sceneLive:"Real-time scene/web rendering",sceneLiveDesc:"Render Scene & Web projects live via WebWallGL",sceneLiveFps:"Render FPS cap",sceneAutoQuality:"Automatic quality",sceneAutoQualityDesc:"Scale post-processing & AA when GPU falls behind frame target",sceneRenderDpr:"Render DPR",sceneRenderDprAuto:"Auto",sceneVideoTexScale:"Video texture scale",sceneVideoTexScaleAuto:"Auto",sceneVideoTexScaleHalf:"Half",sceneVideoTexScaleFull:"Full",glassSaturation:"Glass saturation",glassBorder:"Border emphasis",glassHighlight:"Top specular highlight",wallpaperSound:"Wallpaper audio track",wallpaperVolume:"Audio volume",wallpaperVolumeDesc:"Master volume for video & scene wallpapers",videoPlaybackRate:"Playback speed",tagsAll:"All",browserHoleCutout:"Split-browser hole cutout",browserHoleCutoutDesc:"Even-odd cutout keeps embedded browser panes crisp over wallpaper",studioShortcut:"Global studio shortcut (Alt+Shift+W)",studioShortcutDesc:"Open Wallpaper Engine floating dialog anywhere in Antigravity",cdpHealthTitle:"Antigravity CDP Injection Health",cdpStatusOk:"Connected to Antigravity workbench",cdpStatusMissing:"DevToolsActivePort missing",cdpFixShortcuts:"Add --remote-debugging-port=0 to Windows shortcuts",weNoPreview:"No preview",weSceneProperties:"Wallpaper Properties",propSchemeColor:"Scheme color",ratingEveryone:"Everyone",ratingPg13:"PG-13",ratingMature:"Mature",ratingUnrated:"Unrated",orientAll:"All",orientLandscape:"Landscape",orientPortrait:"Portrait",resetTab:"Reset Current Tab",resetTabConfirm:"Reset all settings in this tab to factory defaults?",resetAll:"Reset All Settings",resetAllConfirm:"Reset all Wallpaper Engine & Liquid Glass settings? Library folders & custom uploads stay intact.",updateBadgeShort:"New",updateAvailableTitle:ver=>`Wallpaper Engine v${ver} available`,updateCardTitle:"Version & Updates",updateCheckBtn:"Check for Updates",updateRecheckBtn:"Check Again",updateChecking:"Checking…",updateUpToDate:"Up to date",updateNowBtn:"Update Now",updateToVersion:ver=>`Update to v${ver}`,updateRetryBtn:"Retry Update",updateDetailsBtn:"Details",updateDismissBtn:"Dismiss",updateReleasePage:"Release Page",updateReleaseNotes:"Release Notes",updateAutoCheck:"Automatically check for updates",updateAutoCheckDesc:"Checks GitHub Releases & main branch every 12 hours on startup.",updateNotifyBanner:"Show update notification popup",updateNotifyBannerDesc:"Show a floating Liquid Glass reminder and sidebar badge when a new version arrives.",updateLastChecked:time=>`Last checked: ${time}`,updateRateLimited:"GitHub rate limit reached; try again later.",updateCheckFailed:"Update check failed; please try again later.",updateStatusPreparing:"Preparing update…",updateStatusDownloading:"Downloading update…",updateStatusVerifying:"Verifying package…",updateStatusInstalling:"Installing update & reloading…",updateStatusCompleted:"Update installed! Reloading sidecar…",updateStatusFailed:"Update failed",updateDevCheckoutHint:"Running from a .git development checkout; update with git pull / update.bat."},zh:{pluginName:"壁纸引擎",pluginDesc:"Scene · Web · 视频 · 图片与液态玻璃",navSettingsLabel:SETTINGS_SIDEBAR_LABELS.zh,syncingStatus:"正在同步 Wallpaper Engine 状态…",resetModuleTitle:"恢复该模块默认参数",customColorTitle:"自定义颜色",closeDialog:"关闭",wallpaperEngineTitle:"壁纸引擎",wallpaperEngineDesc:"Scene、Web、视频与图片壁纸，以及统一的两段可读性 iOS 液态玻璃。",playableBadge:count=>`${count} 个可播放`,tabLibrary:"壁纸库",tabAppearance:"外观",tabEffects:"播放",tabAudio:"声音",tabAdvanced:"系统",tabExtensions:"扩展",tabAbout:"关于",currentWallpaper:"当前壁纸",noWallpaperSelected:"未选择壁纸",selectWallpaperFirst:"当前还没有启用壁纸",chooseWallpaper:"选择壁纸",back:"返回",wallpaperPropsBtn:"壁纸属性",pause:"暂停",play:"播放",audioOnBtn:"🔊 音乐开",audioOffBtn:"🔇 音乐关",clear:"清除",refresh:"刷新",refreshing:"扫描中…",statusPlaying:" · 播放中",statusPaused:" · 已暂停",typeVideoLabel:"视频壁纸",typeWebLabel:"网页壁纸",typeImageLabel:"图片壁纸",typeSceneLiveLabel:"场景壁纸（实时渲染）",typeSceneFrameLabel:"场景壁纸（静态帧）",normalListTab:count=>`正常列表（${count}）`,hiddenListTab:count=>`已隐藏（${count}）`,batchMode:"批量",exitBatch:"退出批量",batchHide:"批量隐藏",batchSelectedCount:count=>`已选 ${count} 张`,confirmBtn:"确认",cancelBtn:"取消",restoreAll:"全部恢复",closeCard:"✕ 关闭",sectionGlass:"玻璃 UI",sectionGlassDesc:"整窗两段式可读性玻璃配方，统一侧栏、对话与设置窗材质。",sectionPlayback:"视频与实时渲染",sectionPlaybackDesc:"场景实时渲染帧率、自动画质与启停策略。",sectionLibrary:"壁纸库",sectionLibraryDesc:"浏览 Steam 创意工坊工程、自定义导入、网址与 Bing 每日一图。",sectionSystem:"系统",sectionSystemDesc:"布局密度、Antigravity 原生融合、省电策略、缓存与诊断。",exportPreset:"导出预设…",importPreset:"导入预设…",savePresetBtn:"保存当前为预设…",presetExported:"预设已导出。",presetImported:"已导入预设。",presetInvalid:"该文件不是有效的壁纸玻璃预设 JSON。",defaultValue:"默认",sectionTypography:"全局字体",sectionTypographyDesc:"字体集方案、本机字体、文字颜色角色与排版矩阵。",fontCustom:"字体自定义",fontFamily:"默认字体",fontFamilyPlaceholder:"跟随 Antigravity",scanFonts:"重新扫描",fontScanning:"扫描中…",caretColor:"光标颜色",sectionFx:"点击效果与拖尾效果",sectionFxDesc:"在壁纸之上叠加随光标响应的点击与拖尾效果，不会挡住界面控件。",fxEnabled:"启用点击与拖尾效果",fxClick:"点击效果",fxClickStyle:"点击样式",fxStyleRipple:"涟漪",fxStyleSpark:"星火",fxStyleBoth:"两者",fxClickSize:"半径",fxClickGlow:"点击光晕",fxTrail:"拖尾效果",fxTrailStyle:"拖尾样式",fxTrailComet:"彗尾",fxTrailSparkle:"星尘",fxTrailLength:"拖尾时长",fxTrailWidth:"拖尾粗细",fxTrailGlow:"拖尾光晕",fxOpacity:"不透明度",fxBlend:"混合模式",fxBlendScreen:"滤色",fxBlendNormal:"正常",fxBlendAdd:"变亮",fxBlendOverlay:"叠加",fxBlendMultiply:"正片叠底",fxColorMode:"效果配色",fxColorAccent:"跟随主题色",fxColorRainbow:"彩虹",fxColorCustom:"自定义",fxColor:"自定义颜色",sectionParallax:"3D 视差效果",sectionParallaxDesc:"光标移动时壁纸向对称方向、界面层与扩展槽位向同向轻挪。",parallaxEnabled:"启用 3D 效果",parallaxBgDepth:"背景缓动距离",parallaxUi:"界面元素跟随",parallaxUiChat:"会话文本区距离",parallaxUiComposer:"输入卡片距离",parallaxUiSidebar:"侧栏距离",parallaxUiBubble:"用户气泡距离",parallaxSmooth:"缓动平滑",rotationEnabled:"自动轮转",rotationInterval:"轮转间隔",rotationHint:"按列表顺序/随机自动切换壁纸。",enableWallpaper:"启用壁纸",enableWallpaperDesc:"在界面背后渲染 Scene / Web / 视频 / 图片壁纸",wallpaperType:"壁纸类型",wallpaperSource:"壁纸路径或 URL",wallpaperSourcePlaceholder:"https://... 或 D:/Wallpapers/...",wallpaperBlur:"壁纸模糊",wallpaperBlurDesc:"直接作用于壁纸层的平滑模糊 (0 - 60px)",maskOcclusion:"暗化",maskOcclusionDesc:"壁纸之上的明暗对比遮罩 (0 - 90%)",panelGlass:"玻璃透明度",panelGlassDesc:"数值越大越透，同时受可读性下限保护",weTitle:"Wallpaper Engine 壁纸库",weDescription:"通过签名本地回环源只读浏览本机 Steam 创意工坊，绝不改动原文件。",weChooseFolder:"+ 添加目录",weRefresh:"重新扫描",weScanning:"正在扫描…",weFound:count=>`${count} 个可播放壁纸 · 点击卡片即应用`,weSearch:"搜索壁纸标题…",weEmpty:"当前过滤条件下没有可播放的壁纸。",weUse:"设为壁纸",weHide:"隐藏",weRestore:"恢复",weShowHidden:count=>`已隐藏（${count}）`,weShowVisible:count=>`正常列表（${count}）`,weSelected:"当前",weTypeVideo:"视频",weTypeScene:"场景",weTypeImage:"图片",weTypeWeb:"网页",weTypeOther:"其他",bubbleOpacity:"气泡不透明度",composerFrost:"输入卡磨砂强度",surfaceFrost:"雾化",wallpaperMode:"渲染方式",wallpaperModeLive:"实时播放",wallpaperModeFrame:"静态帧",wallpaperFit:"画面适配",wallpaperFitCover:"铺满 (Cover)",wallpaperFitContain:"完整显示 (Contain)",wallpaperFitFill:"拉伸填满 (Fill)",wallpaperFitCenter:"居中原尺寸 (Center)",wallpaperTransition:"过场动画",transitionCut:"无（直接切换）",transitionFade:"淡入淡出",transitionPush:"推移",transitionSlide:"推移",transitionWipe:"擦除",transitionZoom:"缩放",transitionIris:"光圈",transitionBars:"百叶窗",dirLeft:"向左",dirRight:"向右",dirUp:"向上",dirDown:"向下",speedFast:"快",speedNormal:"标准",speedSlow:"慢",wallpaperOpacity:"壁纸不透明度（浓度）",wallpaperOpacityDesc:"数值越低壁纸越淡柔和、文字越清晰（默认 38%）",pauseOnHidden:"最小化/切页时暂停",pauseOnBlur:"窗口失焦时暂停",pauseOnBattery:"使用电池时暂停",startPaused:"启动时暂停",sceneLive:"场景/网页实时渲染",sceneLiveDesc:"通过 WebWallGL 实时渲染 .pkg 场景与网页壁纸",sceneLiveFps:"实时渲染帧率",sceneAutoQuality:"自动画质",sceneAutoQualityDesc:"帧率低于上限时自动降档后处理与抗锯齿",sceneRenderDpr:"渲染分辨率倍率",sceneRenderDprAuto:"自动",sceneVideoTexScale:"内嵌视频纹理缩放",sceneVideoTexScaleAuto:"自动",sceneVideoTexScaleHalf:"50%",sceneVideoTexScaleFull:"100%",glassSaturation:"玻璃色彩饱和度",glassBorder:"边框",glassHighlight:"顶部折射高光",wallpaperSound:"壁纸音轨",wallpaperVolume:"音量",wallpaperVolumeDesc:"视频与场景内置音轨音量",videoPlaybackRate:"视频播放倍速",tagsAll:"全部",browserHoleCutout:"分屏浏览器自动挖孔",browserHoleCutoutDesc:"自动为 Antigravity 内嵌分屏浏览器镂空，避免内容被着色或模糊",studioShortcut:"全局快捷键 (Alt+Shift+W)",studioShortcutDesc:"在主界面任意位置按 Alt+Shift+W 呼出独立液态玻璃工作台",cdpHealthTitle:"Antigravity CDP 注入状态",cdpStatusOk:"已连接 Antigravity 主界面",cdpStatusMissing:"未检测到 DevToolsActivePort（请带调试端口参数启动）",cdpFixShortcuts:"为 Windows 快捷方式一键添加调试参数",weNoPreview:"无预览",weSceneProperties:"壁纸属性",propSchemeColor:"主题色",ratingEveryone:"全年龄",ratingPg13:"13+",ratingMature:"成人向",ratingUnrated:"未分级",orientAll:"全部方向",orientLandscape:"横屏",orientPortrait:"竖屏",resetTab:"重置本页",resetTabConfirm:"将本页所有设置恢复为默认？",resetAll:"全部重置",resetAllConfirm:"将壁纸与液态玻璃的所有设置恢复出厂默认？（壁纸库目录与已导入文件保留）",updateBadgeShort:"新版",updateAvailableTitle:ver=>`壁纸引擎发现新版本 v${ver}`,updateCardTitle:"版本与更新",updateCheckBtn:"检查更新",updateRecheckBtn:"重新检查",updateChecking:"正在检查…",updateUpToDate:"已是最新版本",updateNowBtn:"立即更新",updateToVersion:ver=>`更新至 v${ver}`,updateRetryBtn:"重试更新",updateDetailsBtn:"查看详情",updateDismissBtn:"忽略此版本",updateReleasePage:"发布页",updateReleaseNotes:"更新说明",updateAutoCheck:"启动时自动检查更新",updateAutoCheckDesc:"每 12 小时自动检查 GitHub Releases 与主分支的新版本。",updateNotifyBanner:"显示新版本提醒弹窗",updateNotifyBannerDesc:"检测到新版本时在右下角显示液态玻璃提醒浮窗及设置侧栏“新版”徽章。",updateLastChecked:time=>`上次检查：${time}`,updateRateLimited:"GitHub 检查频率受限，请稍后重试。",updateCheckFailed:"检查更新失败，请稍后重试。",updateStatusPreparing:"正在准备更新…",updateStatusDownloading:"正在下载更新包…",updateStatusVerifying:"正在校验更新包…",updateStatusInstalling:"正在安装并重载插件…",updateStatusCompleted:"更新安装完成，正在热重载…",updateStatusFailed:"更新失败",updateDevCheckoutHint:"当前为 .git 开发仓库目录，请使用 git pull 或 update.bat 更新。"}};function detectHostUiLocale(){try{let chromeUiLang=globalThis.chrome?.i18n?.getUILanguage?.();if(typeof chromeUiLang=="string"&&chromeUiLang.trim())return chromeUiLang.trim()}catch{}try{let docLang=typeof document<"u"?document.documentElement?.lang:"";if(typeof docLang=="string"&&docLang.trim())return docLang.trim()}catch{}try{let injected=globalThis.__AGY_SKINS_HOST_LOCALE__;if(typeof injected=="string"&&injected.trim())return injected.trim()}catch{}return""}function resolveLanguage(lang="auto",systemLocale="",hostLocale=""){let explicit=String(lang||"").trim().toLowerCase();if(explicit==="zh"||explicit.startsWith("zh-"))return"zh";if(explicit==="en"||explicit.startsWith("en-"))return"en";let chromeUiLang="";try{chromeUiLang=globalThis.chrome?.i18n?.getUILanguage?.()||""}catch{}let docLang="";try{docLang=typeof document<"u"&&document.documentElement?.lang||""}catch{}let intlLocale="";try{intlLocale=typeof Intl<"u"&&Intl.DateTimeFormat().resolvedOptions()?.locale||""}catch{}let navLocale=typeof navigator<"u"&&(navigator.language||(Array.isArray(navigator.languages)?navigator.languages[0]:""))||"",detected=String(chromeUiLang||hostLocale||docLang||globalThis.__AGY_SKINS_HOST_LOCALE__||systemLocale||globalThis.__AGY_SKINS_SYSTEM_LOCALE__||navLocale||intlLocale||"").trim().toLowerCase();return detected&&detected.startsWith("zh")?"zh":"en"}function createTranslator(lang="auto",systemLocale="",hostLocale=""){let dict=resolveLanguage(lang,systemLocale,hostLocale)==="zh"?I18N_DICTIONARY.zh:I18N_DICTIONARY.en;return(key,...args)=>{let entry=dict[key]??I18N_DICTIONARY.en[key]??key;return typeof entry=="function"?entry(...args):entry}}var ROTATION_INTERVAL_MIN=1,ROTATION_INTERVAL_MAX=1440;var WALLPAPER_TYPES=["video","web","image","scene"],CONTENT_RATINGS=["everyone","pg13","mature","unrated"];function normalizeContentRating(raw,{isUpload=!1}={}){let s=typeof raw=="string"?raw.trim():"";return s?/^(everyone|general|g)$/i.test(s)?"everyone":/^(pg13|pg-13|pg ?13|questionable)$/i.test(s)?"pg13":/^(mature|adult|adultonly|18\+|r18)$/i.test(s)?"mature":"unrated":isUpload?"everyone":"unrated"}var ORIENTATION_FILTERS=["all","landscape","portrait"];var FX_CLICK_STYLES=["ripple","spark","both"],FX_TRAIL_STYLES=["comet","dust"],FX_BLEND_VALUES=["screen","normal","overlay","multiply","lighten"],FX_COLOR_MODES=["accent","rainbow","custom"];var FONT_SET_KEYS=["themeColors","themeDarkSeparate","themeSize","themeWeight","themeFamily","globalFamily","componentFonts"],THEME_COLOR_ROLE_IDS=["primary","secondary","tertiary","caption","dimmed"],TYPE_ROLE_IDS=["markdown-h1","markdown-h2","markdown-h3","markdown-h4","markdown-base","markdown-small","markdown-code","markdown-code-block","markdown-table","markdown-table-head","xs-13","xxs-12"],COMPONENT_FONT_TARGETS=[{id:"markdown",label:"对话正文",labelEn:"Chat body"},{id:"codeBlock",label:"代码块",labelEn:"Code blocks"},{id:"terminal",label:"终端块",labelEn:"Terminal"},{id:"table",label:"表格",labelEn:"Tables"}],DEFAULT_CONFIG={schemaVersion:11,wallpaperEnabled:!1,wallpaperPaused:!1,startPaused:!1,wallpaperType:"image",wallpaperMode:"live",wallpaperFit:"cover",wallpaperSource:"",wallpaperBlur:0,maskOcclusion:24,wallpaperOpacity:38,backgroundBrightness:100,backgroundContrast:100,backgroundSaturate:100,wallpaperFlip:!1,wallpaperTransition:"cut",wallpaperTransitionDir:"left",wallpaperTransitionSpeed:"normal",pauseOnHidden:!0,pauseOnBlur:!1,pauseOnBattery:!1,wallpaperSound:!1,wallpaperVolume:100,videoPlaybackRate:1,sceneLive:!0,sceneLiveFps:30,sceneAutoQuality:!0,sceneRenderDpr:0,sceneVideoTexScale:0,liveBootDelay:0,pictureSlideSeconds:0,hiddenWallpaperIds:[],userProps:{},contentRatingFilter:[...CONTENT_RATINGS],typeFilter:[...WALLPAPER_TYPES],folderFilter:"all",orientationFilter:"all",pickerLayout:"fixed",sortOrder:"newest",rotationEnabled:!1,rotationGroupId:"",rotationGroups:[],rotationSeeded:!1,rotationMinutes:30,fontCustom:!1,fontSets:[],fontSetId:"",themeColors:{},themeDarkSeparate:!1,themeSize:{},themeWeight:{},themeFamily:{},globalFamily:"",componentFonts:{},caretColor:"",accent:"#4f8cff",uiColorCustom:!1,uiColorSend:"",uiColorLink:"",uiColorFileIcon:"",uiColorTab:"",uiColorDeepDiving:"",themeFollow:!1,fxEnabled:!1,fxClick:!0,fxClickStyle:"ripple",fxClickSize:140,fxClickGlow:60,fxTrail:!0,fxTrailStyle:"comet",fxTrailLength:420,fxTrailWidth:3,fxTrailGlow:60,fxOpacity:85,fxBlend:"screen",fxColorMode:"accent",fxColor:"#4f8cff",parallaxEnabled:!1,parallaxBg:1,parallaxUi:!1,parallaxPlugin:!1,parallaxUiChatDepth:1.2,parallaxUiComposerDepth:1.8,parallaxUiSidebarDepth:1.6,parallaxUiBubbleDepth:1.4,parallaxPluginDepths:{},parallaxSmooth:85,layerPositionX:50,layerPositionY:50,layerScale:100,glassEnabled:!0,panelGlass:68,bubbleOpacity:65,composerFrost:22,surfaceFrost:20,glassSaturation:175,glassBorder:32,glassHighlight:!0,glassColor:{light:"#ffffff",dark:"#0d1524"},glassDarkSeparate:!0,glassFidelity:100,chatGlassFidelity:100,settingsWindowTransparency:18,settingsWindowBlur:24,settingsMaskStrength:55,sidebarGlass:!0,sidebarFollowGlobal:!0,sidebarBlur:18,sidebarAlpha:72,sidebarColor:"#ffffff",sidebarFullClear:!1,leftSidebarGlass:!0,leftSidebarCornerRadius:"native",leftSidebarSquareTL:!1,leftSidebarSquareTR:!1,leftSidebarSquareBR:!1,leftSidebarSquareBL:!1,rightSidebarCornerRadius:"native",rightSidebarSquareTL:!1,rightSidebarSquareTR:!1,rightSidebarSquareBR:!1,rightSidebarSquareBL:!1,titlebarGlass:!0,thinkingMode:"glass",floaterSolidBase:!0,glassMode:{leftSidebar:"inherit",titlebar:"inherit",sidebar:"inherit",sidebarContent:"inherit",settingsWindow:"inherit",conversation:"inherit",floaters:"inherit"},leftSidebarTransparency:72,leftSidebarBlur:18,titlebarTransparency:72,titlebarBlur:18,sidebarContentAlpha:20,sidebarContentColor:"",conversationColor:"",settingsWindowColor:"",activePresetId:"factory-default",userPresets:[],browserHoleCutout:!0,studioShortcut:!0,uiLanguage:"auto",autoCheckUpdates:!0,updateNotifyBanner:!0,weRoots:[],weSelection:null},PARAM_RANGES={wallpaperBlur:{min:0,max:60,unit:"px"},maskOcclusion:{min:0,max:100,unit:"%"},wallpaperOpacity:{min:0,max:100,unit:"%"},backgroundBrightness:{min:40,max:160,unit:"%"},backgroundContrast:{min:40,max:200,unit:"%"},backgroundSaturate:{min:0,max:200,unit:"%"},layerPositionX:{min:0,max:100,unit:"%"},layerPositionY:{min:0,max:100,unit:"%"},layerScale:{min:50,max:150,unit:"%"},panelGlass:{min:0,max:100,unit:"%"},bubbleOpacity:{min:0,max:100,unit:"%"},composerFrost:{min:0,max:60,unit:"px"},surfaceFrost:{min:0,max:60,unit:"px"},wallpaperVolume:{min:0,max:100,unit:"%"},glassSaturation:{min:100,max:220,unit:"%"},glassBorder:{min:0,max:90,unit:"%"},glassFidelity:{min:0,max:100,unit:"%"},chatGlassFidelity:{min:0,max:100,unit:"%"},settingsWindowTransparency:{min:0,max:100,unit:"%"},settingsWindowBlur:{min:0,max:60,unit:"px"},settingsMaskStrength:{min:0,max:100,unit:"%"},sidebarBlur:{min:0,max:60,unit:"px"},sidebarAlpha:{min:0,max:100,unit:"%"},leftSidebarTransparency:{min:0,max:100,unit:"%"},leftSidebarBlur:{min:0,max:60,unit:"px"},titlebarTransparency:{min:0,max:100,unit:"%"},titlebarBlur:{min:0,max:60,unit:"px"},sidebarContentAlpha:{min:0,max:100,unit:"%"},fxClickSize:{min:40,max:400,unit:"px"},fxClickGlow:{min:0,max:100,unit:"%"},fxTrailLength:{min:80,max:2e3,unit:"ms"},fxTrailWidth:{min:1,max:12,unit:"px"},fxTrailGlow:{min:0,max:100,unit:"%"},fxOpacity:{min:10,max:100,unit:"%"},parallaxBg:{min:0,max:10,unit:"%"},parallaxUiChatDepth:{min:0,max:10,unit:"%"},parallaxUiComposerDepth:{min:0,max:10,unit:"%"},parallaxUiSidebarDepth:{min:0,max:10,unit:"%"},parallaxUiBubbleDepth:{min:0,max:10,unit:"%"},parallaxSmooth:{min:0,max:98,unit:"%"}},RESET_MODULES={transition:["wallpaperTransition","wallpaperTransitionDir","wallpaperTransitionSpeed"],rotation:["rotationEnabled","rotationMinutes","pictureSlideSeconds"],theme:["themeFollow"],detail:["glassBorder","glassHighlight"],glass:["glassEnabled","panelGlass","bubbleOpacity","composerFrost","surfaceFrost","glassSaturation","glassColor","glassDarkSeparate","glassFidelity","chatGlassFidelity","settingsWindowTransparency","settingsWindowBlur","settingsMaskStrength","sidebarGlass","sidebarFollowGlobal","sidebarBlur","sidebarAlpha","sidebarColor","sidebarFullClear","leftSidebarGlass","titlebarGlass","thinkingMode","floaterSolidBase","glassMode","leftSidebarTransparency","leftSidebarBlur","titlebarTransparency","titlebarBlur","sidebarContentAlpha","sidebarContentColor","conversationColor","settingsWindowColor","activePresetId"],corners:["leftSidebarCornerRadius","leftSidebarSquareTL","leftSidebarSquareTR","leftSidebarSquareBR","leftSidebarSquareBL","rightSidebarCornerRadius","rightSidebarSquareTL","rightSidebarSquareTR","rightSidebarSquareBR","rightSidebarSquareBL"],uiColor:["accent","uiColorCustom","uiColorSend","uiColorLink","uiColorFileIcon","uiColorTab","uiColorDeepDiving","caretColor"],font:["fontCustom","fontSets","fontSetId","themeColors","themeDarkSeparate","themeSize","themeWeight","themeFamily","globalFamily","componentFonts"],effectsPicture:["wallpaperBlur","maskOcclusion","wallpaperOpacity","backgroundBrightness","backgroundContrast","backgroundSaturate","wallpaperFlip","layerPositionX","layerPositionY","layerScale","wallpaperFit"],effectsLive:["wallpaperMode","videoPlaybackRate","sceneLive","sceneLiveFps","sceneAutoQuality","sceneRenderDpr","sceneVideoTexScale","liveBootDelay"],audio:["wallpaperSound","wallpaperVolume"],fx:["fxEnabled","fxClick","fxClickStyle","fxClickSize","fxClickGlow","fxTrail","fxTrailStyle","fxTrailLength","fxTrailWidth","fxTrailGlow","fxOpacity","fxBlend","fxColorMode","fxColor"],parallax:["parallaxEnabled","parallaxBg","parallaxUi","parallaxPlugin","parallaxUiChatDepth","parallaxUiComposerDepth","parallaxUiSidebarDepth","parallaxUiBubbleDepth","parallaxPluginDepths","parallaxSmooth"],system:["pickerLayout","browserHoleCutout","studioShortcut","uiLanguage","autoCheckUpdates","updateNotifyBanner","pauseOnHidden","pauseOnBlur","pauseOnBattery","startPaused"]},TAB_RESET_KEYS={library:["wallpaperFit","sortOrder","orientationFilter","typeFilter","contentRatingFilter","folderFilter",...RESET_MODULES.transition,...RESET_MODULES.rotation],appearance:[...RESET_MODULES.theme,...RESET_MODULES.detail,...RESET_MODULES.glass,...RESET_MODULES.corners,...RESET_MODULES.uiColor,...RESET_MODULES.font],effects:[...RESET_MODULES.effectsPicture,...RESET_MODULES.effectsLive],audio:[...RESET_MODULES.audio],advanced:[...RESET_MODULES.system],extensions:[...RESET_MODULES.fx,...RESET_MODULES.parallax]};var WE_PICKER_CSS=`
.we-picker {
  --we-accent: var(--we-accent-src, #4f8cff);
  --we-accent-ink: var(--we-accent-ink, #ffffff);
  --we-ui-h: 34px;
  --we-ui-radius: 8px;
  --we-ink: var(--foreground, #0f172a);
  --we-ink-2: var(--secondary-foreground, rgba(100, 110, 125, 0.92));
  --we-ink-3: var(--muted-foreground, rgba(120, 128, 140, 0.72));
  --we-border-line: rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  --we-hover-bg: var(--we-inner-2, rgba(128, 128, 128, 0.10));
  --we-ease: cubic-bezier(0.16, 1, 0.3, 1);
  --we-dur-fast: 120ms;
  --we-dur: 200ms;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  contain: layout style;
  color: var(--we-ink);
  font-size: 15.5px;
  line-height: 1.5;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
}
.we-picker__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.we-picker[data-we-embed="aux"] {
  font-size: 14px;
  line-height: 1.45;
  gap: 12px;
  --we-ui-h: 32px;
}
@scope (.we-picker) {
  *, *::before, *::after {
    box-sizing: border-box;
  }
}

/* Header Card */
.we-picker__card-shell { display: block; }
.we-picker__card-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--we-border-line);
}
.we-picker__card-name {
  font-size: 22px;
  font-weight: 500;
  line-height: 30px;
  color: var(--we-ink);
  white-space: nowrap;
}
.we-picker__head-badge {
  position: static;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--we-ink-2);
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--we-inner-2, rgba(128, 128, 128, 0.10));
  border: 1px solid var(--we-border-line);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.we-picker__card-desc {
  margin-left: auto;
  font-size: 14px;
  color: var(--we-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Sliding Segmented Tabs (.we-tabs + .we-tabs__pill) */
.we-tabs {
  position: relative;
  display: flex;
  flex: 0 0 auto;
  padding: 3px;
  border-radius: 10px;
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
  border: 1px solid var(--we-border-line);
  overflow: hidden;
}
.we-tabs__pill {
  position: absolute;
  top: 3px;
  left: 3px;
  bottom: 3px;
  border-radius: 8px;
  background: var(--we-inner-3, rgba(255, 255, 255, 0.24));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.22);
  transition: transform 220ms var(--we-ease), width 220ms var(--we-ease);
  will-change: transform, width;
  pointer-events: none;
}
.we-tabs__tab {
  position: relative;
  z-index: 1;
  flex: 1 1 0;
  min-width: 0;
  height: 34px;
  padding: 0 6px;
  border: 0;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
  font: inherit;
  font-size: 14px;
  line-height: 1;
  color: var(--we-ink-2);
  transition: color var(--we-dur-fast) var(--we-ease), transform var(--we-dur-fast) var(--we-ease);
}
.we-tabs__tab:hover { color: var(--we-ink); }
.we-tabs__tab--active { color: var(--we-ink); font-weight: 600; }
.we-tabs__tab:active, .we-picker__btn:active, .we-picker__rate:active { transform: scale(0.96); }

.we-tabpanel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  animation: we-tab-in 180ms var(--we-ease);
}
@keyframes we-tab-in {
  from { opacity: 0; transform: translateY(4px); }
}

/* Sections & Collapsible Headers */
.we-picker__section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.we-picker__section + .we-picker__section {
  border-top: 1px solid var(--we-border-line);
  padding-top: 12px;
}
.we-picker__section-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.we-picker__section-head--toggle {
  cursor: pointer;
  user-select: none;
  border-radius: 6px;
  padding: 2px 4px;
  transition: background-color 0.15s ease;
}
.we-picker__section-head--toggle:hover {
  background: var(--we-hover-bg);
}
.we-picker__section-label {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--we-ink);
}
.we-picker__section-caret {
  margin-left: auto;
  font-size: 0.78em;
  color: var(--we-ink-2);
  transition: transform 0.15s ease;
}
.we-picker__section-caret.is-open {
  transform: rotate(180deg);
}

/* Module-level Reset Button (↺) */
.we-mod-reset {
  margin-left: auto;
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  padding: 0;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 1em;
  cursor: pointer;
  border-radius: 999px;
  border: 1px solid var(--we-border-line);
  background: transparent;
  color: var(--we-ink-2);
  transition: color var(--we-dur-fast) ease, border-color var(--we-dur-fast) ease, background-color var(--we-dur-fast) ease;
}
.we-picker__section-caret + .we-mod-reset {
  margin-left: 8px;
}
.we-mod-reset:hover {
  color: var(--we-ink);
  background: var(--we-hover-bg);
}

/* Current Wallpaper Card & Spinning Vinyl Record */
.we-picker__current {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--we-border-line);
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
}
.we-vinyl {
  position: relative;
  width: 82px;
  height: 82px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: repeating-radial-gradient(circle at center, #191920 0 2px, #242530 2px 4px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42), inset 0 0 0 1px rgba(255, 255, 255, 0.08);
  will-change: transform;
  transform: translateZ(0);
  contain: layout paint;
  animation: we-vinyl-spin 8s linear infinite;
  animation-play-state: paused;
}
.we-vinyl--playing { animation-play-state: running; }
.we-vinyl--sm { width: 44px; height: 44px; }
.we-vinyl__cover {
  position: absolute;
  inset: 22%;
  border-radius: 50%;
  overflow: hidden;
  background: rgba(128, 128, 128, 0.25);
  border: 2px solid rgba(0, 0, 0, 0.85);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.1), inset 0 0 8px rgba(0, 0, 0, 0.6);
}
.we-vinyl__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.we-vinyl__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.55);
  font-size: 1.15em;
}
.we-vinyl__hole {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 10px;
  height: 10px;
  margin: -5px 0 0 -5px;
  border-radius: 50%;
  background: #0b0b0e;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.9);
}
.we-vinyl--sm .we-vinyl__hole {
  width: 6px;
  height: 6px;
  margin: -3px 0 0 -3px;
}
@keyframes we-vinyl-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.we-picker__current-info {
  flex: 1;
  min-width: 0;
}
.we-picker__current-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--we-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.we-picker__current-meta {
  display: block;
  font-size: 13.5px;
  color: var(--we-ink-2);
  margin-top: 2px;
}
.we-picker__current-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}
.we-picker__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* Uniform Setting Row (40px spacious touch height) */
.we-picker__ctl {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 40px;
}
.we-picker__ctl--wrap { flex-wrap: wrap; row-gap: 8px; }
.we-picker__ctl--disabled { opacity: 0.45; pointer-events: none; }
.we-picker__ctl-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}
.we-picker__ctl-label {
  font-size: 15.5px;
  font-weight: 400;
  color: var(--we-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.we-picker__ctl-hint {
  font-size: 13.5px;
  line-height: 1.45;
  color: var(--we-ink-3);
  overflow-wrap: anywhere;
  max-width: 100%;
}
.we-picker__ctl-side {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

/* Buttons & Selects */
.we-picker__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
  height: var(--we-ui-h);
  padding: 0 14px;
  border: 1px solid var(--we-border-line);
  border-radius: var(--we-ui-radius);
  background: transparent;
  color: var(--we-ink);
  font: inherit;
  font-size: 14px;
  line-height: 1;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--we-dur-fast) var(--we-ease), border-color var(--we-dur-fast) var(--we-ease), color var(--we-dur-fast) var(--we-ease), transform var(--we-dur-fast) var(--we-ease);
}
.we-picker__btn:hover:not(:disabled) {
  background: var(--we-inner-2, rgba(128, 128, 128, 0.10));
}
.we-picker__btn:disabled { opacity: 0.45; cursor: default; }
.we-picker__btn.is-on {
  border-color: var(--we-accent);
  color: var(--we-accent);
}
.we-picker__btn--primary {
  color: var(--we-accent-ink, #ffffff);
  background: var(--we-accent, #4f8cff);
  border-color: transparent;
  font-weight: 600;
}
.we-picker__btn--primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--we-accent, #4f8cff) 86%, var(--we-accent-ink, #000000));
  color: var(--we-accent-ink, #ffffff);
}
.we-picker__btn--danger {
  border-color: color-mix(in srgb, #e5534b 55%, transparent);
  color: #e5534b;
}
.we-picker__btn--mini { padding: 0 8px; height: 24px; font-size: 0.76em; }
.we-picker__chip {
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--we-border-line);
  background: transparent;
  color: var(--we-ink-2);
  font: inherit;
  font-size: 0.76em;
  cursor: pointer;
}
.we-picker__chip:hover { color: var(--we-ink); background: var(--we-hover-bg); }

.we-picker__select, .we-picker select {
  appearance: none;
  -webkit-appearance: none;
  height: var(--we-ui-h);
  padding: 0 26px 0 10px;
  border: 1px solid var(--we-border-line);
  border-radius: var(--we-ui-radius);
  background-color: transparent;
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M1 1l3 3 3-3' fill='none' stroke='%23888' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 9px center;
  color: var(--we-ink);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  max-width: 100%;
}
.we-picker__select option, .we-picker select option,
.we-picker__select optgroup, .we-picker select optgroup {
  background-color: var(--we-readability-base, #1e2028);
  color: var(--we-ink, #ffffff);
}

.we-picker__text {
  height: var(--we-ui-h);
  padding: 0 10px;
  border: 1px solid var(--we-border-line);
  border-radius: var(--we-ui-radius);
  background: transparent;
  color: var(--we-ink);
  font: inherit;
  font-size: 14px;
  flex: 1;
  min-width: 0;
}
.we-picker__text:focus { outline: none; border-color: var(--we-accent); }
.we-picker__search { flex: 1 1 160px; min-width: 120px; }

/* Segmented Buttons */
.we-picker__seg {
  display: inline-grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 6px;
  flex: 0 1 auto;
  max-width: 100%;
}
.we-picker__ctl--wrap > .we-picker__seg { margin-left: auto; }
.we-picker__seg--corners-eq { grid-auto-columns: minmax(max-content, 1fr); }
.we-picker__seg--chips { display: flex; flex-wrap: wrap; justify-content: flex-start; gap: 6px; }
.we-picker__rate {
  min-width: 58px;
  height: var(--we-ui-h);
  padding: 0 12px;
  font-size: 13.5px;
  color: var(--we-ink-2);
}
.we-picker__rate--active {
  background: var(--we-accent) !important;
  border-color: var(--we-accent) !important;
  color: var(--we-accent-ink, #ffffff) !important;
  font-weight: 600;
}

/* Capsule Toggle Switch */
.we-picker__switch {
  position: relative;
  display: inline-flex;
  cursor: pointer;
  flex: none;
}
.we-picker__switch input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}
.we-picker__switch-track {
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: 999px;
  background: var(--we-inner-3, rgba(128, 128, 128, 0.28));
  border: 1px solid var(--we-border-line);
  transition: background-color 180ms var(--we-ease), border-color 180ms var(--we-ease);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.14);
}
.we-picker__switch input:checked + .we-picker__switch-track {
  background: var(--we-accent);
  border-color: transparent;
}
.we-picker__switch-thumb {
  position: absolute;
  left: 2px;
  top: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  transition: transform 180ms var(--we-ease);
}
.we-picker__switch input:checked + .we-picker__switch-track .we-picker__switch-thumb {
  transform: translateX(18px);
}

/* Range Sliders */
.we-picker__slider-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 36px;
}
.we-picker__label {
  min-width: 118px;
  max-width: 220px;
  flex: 0 0 auto;
  color: var(--we-ink);
  font-size: 15.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  user-select: none;
}
.we-picker__slider {
  -webkit-appearance: none;
  appearance: none;
  flex: 1;
  min-width: 0;
  height: 18px;
  background: transparent;
  cursor: pointer;
}
.we-picker__slider::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(to right,
    var(--we-accent) var(--we-fill, 0%),
    rgba(128, 128, 128, 0.34) var(--we-fill, 0%));
}
.we-picker__slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  margin-top: -6px;
  border-radius: 50%;
  background: #ffffff;
  border: 2px solid var(--we-accent);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
  transition: transform var(--we-dur-fast) var(--we-ease);
}
.we-picker__slider:hover::-webkit-slider-thumb { transform: scale(1.12); }
.we-picker__value {
  min-width: 60px;
  text-align: right;
  flex: 0 0 auto;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  background: var(--we-inner-2, rgba(128, 128, 128, 0.10));
  color: var(--we-ink-2);
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
}
.we-picker__value-input {
  width: 3.4em;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: right;
  color: inherit;
  font: inherit;
}
.we-picker__value-input:focus { outline: none; }

/* Circular Color Swatches */
.we-picker__swatches {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex: 1 0 100%;
}
.we-picker__swatch {
  width: 26px;
  height: 26px;
  padding: 0;
  border-radius: 50%;
  border: 0;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.5), 0 1px 3px rgba(0, 0, 0, 0.3);
  cursor: pointer;
  transition: transform var(--we-dur-fast) var(--we-ease), box-shadow var(--we-dur-fast) var(--we-ease);
}
.we-picker__swatch:hover { transform: scale(1.12); }
.we-picker__swatch--active {
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.65),
    0 0 0 2px var(--we-inner-2, rgba(128, 128, 128, 0.25)),
    0 0 0 4px var(--we-accent);
}
.we-picker__swatch--auto {
  width: auto;
  height: 26px;
  min-width: 42px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #1f2937;
  background: linear-gradient(135deg, #d1d5db 0 50%, #f9fafb 50% 100%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.we-picker__swatch-custom {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}
.we-picker__swatch-custom input[type="color"] {
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}
.we-picker__swatch-custom input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
.we-picker__swatch-custom input[type="color"]::-webkit-color-swatch {
  border: 1.5px solid rgba(255, 255, 255, 0.7);
  border-radius: 50%;
}

/* Theme Preset 4-Col Grid */
.we-picker__preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--we-border-line);
  border-radius: 10px;
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
}
.we-picker__preset-cell {
  display: flex;
  align-items: stretch;
  gap: 2px;
  min-width: 0;
}
.we-picker__preset-cell > .we-picker__btn {
  flex: 1;
  min-width: 0;
  justify-content: flex-start;
  overflow: hidden;
  text-overflow: ellipsis;
}
.we-picker__preset-cell--active > .we-picker__btn:first-child {
  border-color: var(--we-accent);
  background: color-mix(in srgb, var(--we-accent) 14%, transparent);
  color: var(--we-ink);
  font-weight: 600;
}
.we-picker__preset-del {
  flex: 0 0 auto;
  width: 26px;
  padding: 0;
}
.we-picker__preset-cell--empty {
  align-items: center;
  justify-content: center;
  border: 1px dashed var(--we-border-line);
  border-radius: 8px;
  min-height: 30px;
}

/* Drill-Down Wallpaper Library View (.we-picker__modal) */
.we-picker__modal {
  display: flex;
  flex-direction: column;
  gap: 10px;
  animation: we-tab-in 180ms var(--we-ease);
}
.we-picker__modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--we-border-line);
}
.we-picker__modal-head-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.we-picker__modal-title { font-weight: 600; font-size: 0.96em; }
.we-picker__modal-tabs { display: flex; gap: 6px; }
.we-picker__tab {
  flex: 1;
  height: 28px;
  border: 1px solid var(--we-border-line);
  border-radius: 7px;
  background: transparent;
  color: var(--we-ink-2);
  font: inherit;
  font-size: 0.82em;
  cursor: pointer;
}
.we-picker__tab--active {
  background: var(--we-accent);
  border-color: var(--we-accent);
  color: var(--we-accent-ink, #ffffff);
  font-weight: 600;
}
.we-picker__filter-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.we-picker__rating-menu { position: relative; flex: 0 1 auto; }
.we-picker__rating-btn {
  list-style: none;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: var(--we-ui-h);
  padding: 0 12px;
  border-radius: 8px;
  font-size: 13.5px;
  border: 1px solid var(--we-border-line);
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
  color: var(--we-ink);
  white-space: nowrap;
}
.we-picker__rating-btn::-webkit-details-marker { display: none; }
.we-picker__rating-list {
  position: absolute;
  z-index: 30;
  top: calc(100% + 4px);
  right: 0;
  min-width: 196px;
  padding: 6px;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  background-color: var(--we-floating-tint, var(--we-readability-base, #1e2028));
  backdrop-filter: blur(18px) saturate(160%);
  border: 1px solid var(--we-border-line);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
  color: var(--we-ink);
}
.we-picker__rating-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 8px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
}
.we-picker__rating-toggle:hover { background: var(--we-hover-bg); }
.we-picker__rating-toggle input { accent-color: var(--we-accent); margin: 0; }

/* Grid: Fixed 16:9 & Classic CD-Rack */
.we-picker__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  gap: 10px;
  padding: 2px;
  overflow-x: clip;
}
.we-picker__card {
  position: relative;
  height: 98px;
  padding: 0;
  cursor: pointer;
  display: block;
  overflow: hidden;
  border: 1px solid var(--we-border-line);
  border-radius: 8px;
  background: var(--we-inner-2, rgba(128, 128, 128, 0.10));
  transition: border-color var(--we-dur-fast) ease, box-shadow var(--we-dur-fast) ease, transform var(--we-dur-fast) ease;
}
.we-picker__card img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 280ms var(--we-ease);
}
.we-picker__modal:not([data-we-cards="classic"]) .we-picker__card:hover img {
  transform: scale(1.06);
}
.we-picker__modal[data-we-cards="classic"] .we-picker__grid {
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  padding: 4px 10px 44px;
}
.we-picker__modal[data-we-cards="classic"] .we-picker__card {
  height: auto;
  aspect-ratio: 16 / 9;
  margin-bottom: -34px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}
.we-picker__modal[data-we-cards="classic"] .we-picker__card:hover {
  transform: scale(1.12);
  z-index: 12;
  box-shadow: 0 14px 28px rgba(0, 0, 0, 0.48);
}
.we-picker__card--selected {
  outline: 2px solid var(--we-accent);
  outline-offset: -2px;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--we-accent) 45%, transparent),
              0 4px 16px color-mix(in srgb, var(--we-accent) 28%, transparent);
}
.we-picker__card--checked {
  outline: 2px solid var(--we-accent);
  outline-offset: -2px;
}
.we-picker__card-close {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85em;
  font-weight: 600;
  color: var(--we-ink-2);
}
.we-picker__card-type {
  position: absolute;
  top: 4px;
  left: 4px;
  z-index: 2;
  padding: 2px 6px;
  font-size: 0.68em;
  border-radius: 4px;
  color: #fff;
  background: rgba(0, 0, 0, 0.62);
}
.we-picker__card-badge {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 1;
  padding: 1px 6px;
  font-size: 0.64em;
  border-radius: 4px;
  color: #fff;
  background: color-mix(in srgb, var(--we-accent) 85%, #000);
}
.we-picker__card-hide {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 3;
  padding: 2px 7px;
  font-size: 0.68em;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
  background: rgba(0, 0, 0, 0.68);
  color: #fff;
  opacity: 0;
  transition: opacity var(--we-dur-fast) ease, background-color var(--we-dur-fast) ease;
}
.we-picker__card:hover .we-picker__card-hide,
.we-picker__card:focus-within .we-picker__card-hide { opacity: 1; }
.we-picker__card-hide:hover { background: rgba(195, 50, 50, 0.92); }
.we-picker__card-title {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 14px 6px 4px;
  font-size: 0.72em;
  color: #fff;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.76));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.we-picker__card-check {
  position: absolute;
  top: 4px;
  left: 4px;
  z-index: 3;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  font-size: 12px;
  line-height: 18px;
  text-align: center;
}
.we-picker__card--checked .we-picker__card-check { background: var(--we-accent); }
.we-picker__card-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.74em;
  color: var(--we-ink-3);
}

/* Props, Uploads, Editor, Font Table, Confirm, Empty */
.we-picker__props, .we-picker__uploads, .we-picker__editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--we-border-line);
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
}
.we-picker__uploads-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 180px;
  overflow-y: auto;
}
.we-picker__uploads-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 6px;
  background: var(--we-inner-2, rgba(128, 128, 128, 0.10));
}
.we-picker__uploads-name, .we-picker__uploads-path {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13.5px;
}
.we-picker__font-table {
  width: 100%;
  border-collapse: collapse;
}
.we-picker__font-table th {
  font-weight: 500;
  text-align: left;
  padding: 6px;
  font-size: 13.5px;
  color: var(--we-ink-3);
}
.we-picker__font-table td {
  padding: 4px 6px;
  vertical-align: middle;
}
.we-picker__font-table th:nth-child(n+2),
.we-picker__font-table td:nth-child(n+2) {
  width: 1%;
  white-space: nowrap;
}
.we-confirm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px dashed var(--we-border-line);
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
}
.we-picker__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 40px 18px;
  text-align: center;
}
.we-picker__empty-title {
  font-size: 17px;
  font-weight: 600;
  color: var(--we-ink);
}
.we-picker__hint { font-size: 13.5px; line-height: 1.45; color: var(--we-ink-3); }
.we-picker__toast {
  position: sticky;
  bottom: 8px;
  align-self: center;
  padding: 7px 16px;
  border-radius: 999px;
  font-size: 13.5px;
  background: var(--we-accent);
  color: var(--we-accent-ink, #ffffff);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  z-index: 40;
}

/* Extension Module Cards & About */
.we-ext { display: flex; flex-direction: column; gap: 12px; }
.we-ext__module {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--we-border-line);
  border-radius: 12px;
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
}
.we-ext__module-head { display: flex; align-items: center; gap: 8px; }
.we-ext__module-title { font-size: 16px; font-weight: 600; color: var(--we-ink); }
.we-about__lead { display: flex; flex-direction: column; gap: 10px; }
.we-about__p { margin: 0; font-size: 14.5px; line-height: 1.65; color: var(--we-ink-2); }
.we-about__url {
  display: block;
  padding: 9px 12px;
  border-radius: 8px;
  border: 1px dashed var(--we-border-line);
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
  font-size: 13.5px;
  color: var(--we-ink-2);
  user-select: text;
  word-break: break-all;
}
.we-tabs__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--we-accent, #4f8cff);
  flex-shrink: 0;
}
.we-update-card {
  gap: 12px;
}
.we-update-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}
.we-update-ver-wrap {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.we-update-ver {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  background: color-mix(in srgb, var(--we-accent, #4f8cff) 16%, transparent);
  color: var(--we-accent, #4f8cff);
  border: 1px solid color-mix(in srgb, var(--we-accent, #4f8cff) 34%, transparent);
}
.we-update-status {
  font-size: 13px;
  color: var(--we-ink-2);
}
.we-update-link {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
}
.we-update-notes-box {
  border: 1px solid var(--we-border-line);
  border-radius: 8px;
  background: var(--we-inner-1, rgba(128, 128, 128, 0.06));
  padding: 8px 10px;
}
.we-update-notes-summary {
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  color: var(--we-ink);
  user-select: none;
}
.we-update-notes {
  margin: 8px 0 0;
  padding: 0;
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 180px;
  overflow: auto;
  color: var(--we-ink-2);
}
.we-log-pre {
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--we-border-line);
  background: var(--we-inner-1, rgba(0, 0, 0, 0.08));
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  max-height: 220px;
  overflow: auto;
  color: var(--we-ink-2);
}

@media (prefers-reduced-motion: reduce) {
  @scope (.we-picker) {
    :scope, *, *::before, *::after {
      animation: none !important;
      transition: none !important;
    }
  }
}
`;function el(tag,attrs=null,...children){let node=document.createElement(tag);if(attrs&&typeof attrs=="object")for(let[k,v]of Object.entries(attrs))v==null||v===!1||(k==="className"||k==="class"?node.className=String(v):k==="style"&&typeof v=="object"?Object.assign(node.style,v):k==="dataset"&&typeof v=="object"?Object.assign(node.dataset,v):k.startsWith("on")&&typeof v=="function"?node.addEventListener(k.slice(2).toLowerCase(),v):k in node&&k!=="list"&&k!=="role"?node[k]=v:node.setAttribute(k,v===!0?"":String(v)));return appendChildren(node,children),node}function appendChildren(parent,list){for(let item of list)item==null||item===!1||(Array.isArray(item)?appendChildren(parent,item):item instanceof Node?parent.appendChild(item):parent.appendChild(document.createTextNode(String(item))))}async function callBackend(action,body={},auth=null){if(auth?.origin&&auth?.studioToken){let res2=await fetch(`${auth.origin}/studio-api/${action}`,{method:"POST",headers:{"Content-Type":"application/json","x-agy-studio-token":auth.studioToken},body:JSON.stringify(body)});if(!res2.ok)throw new Error(`HTTP ${res2.status}`);return await res2.json()}if((typeof window<"u"&&window.__AGY_SKINS_HOST_MODE__||"studio")==="aux"&&typeof window<"u"&&window.sidecar?.fetch)return await(await window.sidecar.fetch(`/api/${action}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})).json();let token=typeof window<"u"&&window.__AGY_SKINS_STUDIO_TOKEN__||"",res=await fetch(`/studio-api/${action}`,{method:"POST",headers:{"Content-Type":"application/json","x-agy-studio-token":token},body:JSON.stringify(body)});if(!res.ok)throw new Error(`HTTP ${res.status}`);return await res.json()}function createPanelStore({getAuth=null,embed="",initialData=null,onStateCache=null,initialTab=""}={}){let auth=()=>typeof getAuth=="function"?getAuth():null,state={embed,config:initialData?.config?structuredClone(initialData.config):null,weItems:Array.isArray(initialData?.weItems)?initialData.weItems:[],cdp:initialData?.cdp||null,mediaOrigin:initialData?.mediaOrigin||"",systemLocale:initialData?.systemLocale||auth()?.systemLocale||globalThis.__AGY_SKINS_SYSTEM_LOCALE__||"",hostLocale:initialData?.hostLocale||auth()?.hostLocale||detectHostUiLocale()||"",version:initialData?.version||"",update:initialData?.update||null,updateChecking:!1,updateNotesOpen:!1,tab:initialTab||"library",toast:null,scanning:!1,busyAction:"",diagnostics:null,systemFonts:[],fontsLoaded:!1,fontsLoading:!1,discoveredSlots:[],pickerOpen:!1,pickerDraft:!1,modalView:"normal",batchMode:!1,batchSelected:[],propsOpen:!1,showGlassDetail:!1,editingGroup:null,manualSourceOpen:!1,presetSaveMode:"",presetDraftName:"",presetExportId:"",fontSetDraftName:"",fontOnlyModified:!1,fontAdvanced:!1,armedConfirm:"",search:"",openMenus:{rating:!1,type:!1},sectionsOpen:{glassPresets:!0,glassUi:!0,detail:!0,corners:!0,uiColor:!1,font:!1}},listeners=new Set,deferFlushTimer=null,deferSendTimer=null,deferredPatch=null,pendingSyncTimer=null,mutationSeq=0,interactingUntil=0,initialLoading=!1,updatePollTimer=null,updatePollFailCount=0,notify=()=>{for(let fn of listeners)fn(state)},markInteracting=(ms=550)=>{let until=Date.now()+ms;until>interactingUntil&&(interactingUntil=until)},emitCache=()=>{onStateCache?.({config:state.config,weItems:state.weItems,cdp:state.cdp,mediaOrigin:state.mediaOrigin,systemLocale:state.systemLocale,hostLocale:state.hostLocale,version:state.version,update:state.update})},rpc=(action,body={})=>callBackend(action,body,auth()),showToast=(message,kind="info")=>{state.toast=message?{message,kind,at:Date.now()}:null,notify(),message&&setTimeout(()=>{state.toast?.message===message&&(state.toast=null,notify())},2800)},getHostLocale=()=>{try{let liveChrome=globalThis.chrome?.i18n?.getUILanguage?.();if(typeof liveChrome=="string"&&liveChrome.trim())return liveChrome.trim()}catch{}return state.hostLocale||auth()?.hostLocale||detectHostUiLocale()||""},getLang=()=>resolveLanguage(state.config?.uiLanguage||"auto",state.systemLocale||auth()?.systemLocale||globalThis.__AGY_SKINS_SYSTEM_LOCALE__||"",getHostLocale()),getT=()=>createTranslator(state.config?.uiLanguage||"auto",state.systemLocale||auth()?.systemLocale||globalThis.__AGY_SKINS_SYSTEM_LOCALE__||"",getHostLocale()),isZh=()=>getLang()==="zh",loadInitial=async()=>{if(!initialLoading){initialLoading=!0;try{let prevConfigJson=state.config?JSON.stringify(state.config):"",prevItemsLen=state.weItems.length,prevFirstPreview=state.weItems[0]?.previewUrl||"",data=await rpc("get-state");data?.config&&(state.config=data.config),Array.isArray(data?.weItems)&&(state.weItems=data.weItems),data?.cdp&&(state.cdp=data.cdp),data?.mediaOrigin&&(state.mediaOrigin=data.mediaOrigin),data?.systemLocale&&(state.systemLocale=data.systemLocale),data?.hostLocale&&(state.hostLocale=data.hostLocale),data?.version&&(state.version=data.version),data?.update&&(state.update=data.update),emitCache(),(!prevConfigJson||JSON.stringify(state.config)!==prevConfigJson||state.weItems.length!==prevItemsLen||(state.weItems[0]?.previewUrl||"")!==prevFirstPreview)&&notify(),(!state.weItems.length||state.weItems.every(i=>!i.previewUrl&&i.previewPath))&&rescanLibrary(),refreshSlots()}catch{}finally{initialLoading=!1}}},refreshSlots=async()=>{if(typeof document<"u"){let localSlots=[],seen=new Set;for(let node of document.querySelectorAll("[data-slot]")){let s=node.getAttribute("data-slot")?.trim();s&&!seen.has(s)&&(seen.add(s),localSlots.push(s))}if(localSlots.length)return state.discoveredSlots=localSlots,localSlots}try{let res=await rpc("discover-slots");Array.isArray(res?.slots)&&(state.discoveredSlots=res.slots)}catch{}return state.discoveredSlots},sendDeferredUpdate=async()=>{if(!deferredPatch)return;let patchToSend=deferredPatch;deferredPatch=null;let seq=++mutationSeq;try{let res=await rpc("update-config",{patch:patchToSend,defer:!0});res?.config&&seq===mutationSeq&&(state.config=res.config,emitCache()),deferFlushTimer&&clearTimeout(deferFlushTimer),deferFlushTimer=setTimeout(()=>{deferFlushTimer=null,rpc("flush-config").catch(()=>{})},320)}catch{}},updateConfig=async(patch,{defer=!1,rerender=!0}={})=>{if(!state.config||!patch||typeof patch!="object")return null;state.config={...state.config,...patch},emitCache();let handledInProcess=!!globalThis.__agySkinsRuntime?.previewConfig?.(state.config);if(defer)return markInteracting(600),deferredPatch={...deferredPatch||{},...patch},rerender&&notify(),handledInProcess?(deferSendTimer&&clearTimeout(deferSendTimer),deferSendTimer=setTimeout(()=>{deferSendTimer=null,sendDeferredUpdate()},260)):deferSendTimer||(deferSendTimer=setTimeout(()=>{deferSendTimer=null,sendDeferredUpdate()},90)),state.config;let combinedPatch=deferredPatch?{...deferredPatch,...patch}:patch;deferredPatch=null,deferSendTimer&&(clearTimeout(deferSendTimer),deferSendTimer=null);let seq=++mutationSeq;rerender&&notify();try{let res=await rpc("update-config",{patch:combinedPatch,defer:!1});if(res?.config&&seq===mutationSeq){let selChanged=JSON.stringify(state.config.weSelection)!==JSON.stringify(res.config.weSelection);state.config=res.config,emitCache(),rerender&&selChanged&&notify()}}catch(err){rerender&&showToast(String(err?.message||err),"warn")}return state.config},rescanLibrary=async()=>{state.scanning=!0,notify();try{let res=await rpc("we-scan");Array.isArray(res?.items)&&(state.weItems=res.items),emitCache(),res?.error&&showToast(res.error,"warn")}finally{state.scanning=!1,notify()}},applyWallpaperItem=async item=>{state.busyAction=item?.id||"apply",notify();try{await updateConfig({wallpaperPaused:!1},{rerender:!1});let res=await rpc("we-apply",{item});res?.config&&(state.config=res.config,emitCache())}finally{state.busyAction="",notify()}},resetModule=moduleKey=>{let keys=RESET_MODULES[moduleKey];if(!keys?.length)return;let patch={};for(let k of keys)patch[k]=structuredClone(DEFAULT_CONFIG[k]);updateConfig(patch),showToast(isZh()?"已恢复该模块默认设置":"Module reset to defaults")},resetTab=tabId=>{let keys=TAB_RESET_KEYS[tabId];if(!keys?.length)return;let patch={};for(let k of keys)patch[k]=structuredClone(DEFAULT_CONFIG[k]);state.armedConfirm="",updateConfig(patch),showToast(isZh()?"已恢复本页默认设置":"Current tab reset to defaults")},syncExternal=payload=>{if(!payload)return;!state.config&&!initialLoading&&auth()?.origin&&loadInitial();let changed=!1,nextCdp=payload.cdp;if(nextCdp){let prev=state.cdp||{};(prev.state!==nextCdp.state||prev.port!==nextCdp.port||prev.targets!==nextCdp.targets||prev.shortcutState!==nextCdp.shortcutState||prev.canFixShortcut!==nextCdp.canFixShortcut)&&(state.cdp=nextCdp,state.tab==="advanced"&&(changed=!0))}let nextLocale=payload.systemLocale||"";nextLocale&&nextLocale!==state.systemLocale&&(state.systemLocale=nextLocale,changed=!0);let nextHostLocale=payload.hostLocale||"";if(nextHostLocale&&nextHostLocale!==state.hostLocale&&(state.hostLocale=nextHostLocale,changed=!0),payload.uiLanguage&&state.config&&payload.uiLanguage!==state.config.uiLanguage&&(state.config={...state.config,uiLanguage:payload.uiLanguage},changed=!0),payload.version&&payload.version!==state.version&&(state.version=payload.version,changed=!0),payload.update&&JSON.stringify(payload.update)!==JSON.stringify(state.update)&&(state.update=payload.update,changed=!0),!changed)return;let waitMs=interactingUntil-Date.now();if(waitMs>0){pendingSyncTimer||(pendingSyncTimer=setTimeout(()=>{pendingSyncTimer=null,Date.now()>=interactingUntil&&notify()},waitMs+40));return}notify()},stopUpdatePoll=()=>{updatePollTimer&&(clearInterval(updatePollTimer),updatePollTimer=null),updatePollFailCount=0},checkForUpdates=async(force=!0)=>{if(state.updateChecking)return state.update;state.updateChecking=!0,notify();try{let res=await rpc("update-check",{force});if(res?.update){state.update=res.update,emitCache();let t=getT();res.update.status==="available"?showToast(t("updateAvailableTitle",res.update.version)):res.update.status==="current"?showToast(t("updateUpToDate")):res.update.status==="rate-limited"?showToast(t("updateRateLimited"),"warn"):res.update.status==="error"&&showToast(t("updateCheckFailed"),"warn")}return state.update}catch(err){return showToast(String(err?.message||err),"warn"),state.update}finally{state.updateChecking=!1,notify()}},pollInstallProgress=()=>{updatePollTimer||(updatePollFailCount=0,updatePollTimer=setInterval(async()=>{try{let res=await rpc("update-status",{});if(updatePollFailCount=0,res?.update){state.update=res.update,res.update.currentVersion&&(state.version=res.update.currentVersion),emitCache();let st=res.update.installState?.status||"idle";["preparing","downloading","verifying","installing"].includes(st)||(stopUpdatePoll(),st==="completed"?showToast(getT()("updateStatusCompleted")):st==="failed"&&showToast(`${getT()("updateStatusFailed")}: ${res.update.installState?.error||""}`,"warn")),notify()}}catch{updatePollFailCount++,loadInitial(),updatePollFailCount>=20&&stopUpdatePoll()}},600))};return{state,rpc,subscribe(fn){return listeners.add(fn),()=>listeners.delete(fn)},notify,markInteracting,showToast,getLang,getT,isZh,loadInitial,refreshSlots,updateConfig,rescanLibrary,applyWallpaperItem,resetModule,resetTab,syncExternal,checkForUpdates,installUpdate:async()=>{let targetVer=state.update?.version||"";try{let res=await rpc("update-install",{version:targetVer});return res?.update&&(state.update=res.update,emitCache()),res?.ok===!1&&res?.error?(state.update={...state.update||{},installState:{status:"failed",version:targetVer,error:res.error}},showToast(`${getT()("updateStatusFailed")}: ${res.error}`,"warn"),notify(),state.update):(pollInstallProgress(),notify(),state.update)}catch(err){let msg=String(err?.message||err);return state.update={...state.update||{},installState:{status:"failed",version:targetVer,error:msg}},showToast(`${getT()("updateStatusFailed")}: ${msg}`,"warn"),notify(),state.update}},dismissUpdate:async version=>{let targetVer=version||state.update?.version||"";try{let res=await rpc("update-dismiss",{version:targetVer});res?.update&&(state.update=res.update,emitCache(),notify())}catch{}return state.update},destroy:()=>{stopUpdatePoll(),deferFlushTimer&&(clearTimeout(deferFlushTimer),deferFlushTimer=null),deferSendTimer&&(clearTimeout(deferSendTimer),deferSendTimer=null),pendingSyncTimer&&(clearTimeout(pendingSyncTimer),pendingSyncTimer=null),listeners.clear()}}}function ctlText(label,hint="",tooltip=""){return el("div",{className:"we-picker__ctl-text",title:tooltip||void 0},el("span",{className:"we-picker__ctl-label"},label),hint?el("span",{className:"we-picker__ctl-hint"},hint):null)}function moduleResetButton({title="",onClick}){return el("button",{className:"we-mod-reset",type:"button",title:title||"Reset",onClick:e=>{e.stopPropagation(),onClick?.()}},"↺")}function sectionHead({title,open=!0,onToggle=null,resetBtn=null}){let interactive=typeof onToggle=="function";return el("div",{className:`we-picker__section-head ${interactive?"we-picker__section-head--toggle":""}`,role:interactive?"button":void 0,tabIndex:interactive?0:void 0,"aria-expanded":interactive?String(!!open):void 0,onClick:interactive?onToggle:void 0,onKeyDown:interactive?e=>{(e.key==="Enter"||e.key===" ")&&(e.preventDefault(),onToggle())}:void 0},el("span",{className:"we-picker__section-label"},title),interactive?el("span",{className:`we-picker__section-caret ${open?"is-open":""}`,"aria-hidden":"true"},"▾"):null,resetBtn)}function switchRow({label,hint="",tooltip="",checked=!1,disabled=!1,onChange}){return el("label",{className:`we-picker__ctl ${disabled?"we-picker__ctl--disabled":""}`},ctlText(label,hint,tooltip),el("span",{className:"we-picker__switch"},el("input",{type:"checkbox",checked:!!checked,disabled:!!disabled,onChange:e=>onChange?.(!!e.target.checked)}),el("span",{className:"we-picker__switch-track"},el("span",{className:"we-picker__switch-thumb"}))))}function syncSliderFill(input,min,max,value){let span=max-min,pct2=span>0?Math.min(100,Math.max(0,(Number(value)-min)/span*100)):0;input.style.setProperty("--we-fill",`${pct2.toFixed(1)}%`)}function SliderRow({label,tooltip="",min,max,step=1,value,unit="",defaultValue=null,numberEdit=!1,onChange,onCommit}){let valNum=Number.isFinite(Number(value))?Number(value):min,displaySpan=numberEdit?null:el("span",null,`${valNum}${unit}`),numInput=numberEdit?el("input",{type:"number",className:"we-picker__value-input",min:String(min),max:String(max),step:String(step),value:String(valNum),onChange:e=>{let clamped=Math.min(max,Math.max(min,Number(e.target.value)||min));slider.value=String(clamped),syncSliderFill(slider,min,max,clamped),onCommit?.(clamped)}}):null,slider=el("input",{type:"range",className:"we-picker__slider",min:String(min),max:String(max),step:String(step),value:String(valNum),onInput:e=>{let v=Number(e.target.value);syncSliderFill(e.target,min,max,v),displaySpan&&(displaySpan.textContent=`${v}${unit}`),numInput&&(numInput.value=String(v)),onChange?.(v)},onChange:e=>{let v=Number(e.target.value);onCommit?.(v)}});syncSliderFill(slider,min,max,valNum);let labelEl=el("span",{className:"we-picker__label",title:tooltip||label,onDblClick:defaultValue!==null?()=>{slider.value=String(defaultValue),syncSliderFill(slider,min,max,defaultValue),displaySpan&&(displaySpan.textContent=`${defaultValue}${unit}`),numInput&&(numInput.value=String(defaultValue)),onCommit?.(defaultValue)}:void 0},label);return el("div",{className:"we-picker__slider-row"},labelEl,slider,el("span",{className:"we-picker__value"},displaySpan||[numInput,unit?el("span",{className:"we-picker__value-unit"},unit):null]))}function configSlider(store,cfgKey,label,opts={}){let r=PARAM_RANGES[cfgKey],min=opts.min??r.min,max=opts.max??r.max,step=opts.step??(Number.isInteger(max)&&max>10?1:.1);return SliderRow({label,tooltip:opts.tooltip||"",min,max,step,unit:opts.unit??r.unit??"",value:store.state.config[cfgKey],defaultValue:opts.defaultValue??DEFAULT_CONFIG[cfgKey],numberEdit:!!opts.numberEdit,onChange:v=>void store.updateConfig({[cfgKey]:v},{defer:!0,rerender:!1}),onCommit:v=>void store.updateConfig({[cfgKey]:v},{defer:!1,rerender:!1})})}function segRow({label,hint="",tooltip="",items,value,onPick,chips=!1,equalCorners=!1,syncActive=!1}){let segClass=`we-picker__seg${chips?" we-picker__seg--chips":""}${equalCorners?" we-picker__seg--corners-eq":""}`,btns=items.map(item=>el("button",{type:"button",dataset:{segId:String(item.id)},className:`we-picker__btn we-picker__rate ${item.active!==void 0?item.active?"we-picker__rate--active":"":value===item.id?"we-picker__rate--active":""}`,title:item.hint||"",onClick:e=>{if(syncActive)if(item.active!==void 0)e.currentTarget.classList.toggle("we-picker__rate--active");else for(let b of btns)b.classList.toggle("we-picker__rate--active",b===e.currentTarget);onPick?.(item.id)}},item.label));return el("div",{className:"we-picker__ctl we-picker__ctl--wrap"},ctlText(label,hint,tooltip),el("div",{className:segClass},btns))}function selectRow({label,hint="",tooltip="",value,options,disabled=!1,onChange}){return el("div",{className:`we-picker__ctl ${disabled?"we-picker__ctl--disabled":""}`},ctlText(label,hint,tooltip),el("select",{className:"we-picker__select",value:String(value??""),disabled:!!disabled,onChange:e=>onChange?.(e.target.value)},options.map(opt=>el("option",{value:String(opt.value),selected:String(opt.value)===String(value)},opt.label))))}function swatchRow({label,hint="",tooltip="",presets,value,colorValue="",onPick,autoBtn=null,disabled=!1,syncActive=!0,customTitle=""}){let norm=String(value||"").toLowerCase(),hexVal=/^#[0-9a-f]{6}$/i.test(colorValue||value||"")?colorValue||value:"#4f8cff",wrap=el("div",{className:"we-picker__swatches"}),updateActiveRing=activeNode=>{if(syncActive)for(let child of wrap.querySelectorAll(".we-picker__swatch"))child.classList.toggle("we-picker__swatch--active",child===activeNode)},btns=presets.map(c=>el("button",{type:"button",className:`we-picker__swatch ${norm===c.toLowerCase()?"we-picker__swatch--active":""}`,style:{backgroundColor:c},title:c,onClick:e=>{updateActiveRing(e.currentTarget),onPick?.(c,!1)}}));autoBtn&&(autoBtn.addEventListener("click",()=>updateActiveRing(autoBtn)),wrap.appendChild(autoBtn));for(let b of btns)wrap.appendChild(b);return wrap.appendChild(el("label",{className:"we-picker__swatch-custom",title:customTitle||"Custom color"},el("input",{type:"color",value:hexVal,onInput:e=>{updateActiveRing(null),onPick?.(e.target.value,!0)},onChange:e=>{updateActiveRing(null),onPick?.(e.target.value,!1)}}))),el("div",{className:`we-picker__ctl we-picker__ctl--wrap ${disabled?"we-picker__ctl--disabled":""}`},ctlText(label,hint,tooltip),wrap)}function renderConfirmRow({armedToken,token,question,confirmLabel="Confirm",cancelLabel="Cancel",onConfirm,onCancel,danger=!1}){return!token||armedToken!==token?null:el("div",{className:"we-confirm-row"},el("span",{className:"we-picker__hint"},question),el("div",{className:"we-picker__ctl-side"},el("button",{type:"button",className:`we-picker__btn we-picker__btn--mini ${danger?"we-picker__btn--danger":"we-picker__btn--primary"}`,onClick:onConfirm},confirmLabel),el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini",onClick:onCancel},cancelLabel)))}function renderTabReset(store,tabId){let t=store.getT(),token=`tab-reset:${tabId}`,armed=store.state.armedConfirm===token;return el("div",{className:"we-picker__section"},el("div",{className:"we-picker__ctl"},el("span",{className:"we-picker__section-reset-label",style:{fontWeight:"600",fontSize:"0.88em"}},t("resetTab")),el("button",{type:"button",className:"we-picker__btn",disabled:armed,onClick:()=>{store.state.armedConfirm=token,store.notify()}},t("resetTab"))),renderConfirmRow({armedToken:store.state.armedConfirm,token,question:t("resetTabConfirm"),confirmLabel:t("confirmBtn"),cancelLabel:t("cancelBtn"),danger:!0,onConfirm:()=>store.resetTab(tabId),onCancel:()=>{store.state.armedConfirm="",store.notify()}}))}function ratingOfItem(item){return normalizeContentRating(item?.contentrating,{isUpload:isUploadItem(item)})}function isUploadItem(item){return item?item.source==="upload"||item.source==="uploads"||item.isUploaded===!0||item.isUpload===!0||String(item.id||"").startsWith("upload")||/[/\\]\.agy-skins[/\\]uploads[/\\]/i.test(String(item.mediaPath||item.filePath||"")):!1}function weColorToHex(val,fallback="#000000"){let s=String(val??"").trim();if(/^#[0-9a-f]{6}$/i.test(s))return s.toLowerCase();let parts=s.split(/[\s,]+/).filter(Boolean).map(Number);if(parts.length>=3&&parts.slice(0,3).every(Number.isFinite)){let isByte=parts.slice(0,3).some(n=>n>1),toByte=n=>Math.min(255,Math.max(0,Math.round(isByte?n:n*255)));return`#${parts.slice(0,3).map(n=>toByte(n).toString(16).padStart(2,"0")).join("")}`}return fallback}function hexToWeColor(hex){let m=String(hex||"").trim().match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);return m?m.slice(1).map(h=>{let f=parseInt(h,16)/255;return f===0?"0":f===1?"1":f.toFixed(4).replace(/\.?0+$/,"")}).join(" "):"0 0 0"}function formatWePropLabel(prop,t){let raw=String(prop?.text||prop?.name||"").trim(),normalized=raw.toLowerCase().replace(/[\s-]+/g,"_");return normalized==="ui_browse_properties_scheme_color"||normalized==="schemecolor"||normalized==="scheme_color"?t("propSchemeColor"):raw.replace(/^ui_browse_properties_/i,"").replace(/^ui_/i,"").replace(/_/g," ").trim()||prop?.name||""}function getKindBadge(kind,t){return{video:t("weTypeVideo"),scene:t("weTypeScene"),image:t("weTypeImage"),web:t("weTypeWeb")}[kind]||String(kind||t("weTypeOther")).toUpperCase()}function getTypeSubtitle(config,t){return config.wallpaperEnabled?`${{video:t("typeVideoLabel"),web:t("typeWebLabel"),image:t("typeImageLabel"),scene:config.sceneLive!==!1&&config.wallpaperMode!=="frame"?t("typeSceneLiveLabel"):t("typeSceneFrameLabel")}[config.wallpaperType]||t("typeImageLabel")}${config.wallpaperPaused?t("statusPaused"):t("statusPlaying")}`:t("selectWallpaperFirst")}function renderPropsEditor(store){let{config}=store.state,t=store.getT(),sel=config.weSelection,props=Array.isArray(sel?.properties)?sel.properties.filter(p=>!p.hidden):[];return props.length?el("div",{className:"we-picker__props"},props.map(prop=>{let curVal=config.userProps?.[sel.id]?.[prop.name]??prop.value,label=formatWePropLabel(prop,t),setProp=(val,{rerender=!0}={})=>{let next=structuredClone(config.userProps||{});next[sel.id]={...next[sel.id]||{},[prop.name]:val},store.updateConfig({userProps:next},{defer:!rerender,rerender})};if(prop.type==="bool")return switchRow({label,checked:!!curVal,onChange:v=>setProp(v)});if(prop.type==="color"||/^\s*\d+(?:\.\d+)?(?:\s+|,)\d+(?:\.\d+)?(?:\s+|,)\d+(?:\.\d+)?\s*$/.test(String(curVal??""))){let hexVal=weColorToHex(curVal,"#000000");return el("div",{className:"we-picker__ctl"},el("span",{className:"we-picker__ctl-label"},label),el("label",{className:"we-picker__swatch-custom"},el("input",{type:"color",value:hexVal,onInput:e=>setProp(hexToWeColor(e.target.value),{rerender:!1}),onChange:e=>setProp(hexToWeColor(e.target.value),{rerender:!0})})))}if(prop.type==="combo"&&Array.isArray(prop.options))return selectRow({label,value:String(curVal??""),options:prop.options.map(o=>({value:String(o.value),label:o.label||String(o.value)})),onChange:v=>setProp(v)});if(prop.type==="slider"){let min=Number.isFinite(prop.min)?prop.min:0,max=Number.isFinite(prop.max)?prop.max:100,step=Number.isFinite(prop.step)&&prop.step>0?prop.step:.1;return SliderRow({label,min,max,step,value:Number.isFinite(Number(curVal))?Number(curVal):min,defaultValue:prop.default??min,onChange:v=>setProp(v,{rerender:!1}),onCommit:v=>setProp(v,{rerender:!1})})}return el("div",{className:"we-picker__ctl"},el("span",{className:"we-picker__ctl-label"},label),el("input",{type:"text",className:"we-picker__text",style:{maxWidth:"180px"},value:String(curVal??""),onChange:e=>setProp(e.target.value)}))})):null}function renderPickerModal(store){let{config,weItems,scanning,busyAction}=store.state,t=store.getT(),isZh=store.isZh(),isDraft=!!(store.state.pickerDraft&&store.state.editingGroup),hiddenSet=new Set(config.hiddenWallpaperIds||[]),typeSet=new Set(config.typeFilter||WALLPAPER_TYPES),ratingSet=new Set(config.contentRatingFilter||CONTENT_RATINGS),showHidden=store.state.modalView==="hidden",draftSet=isDraft?new Set(store.state.editingGroup.wallpaperIds||[]):null;store.state.openMenus||(store.state.openMenus={rating:!1,type:!1});let baseMatchesSearchAndList=item=>{let curCfg=store.state.config||config,curHidden=new Set(curCfg.hiddenWallpaperIds||[]);if(showHidden!==curHidden.has(item.id)||curCfg.folderFilter&&curCfg.folderFilter!=="all"&&item.libraryRoot!==curCfg.folderFilter||curCfg.orientationFilter==="landscape"&&item.width>0&&item.height>0&&item.width<item.height||curCfg.orientationFilter==="portrait"&&item.width>0&&item.height>0&&item.height<=item.width)return!1;let q=String(store.state.search||"").trim().toLowerCase();if(q){let titleHit=String(item.title||"").toLowerCase().includes(q),idHit=String(item.workshopId||"").toLowerCase().includes(q);if(!titleHit&&!idHit)return!1}return!0},filterItems=()=>{let curCfg=store.state.config||config;return weItems.filter(item=>baseMatchesSearchAndList(item)&&typeSet.has(item.kind)&&ratingSet.has(ratingOfItem(item))).sort((a,b)=>curCfg.sortOrder==="title"?String(a.title||"").localeCompare(String(b.title||""),void 0,{sensitivity:"base"}):(Number(b.mtimeMs)||0)-(Number(a.mtimeMs)||0))},ratingCounts={},typeCounts={};for(let item of weItems){if(showHidden!==hiddenSet.has(item.id))continue;let r=ratingOfItem(item);ratingCounts[r]=(ratingCounts[r]||0)+1,typeCounts[item.kind]=(typeCounts[item.kind]||0)+1}let visibleCount=weItems.filter(i=>!hiddenSet.has(i.id)).length,hiddenCount=weItems.filter(i=>hiddenSet.has(i.id)).length,folders=[...new Set(weItems.map(i=>i.libraryRoot).filter(Boolean))],batchSet=new Set(store.state.batchSelected),gridHost=el("div",{className:"we-picker__grid"}),ratingSummary=el("summary",{className:"we-picker__rating-btn"},isZh?`分级 · ${ratingSet.size}/4 ▾`:`Rating · ${ratingSet.size}/4 ▾`),typeSummary=el("summary",{className:"we-picker__rating-btn"},isZh?`类型 · ${typeSet.size}/4 ▾`:`Type · ${typeSet.size}/4 ▾`),toggleMultiFilter=(field,value,inputEl)=>{let targetSet=field==="contentRatingFilter"?ratingSet:typeSet;if(targetSet.has(value)){if(targetSet.size<=1){inputEl&&(inputEl.checked=!0);return}targetSet.delete(value)}else targetSet.add(value);field==="contentRatingFilter"?ratingSummary.textContent=isZh?`分级 · ${targetSet.size}/4 ▾`:`Rating · ${targetSet.size}/4 ▾`:typeSummary.textContent=isZh?`类型 · ${targetSet.size}/4 ▾`:`Type · ${targetSet.size}/4 ▾`,renderGridCards(),store.updateConfig({[field]:[...targetSet]},{rerender:!1})},gridObserver=null,PAGE_SIZE=72,renderGridCards=()=>{gridObserver&&(gridObserver.disconnect(),gridObserver=null);let cfg=store.state.config||config;gridHost.innerHTML="";let filtered=filterItems();if(!isDraft&&!showHidden){let canResume=!cfg.wallpaperEnabled&&!!(cfg.wallpaperSource||cfg.weSelection),label=cfg.wallpaperPaused?isZh?"▶ 播放":"▶ Play":cfg.wallpaperEnabled?t("closeCard"):canResume?isZh?"▶ 播放":"▶ Play":isZh?"✕ 关闭":"✕ Off";gridHost.appendChild(el("div",{className:"we-picker__card",role:"button",tabIndex:0,title:isZh?"开关或恢复当前壁纸":"Toggle active wallpaper",onClick:()=>{let cur=store.state.config||cfg,canCurResume=!cur.wallpaperEnabled&&!!(cur.wallpaperSource||cur.weSelection);cur.wallpaperPaused?store.updateConfig({wallpaperPaused:!1}):cur.wallpaperEnabled?store.updateConfig({wallpaperEnabled:!1}):canCurResume&&store.updateConfig({wallpaperEnabled:!0,wallpaperPaused:!1})}},el("div",{className:"we-picker__card-close"},label)))}if(!filtered.length){gridHost.appendChild(el("div",{className:"we-picker__hint",style:{gridColumn:"1 / -1",padding:"18px 0",textAlign:"center"}},t("weEmpty")));return}let appendCard=item=>{let selected=cfg.weSelection?.id===item.id||cfg.wallpaperSource&&cfg.wallpaperSource===item.mediaPath,checked=isDraft?draftSet.has(item.id):batchSet.has(item.id),card=el("div",{className:`we-picker__card ${!isDraft&&selected?"we-picker__card--selected":""} ${checked?"we-picker__card--checked":""}`,role:"button",tabIndex:0,title:item.title,onClick:()=>{if(isDraft){let list=store.state.editingGroup.wallpaperIds||[];store.state.editingGroup.wallpaperIds=list.includes(item.id)?list.filter(x=>x!==item.id):[...list,item.id],store.notify();return}if(store.state.batchMode){store.state.batchSelected=batchSet.has(item.id)?store.state.batchSelected.filter(id=>id!==item.id):[...store.state.batchSelected,item.id],store.notify();return}busyAction!==item.id&&store.applyWallpaperItem(item)}});if(item.previewUrl){let placeholder=el("div",{className:"we-picker__card-placeholder",style:{display:"none"}},t("weNoPreview"));card.appendChild(el("img",{src:item.previewUrl,loading:"lazy",alt:item.title,onError:e=>{e.target.style.display="none",placeholder.style.display="flex"}})),card.appendChild(placeholder)}else card.appendChild(el("div",{className:"we-picker__card-placeholder"},t("weNoPreview")));isDraft||store.state.batchMode?card.appendChild(el("span",{className:"we-picker__card-check"},checked?"✓":"")):card.appendChild(el("span",{className:"we-picker__card-type"},getKindBadge(item.kind,t))),selected&&!isDraft&&card.appendChild(el("span",{className:"we-picker__card-badge"},t("weSelected"))),!isDraft&&!store.state.batchMode&&card.appendChild(el("button",{type:"button",className:"we-picker__card-hide",onClick:e=>{e.stopPropagation();let next=new Set(hiddenSet);next.has(item.id)?next.delete(item.id):next.add(item.id),store.updateConfig({hiddenWallpaperIds:[...next]})}},t(showHidden?"weRestore":"weHide"))),card.appendChild(el("div",{className:"we-picker__card-title"},item.title)),gridHost.appendChild(card)},rendered=0,sentinel=null,renderNextBatch=()=>{sentinel&&(sentinel.remove(),sentinel=null);let end=Math.min(filtered.length,rendered+PAGE_SIZE);for(let i=rendered;i<end;i++)appendCard(filtered[i]);if(rendered=end,rendered<filtered.length){let remaining=filtered.length-rendered;sentinel=el("div",{style:{gridColumn:"1 / -1",display:"flex",justifyContent:"center",padding:"10px 0"}},el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini",onClick:()=>renderNextBatch()},isZh?`继续加载更多（剩余 ${remaining}）`:`Load more (${remaining} left)`)),gridHost.appendChild(sentinel),gridObserver&&gridObserver.observe(sentinel)}else gridObserver&&(gridObserver.disconnect(),gridObserver=null)};filtered.length>PAGE_SIZE&&typeof IntersectionObserver=="function"&&(gridObserver=new IntersectionObserver(entries=>{entries.some(e=>e.isIntersecting)&&renderNextBatch()},{rootMargin:"240px"})),renderNextBatch()};renderGridCards();let ratingLabelMap={everyone:t("ratingEveryone"),pg13:t("ratingPg13"),mature:t("ratingMature"),unrated:t("ratingUnrated")};return el("div",{className:"we-picker__modal",dataset:{weCards:config.pickerLayout==="classic"?"classic":"fixed"}},el("div",{className:"we-picker__modal-head"},el("div",{className:"we-picker__modal-head-left"},el("button",{type:"button",className:"we-picker__btn",onClick:()=>{store.state.pickerOpen=!1,store.state.pickerDraft=!1,store.state.batchMode=!1,store.state.batchSelected=[],store.notify()}},`← ${t("back")}`),el("span",{className:"we-picker__modal-title"},isDraft?isZh?"为轮播列表勾选壁纸":"Pick Playlist Wallpapers":t("weTitle"))),el("div",{className:"we-picker__row"},isDraft?null:el("button",{type:"button",className:`we-picker__btn ${store.state.batchMode?"is-on":""}`,onClick:()=>{store.state.batchMode=!store.state.batchMode,store.state.batchMode||(store.state.batchSelected=[]),store.notify()}},store.state.batchMode?t("exitBatch"):t("batchMode")),el("button",{type:"button",className:"we-picker__btn",onClick:async()=>{let picked=(await store.rpc("pick-folder",{title:t("weChooseFolder")}))?.paths?.[0];picked&&(await store.updateConfig({weRoots:[...new Set([...config.weRoots||[],picked])]}),await store.rescanLibrary())}},t("weChooseFolder")),el("button",{type:"button",className:"we-picker__btn",disabled:scanning,onClick:()=>void store.rescanLibrary()},t(scanning?"refreshing":"refresh")))),el("div",{className:"we-picker__modal-tabs"},el("button",{type:"button",className:`we-picker__tab ${showHidden?"":"we-picker__tab--active"}`,onClick:()=>{store.state.modalView="normal",store.state.batchSelected=[],store.notify()}},t("normalListTab",visibleCount)),el("button",{type:"button",className:`we-picker__tab ${showHidden?"we-picker__tab--active":""}`,onClick:()=>{store.state.modalView="hidden",store.state.batchSelected=[],store.notify()}},t("hiddenListTab",hiddenCount))),store.state.batchMode?el("div",{className:"we-picker__row"},el("span",{className:"we-picker__hint"},t("batchSelectedCount",store.state.batchSelected.length)),el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini",onClick:()=>{store.state.batchSelected=filterItems().map(i=>i.id),store.notify()}},isZh?"全选当前":"Select All"),el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini we-picker__btn--primary",disabled:!store.state.batchSelected.length,onClick:()=>{store.state.armedConfirm="batch-hide",store.notify()}},showHidden?isZh?"批量恢复":"Restore Selected":t("batchHide"))):null,renderConfirmRow({armedToken:store.state.armedConfirm,token:"batch-hide",question:showHidden?isZh?`恢复选中的 ${store.state.batchSelected.length} 张壁纸？`:`Restore ${store.state.batchSelected.length} wallpapers?`:isZh?`隐藏选中的 ${store.state.batchSelected.length} 张壁纸？`:`Hide ${store.state.batchSelected.length} wallpapers?`,confirmLabel:t("confirmBtn"),cancelLabel:t("cancelBtn"),onConfirm:()=>{let next=new Set(hiddenSet);for(let id of store.state.batchSelected)showHidden?next.delete(id):next.add(id);store.state.batchMode=!1,store.state.batchSelected=[],store.state.armedConfirm="",store.updateConfig({hiddenWallpaperIds:[...next]})},onCancel:()=>{store.state.armedConfirm="",store.notify()}}),el("div",{className:"we-picker__filter-row"},el("input",{type:"search",className:"we-picker__text we-picker__search",placeholder:t("weSearch"),value:store.state.search||"",onInput:e=>{store.state.search=e.target.value,renderGridCards()}}),el("select",{className:"we-picker__select",value:config.sortOrder||"newest",onChange:e=>{store.updateConfig({sortOrder:e.target.value},{rerender:!1}),renderGridCards()}},el("option",{value:"newest",selected:config.sortOrder==="newest"},isZh?"最新排序":"Newest"),el("option",{value:"title",selected:config.sortOrder==="title"},isZh?"名称排序":"Title A-Z")),el("details",{className:"we-picker__rating-menu",open:!!store.state.openMenus.rating,onToggle:e=>{store.state.openMenus.rating=e.currentTarget.open}},ratingSummary,el("div",{className:"we-picker__rating-list"},CONTENT_RATINGS.map(r=>el("label",{className:"we-picker__rating-toggle"},el("input",{type:"checkbox",checked:ratingSet.has(r),onChange:e=>toggleMultiFilter("contentRatingFilter",r,e.currentTarget)}),el("span",{style:{flex:"1"}},ratingLabelMap[r]||r),el("span",{className:"we-picker__hint"},String(ratingCounts[r]||0)))))),el("details",{className:"we-picker__rating-menu",open:!!store.state.openMenus.type,onToggle:e=>{store.state.openMenus.type=e.currentTarget.open}},typeSummary,el("div",{className:"we-picker__rating-list"},WALLPAPER_TYPES.map(kind=>el("label",{className:"we-picker__rating-toggle"},el("input",{type:"checkbox",checked:typeSet.has(kind),onChange:e=>toggleMultiFilter("typeFilter",kind,e.currentTarget)}),el("span",{style:{flex:"1"}},getKindBadge(kind,t)),el("span",{className:"we-picker__hint"},String(typeCounts[kind]||0)))))),folders.length>1?el("select",{className:"we-picker__select",value:config.folderFilter||"all",onChange:e=>void store.updateConfig({folderFilter:e.target.value})},[el("option",{value:"all",selected:config.folderFilter==="all"},t("tagsAll")),...folders.map(f=>el("option",{value:f,selected:config.folderFilter===f},f))]):null,el("div",{className:"we-picker__seg"},el("button",{type:"button",className:`we-picker__btn we-picker__rate ${config.pickerLayout!=="classic"?"we-picker__rate--active":""}`,onClick:()=>void store.updateConfig({pickerLayout:"fixed"})},isZh?"常规网格":"Grid"),el("button",{type:"button",className:`we-picker__btn we-picker__rate ${config.pickerLayout==="classic"?"we-picker__rate--active":""}`,onClick:()=>void store.updateConfig({pickerLayout:"classic"})},isZh?"CD 架":"CD Rack"))),segRow({label:isZh?"构图方向筛选":"Orientation",value:config.orientationFilter||"all",items:ORIENTATION_FILTERS.map(o=>({id:o,label:{all:t("orientAll"),landscape:t("orientLandscape"),portrait:t("orientPortrait")}[o]})),onPick:id=>void store.updateConfig({orientationFilter:id})}),showHidden&&hiddenCount>0?el("div",{className:"we-picker__row"},el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini",onClick:()=>{store.state.armedConfirm="restore-all",store.notify()}},t("restoreAll")),renderConfirmRow({armedToken:store.state.armedConfirm,token:"restore-all",question:isZh?`确认恢复全部 ${hiddenCount} 个隐藏壁纸？`:`Restore all ${hiddenCount} hidden wallpapers?`,confirmLabel:t("confirmBtn"),cancelLabel:t("cancelBtn"),onConfirm:()=>{store.state.armedConfirm="",store.updateConfig({hiddenWallpaperIds:[]})},onCancel:()=>{store.state.armedConfirm="",store.notify()}})):null,gridHost)}function renderRotationEditor(store){let{config,weItems}=store.state,t=store.getT(),isZh=store.isZh(),grp=store.state.editingGroup;if(!grp)return null;let byId=new Map(weItems.map(i=>[i.id,i]));return el("div",{className:"we-picker__editor"},el("div",{className:"we-picker__row"},el("input",{type:"text",className:"we-picker__text",placeholder:isZh?"输入列表名称…":"Playlist name…",value:grp.name||"",onInput:e=>{grp.name=e.target.value}}),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{store.state.pickerDraft=!0,store.state.pickerOpen=!0,store.notify()}},isZh?`从壁纸库勾选 (${(grp.wallpaperIds||[]).length})`:`Pick Wallpapers (${(grp.wallpaperIds||[]).length})`)),segRow({label:isZh?"切换顺序":"Order",value:grp.order||"sequence",items:[{id:"sequence",label:isZh?"顺序":"Sequence"},{id:"random",label:isZh?"随机":"Random"}],onPick:id=>{grp.order=id,store.notify()}}),segRow({label:isZh?"触发时机":"Trigger",value:grp.trigger||"interval",items:[{id:"interval",label:isZh?"按时间间隔":"Interval"},{id:"videoEnd",label:isZh?"视频播完后":"Video End"}],onPick:id=>{grp.trigger=id,store.notify()}}),SliderRow({label:isZh?"组内间隔":"Group interval",min:ROTATION_INTERVAL_MIN,max:ROTATION_INTERVAL_MAX,step:1,unit:"m",numberEdit:!0,value:grp.interval??config.rotationMinutes,onChange:v=>{grp.interval=v},onCommit:v=>{grp.interval=v}}),(grp.wallpaperIds||[]).length?el("div",{className:"we-picker__seg we-picker__seg--chips"},grp.wallpaperIds.map(id=>el("button",{type:"button",className:"we-picker__chip",title:isZh?"点击移除":"Click to remove",onClick:()=>{grp.wallpaperIds=grp.wallpaperIds.filter(x=>x!==id),store.notify()}},`${byId.get(id)?.title||id.split(/[\\/]/).at(-1)} ×`))):el("div",{className:"we-picker__hint"},isZh?"尚未勾选壁纸；点击右上“从壁纸库勾选”。":"No wallpapers picked yet."),el("div",{className:"we-picker__row",style:{justifyContent:"flex-end"}},el("button",{type:"button",className:"we-picker__btn we-picker__btn--primary",onClick:()=>{let clean={id:grp.id||`rg_${Date.now().toString(36)}`,name:String(grp.name||"").trim()||(isZh?"新建列表":"New Playlist"),interval:Math.max(ROTATION_INTERVAL_MIN,Math.min(ROTATION_INTERVAL_MAX,Number(grp.interval)||30)),order:grp.order||"sequence",trigger:grp.trigger||"interval",wallpaperIds:[...grp.wallpaperIds||[]]},groups=[...config.rotationGroups||[]],idx=groups.findIndex(g=>g.id===clean.id);idx>=0?groups[idx]=clean:groups.push(clean),store.state.editingGroup=null,store.updateConfig({rotationGroups:groups,rotationGroupId:clean.id})}},isZh?"保存列表":"Save"),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{store.state.editingGroup=null,store.notify()}},t("cancelBtn"))))}function renderLibraryTab(store){if(store.state.pickerOpen)return renderPickerModal(store);let{config,weItems,scanning,busyAction}=store.state,t=store.getT(),isZh=store.isZh(),sel=config.weSelection,activeItem=sel?.id?weItems.find(i=>i.id===sel.id)||sel:weItems.find(i=>config.wallpaperSource&&i.mediaPath===config.wallpaperSource)||null,previewSrc=activeItem?.previewUrl||"",titleText=config.wallpaperEnabled?activeItem?.title||(config.wallpaperSource?config.wallpaperSource.split(/[\\/]/).at(-1):t("noWallpaperSelected")):t("noWallpaperSelected"),selProps=Array.isArray(sel?.properties)?sel.properties.filter(p=>!p.hidden):[],isPlaying=!!(config.wallpaperEnabled&&!config.wallpaperPaused),directionalTransitions=new Set(["push","wipe","bars"]),uploads=weItems.filter(isUploadItem),rotationGroups=config.rotationGroups||[],activeGroup=rotationGroups.find(g=>g.id===config.rotationGroupId)||rotationGroups[0]||null,urlInput=el("input",{type:"text",className:"we-picker__text",value:store.state.urlDraft||"",placeholder:isZh?"粘贴 https:// 图片或视频直链下载到本地库":"Paste https:// image/video URL to download",onInput:e=>{store.state.urlDraft=e.target.value}}),manualInput=el("input",{type:"text",className:"we-picker__text",value:config.wallpaperSource||"",placeholder:t("wallpaperSourcePlaceholder")});return el("div",{className:"we-tabpanel"},el("div",{className:"we-picker__current"},el("div",{className:`we-vinyl ${isPlaying?"we-vinyl--playing":""}`},el("div",{className:"we-vinyl__cover"},previewSrc?el("img",{src:previewSrc,alt:titleText}):el("div",{className:"we-vinyl__empty"},"♪")),el("div",{className:"we-vinyl__hole"})),el("div",{className:"we-picker__current-info"},el("div",{className:"we-picker__current-title",title:titleText},titleText),el("span",{className:"we-picker__current-meta"},getTypeSubtitle(config,t)),el("div",{className:"we-picker__row",style:{marginTop:"8px"}},el("button",{type:"button",className:"we-picker__btn we-picker__btn--primary",onClick:()=>{store.state.pickerDraft=!1,store.state.pickerOpen=!0,store.notify()}},t("chooseWallpaper")),selProps.length>0?el("button",{type:"button",className:`we-picker__btn ${store.state.propsOpen?"is-on":""}`,onClick:()=>{store.state.propsOpen=!store.state.propsOpen,store.notify()}},t("wallpaperPropsBtn")):null,el("button",{type:"button",className:"we-picker__btn",disabled:!config.wallpaperEnabled,onClick:()=>void store.updateConfig({wallpaperPaused:!config.wallpaperPaused})},config.wallpaperPaused?t("play"):t("pause")),el("button",{type:"button",className:`we-picker__btn ${config.wallpaperSound?"is-on":""}`,onClick:()=>{let nextSound=!config.wallpaperSound,patch={wallpaperSound:nextSound};nextSound&&Number(config.wallpaperVolume)===0&&(patch.wallpaperVolume=50),store.updateConfig(patch)}},config.wallpaperSound?t("audioOnBtn"):t("audioOffBtn")),el("button",{type:"button",className:"we-picker__btn",disabled:!weItems.length||busyAction==="next",onClick:async()=>{store.state.busyAction="next",store.notify();try{let res=await store.rpc("rotation-advance",{});res?.config&&(store.state.config=res.config)}finally{store.state.busyAction="",store.notify()}}},isZh?"下一张":"Next"),config.wallpaperEnabled||config.wallpaperSource?el("button",{type:"button",className:"we-picker__btn we-picker__btn--danger",onClick:()=>{store.state.armedConfirm="clear-wallpaper",store.notify()}},t("clear")):null,el("button",{type:"button",className:"we-picker__btn",disabled:scanning,onClick:()=>void store.rescanLibrary()},t(scanning?"refreshing":"refresh"))))),renderConfirmRow({armedToken:store.state.armedConfirm,token:"clear-wallpaper",question:isZh?"停止并清除当前壁纸？":"Clear active wallpaper?",confirmLabel:t("confirmBtn"),cancelLabel:t("cancelBtn"),danger:!0,onConfirm:()=>{store.state.armedConfirm="",store.state.propsOpen=!1,store.updateConfig({wallpaperEnabled:!1,wallpaperPaused:!1,wallpaperSource:"",weSelection:null})},onCancel:()=>{store.state.armedConfirm="",store.notify()}}),store.state.propsOpen?renderPropsEditor(store):null,el("div",{className:"we-picker__section"},sectionHead({title:isZh?"壁纸显示强度与护眼遮罩":"Wallpaper Visibility & Contrast Scrim"}),configSlider(store,"wallpaperOpacity",t("wallpaperOpacity"),{tooltip:t("wallpaperOpacityDesc")}),configSlider(store,"maskOcclusion",t("maskOcclusion"),{tooltip:t("maskOcclusionDesc")})),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"壁纸切换过场":"Switch Transition",resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("transition")})}),selectRow({label:t("wallpaperTransition"),value:config.wallpaperTransition||"cut",options:[{value:"cut",label:t("transitionCut")},{value:"fade",label:t("transitionFade")},{value:"push",label:t("transitionPush")},{value:"wipe",label:t("transitionWipe")},{value:"iris",label:t("transitionIris")},{value:"zoom",label:t("transitionZoom")},{value:"bars",label:t("transitionBars")}],onChange:v=>void store.updateConfig({wallpaperTransition:v})}),directionalTransitions.has(config.wallpaperTransition)?segRow({label:isZh?"过场方向":"Direction",value:config.wallpaperTransitionDir||"left",items:[{id:"left",label:t("dirLeft")},{id:"right",label:t("dirRight")},{id:"up",label:t("dirUp")},{id:"down",label:t("dirDown")}],onPick:id=>void store.updateConfig({wallpaperTransitionDir:id})}):null,config.wallpaperTransition&&config.wallpaperTransition!=="cut"?segRow({label:isZh?"过场速度":"Speed",value:config.wallpaperTransitionSpeed||"normal",items:[{id:"fast",label:t("speedFast")},{id:"normal",label:t("speedNormal")},{id:"slow",label:t("speedSlow")}],onPick:id=>void store.updateConfig({wallpaperTransitionSpeed:id})}):null),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"自动轮播":"Auto Rotation",resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("rotation")})}),el("div",{className:"we-picker__row"},el("select",{className:"we-picker__select",style:{flex:"1"},value:activeGroup?.id||"",onChange:e=>void store.updateConfig({rotationGroupId:e.target.value})},[el("option",{value:"",selected:!activeGroup},isZh?"全部未隐藏壁纸":"All visible wallpapers"),...rotationGroups.map(g=>el("option",{value:g.id,selected:g.id===activeGroup?.id},`${g.name} (${g.wallpaperIds.length})`))]),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{store.state.editingGroup={id:`rg_${Date.now().toString(36)}`,name:isZh?`轮播列表 ${rotationGroups.length+1}`:`Playlist ${rotationGroups.length+1}`,interval:config.rotationMinutes||30,order:"sequence",trigger:"interval",wallpaperIds:[]},store.notify()}},isZh?"新建":"New"),activeGroup?el("button",{type:"button",className:"we-picker__btn",onClick:()=>{store.state.editingGroup=structuredClone(activeGroup),store.notify()}},isZh?"编辑":"Edit"):null,activeGroup?el("button",{type:"button",className:"we-picker__btn we-picker__btn--danger",onClick:()=>{store.state.armedConfirm=`del-rot:${activeGroup.id}`,store.notify()}},isZh?"删除":"Delete"):null),activeGroup?renderConfirmRow({armedToken:store.state.armedConfirm,token:`del-rot:${activeGroup.id}`,question:isZh?`删除轮播列表 “${activeGroup.name}”？`:`Delete playlist "${activeGroup.name}"?`,confirmLabel:t("confirmBtn"),cancelLabel:t("cancelBtn"),danger:!0,onConfirm:()=>{let next=rotationGroups.filter(g=>g.id!==activeGroup.id);store.state.armedConfirm="",store.updateConfig({rotationGroups:next,rotationGroupId:next[0]?.id||""})},onCancel:()=>{store.state.armedConfirm="",store.notify()}}):null,renderRotationEditor(store),SliderRow({label:isZh?"图片轮播间隔":"Picture slide",min:0,max:300,step:5,unit:"s",defaultValue:0,numberEdit:!0,value:Number(config.pictureSlideSeconds)||0,onChange:v=>void store.updateConfig({pictureSlideSeconds:v},{defer:!0,rerender:!1}),onCommit:v=>void store.updateConfig({pictureSlideSeconds:v})}),switchRow({label:t("rotationEnabled"),hint:t("rotationHint"),checked:config.rotationEnabled,onChange:v=>void store.updateConfig({rotationEnabled:v})}),config.rotationEnabled?SliderRow({label:t("rotationInterval"),min:ROTATION_INTERVAL_MIN,max:ROTATION_INTERVAL_MAX,step:1,unit:"m",defaultValue:30,numberEdit:!0,value:Number(config.rotationMinutes)||30,onChange:v=>void store.updateConfig({rotationMinutes:v},{defer:!0,rerender:!1}),onCommit:v=>void store.updateConfig({rotationMinutes:v})}):null),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"自定义壁纸与导入":"Custom Wallpapers & Imports"}),el("div",{className:"we-picker__row"},el("button",{type:"button",className:"we-picker__btn",onClick:async()=>{let pick=await store.rpc("pick-files",{title:isZh?"选择本地图片或视频":"Import local image/video"});if(pick?.paths?.length){let res=await store.rpc("uploads-import",{paths:pick.paths});res?.items?.length&&(store.showToast(isZh?`已导入 ${res.items.length} 个素材`:`Imported ${res.items.length} file(s)`),await store.rescanLibrary())}}},isZh?"导入本地文件":"Import Local Media"),el("button",{type:"button",className:"we-picker__btn",disabled:busyAction==="bing",onClick:async()=>{store.state.busyAction="bing",store.notify();try{let res=await store.rpc("uploads-bing",{index:0});res?.ok&&res?.item?(await store.rescanLibrary(),await store.applyWallpaperItem(res.item)):store.showToast(res?.error||"Bing fetch failed","warn")}finally{store.state.busyAction="",store.notify()}}},isZh?"Bing 每日一图":"Bing Daily"),el("button",{type:"button",className:`we-picker__btn ${store.state.manualSourceOpen?"is-on":""}`,onClick:()=>{store.state.manualSourceOpen=!store.state.manualSourceOpen,store.notify()}},isZh?"手动路径/URL":"Manual Source")),el("div",{className:"we-picker__row"},urlInput,el("button",{type:"button",className:"we-picker__btn",disabled:busyAction==="url",onClick:async()=>{let url=urlInput.value.trim();if(url){store.state.busyAction="url",store.notify();try{let res=await store.rpc("uploads-url",{url});res?.ok&&res?.item?(store.state.urlDraft="",await store.rescanLibrary(),await store.applyWallpaperItem(res.item)):store.showToast(res?.error||"Download failed","warn")}finally{store.state.busyAction="",store.notify()}}}},isZh?"下载并应用":"Fetch URL")),store.state.manualSourceOpen?el("div",{className:"we-picker__editor"},el("div",{className:"we-picker__row"},manualInput,el("button",{type:"button",className:"we-picker__btn we-picker__btn--primary",onClick:()=>{let src=String(manualInput.value||"").trim();if(!src){store.updateConfig({wallpaperEnabled:!1,wallpaperSource:"",weSelection:null});return}let inferredType=/\.(mp4|webm|mov|mkv|avi)(?:$|\?)/i.test(src)?"video":/\.html?(?:$|\?)/i.test(src)?"web":"image";store.updateConfig({wallpaperEnabled:!0,wallpaperPaused:!1,wallpaperType:inferredType,wallpaperSource:src,weSelection:null})}},isZh?"直接应用":"Apply")),(config.weRoots||[]).length?el("div",{className:"we-picker__seg we-picker__seg--chips"},config.weRoots.map(root=>el("button",{type:"button",className:"we-picker__chip",title:isZh?"点击移除该自定义目录":"Remove custom root",onClick:async()=>{await store.updateConfig({weRoots:config.weRoots.filter(r=>r!==root)}),await store.rescanLibrary()}},`${root} ×`))):null):null,uploads.length?el("div",{className:"we-picker__uploads"},el("div",{className:"we-picker__hint"},isZh?`已导入素材（${uploads.length}）`:`Uploaded files (${uploads.length})`),el("div",{className:"we-picker__uploads-list"},uploads.map(item=>{let rmToken=`rm-up:${item.id}`;return el("div",{style:{display:"flex",flexDirection:"column",gap:"4px"}},el("div",{className:"we-picker__uploads-item"},el("span",{className:"we-picker__uploads-name",title:item.title},item.title),el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini",onClick:()=>void store.applyWallpaperItem(item)},t("weUse")),el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini we-picker__btn--danger",onClick:()=>{store.state.armedConfirm=rmToken,store.notify()}},isZh?"移除":"Remove")),renderConfirmRow({armedToken:store.state.armedConfirm,token:rmToken,question:isZh?`彻底删除已导入文件 “${item.title}”？`:`Delete uploaded file "${item.title}"?`,confirmLabel:t("confirmBtn"),cancelLabel:t("cancelBtn"),danger:!0,onConfirm:async()=>{store.state.armedConfirm="",await store.rpc("uploads-remove",{path:item.mediaPath||item.filePath||"",filePath:item.mediaPath||item.filePath||"",id:item.id}),await store.rescanLibrary()},onCancel:()=>{store.state.armedConfirm="",store.notify()}}))}))):null))}var COLOR_HEX_RE=/^#[0-9a-f]{6}$/i,TYPE_ROLE_LABELS={"markdown-h1":["一级标题 H1","Heading H1"],"markdown-h2":["二级标题 H2","Heading H2"],"markdown-h3":["三级标题 H3","Heading H3"],"markdown-h4":["四级标题 H4","Heading H4"],"markdown-base":["对话正文","Markdown Base"],"markdown-small":["小号文本","Markdown Small"],"markdown-code":["行内代码","Inline Code"],"markdown-code-block":["代码块","Code Block"],"markdown-table":["表格正文字体","Table Body"],"markdown-table-head":["表头字体","Table Head"],"xs-13":["常规 UI 13px","UI XS 13px"],"xxs-12":["辅助标签 12px","UI XXS 12px"]};function toggleSection(store,key){store.state.sectionsOpen[key]=!store.state.sectionsOpen[key],store.notify()}function pickFontSetValues(cfg){let out={};for(let k of FONT_SET_KEYS)out[k]=structuredClone(cfg[k]);return out}function cornerButtons(store,prefix,label,equalCorners){let cfg=store.state.config,isZh=store.isZh(),items=[{key:`${prefix}SquareTL`,id:"TL",label:isZh?"左上直角":"Square TL"},{key:`${prefix}SquareTR`,id:"TR",label:isZh?"右上直角":"Square TR"},{key:`${prefix}SquareBR`,id:"BR",label:isZh?"右下直角":"Square BR"},{key:`${prefix}SquareBL`,id:"BL",label:isZh?"左下直角":"Square BL"}];return segRow({label,chips:!equalCorners,equalCorners,syncActive:!0,items:items.map(it=>({id:it.id,label:it.label,active:!!cfg[it.key]})),onPick:id=>{let target=items.find(it=>it.id===id);if(target){let curVal=!!store.state.config?.[target.key];store.updateConfig({[target.key]:!curVal},{rerender:!1})}}})}function renderPresetsSection(store){let{config}=store.state,t=store.getT(),isZh=store.isZh(),open=store.state.sectionsOpen.glassPresets!==!1,userPresets=config.userPresets||[],allPresets=[...FACTORY_GLASS_PRESETS,...userPresets],importInput=el("input",{type:"file",accept:".json,application/json",style:{display:"none"},onChange:async e=>{let file=e.target.files?.[0];if(file)try{let parsed=JSON.parse(await file.text()),values=extractGlassPresetValues(parsed.values||parsed);if(!Object.keys(values).length)throw new Error("empty");if(parsed.name&&userPresets.length<8){let nextItem=sanitizeUserPresets([{id:`usr_${Date.now().toString(36)}`,name:String(parsed.name).slice(0,60),values}])[0],nextList=nextItem?[...userPresets,nextItem]:userPresets;await store.updateConfig({...values,userPresets:nextList,activePresetId:nextItem?.id||""})}else await store.updateConfig({...values,activePresetId:""});store.showToast(t("presetImported"))}catch{store.showToast(t("presetInvalid"),"warn")}finally{e.target.value=""}}});return el("div",{className:"we-picker__section"},sectionHead({title:isZh?"主题预设":"Theme Presets",open,onToggle:()=>toggleSection(store,"glassPresets")}),open?[el("div",{className:"we-picker__preset-grid"},FACTORY_GLASS_PRESETS.map(preset=>el("div",{className:`we-picker__preset-cell ${config.activePresetId===preset.id?"we-picker__preset-cell--active":""}`},el("button",{type:"button",className:"we-picker__btn",title:isZh?preset.nameZh:preset.nameEn,onClick:()=>void store.updateConfig({...structuredClone(preset.values),activePresetId:preset.id})},isZh?preset.nameZh:preset.nameEn))),userPresets.map(preset=>el("div",{className:`we-picker__preset-cell ${config.activePresetId===preset.id?"we-picker__preset-cell--active":""}`},el("button",{type:"button",className:"we-picker__btn",title:preset.name,onClick:()=>void store.updateConfig({...structuredClone(preset.values),activePresetId:preset.id})},preset.name),el("button",{type:"button",className:"we-picker__btn we-picker__preset-del",title:isZh?"删除预设":"Delete preset",onClick:()=>{store.state.armedConfirm=`del-preset:${preset.id}`,store.notify()}},"×"))),userPresets.length<8?el("div",{className:"we-picker__preset-cell we-picker__preset-cell--empty"},el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini",style:{border:"0"},onClick:()=>{store.state.presetSaveMode="save",store.state.presetDraftName=isZh?`我的预设 ${userPresets.length+1}`:`Preset ${userPresets.length+1}`,store.notify()}},isZh?`+ 槽位 (${userPresets.length}/8)`:`+ Slot (${userPresets.length}/8)`)):null),...userPresets.map(preset=>renderConfirmRow({armedToken:store.state.armedConfirm,token:`del-preset:${preset.id}`,question:isZh?`删除用户预设 “${preset.name}”？`:`Delete preset "${preset.name}"?`,confirmLabel:t("confirmBtn"),cancelLabel:t("cancelBtn"),danger:!0,onConfirm:()=>{let next=userPresets.filter(p=>p.id!==preset.id);store.state.armedConfirm="",store.updateConfig({userPresets:next,activePresetId:config.activePresetId===preset.id?"":config.activePresetId})},onCancel:()=>{store.state.armedConfirm="",store.notify()}})),el("div",{className:"we-picker__row"},importInput,el("button",{type:"button",className:"we-picker__btn",disabled:userPresets.length>=8,onClick:()=>{store.state.presetSaveMode=store.state.presetSaveMode==="save"?"":"save",store.state.presetDraftName=isZh?`自定义方案 ${userPresets.length+1}`:`Custom ${userPresets.length+1}`,store.notify()}},t("savePresetBtn")),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{store.state.presetSaveMode=store.state.presetSaveMode==="export"?"":"export",store.state.presetExportId=config.activePresetId||"current",store.notify()}},t("exportPreset")),el("button",{type:"button",className:"we-picker__btn",onClick:()=>importInput.click()},t("importPreset"))),store.state.presetSaveMode==="save"?el("div",{className:"we-picker__editor"},el("div",{className:"we-picker__row"},el("input",{type:"text",className:"we-picker__text",value:store.state.presetDraftName||"",placeholder:isZh?"输入预设名称…":"Preset name…",onInput:e=>{store.state.presetDraftName=e.target.value}}),el("button",{type:"button",className:"we-picker__btn we-picker__btn--primary",onClick:()=>{let id=`usr_${Date.now().toString(36)}`,name=String(store.state.presetDraftName||"").trim()||(isZh?`自定义 ${userPresets.length+1}`:`Custom ${userPresets.length+1}`),next=sanitizeUserPresets([...userPresets,{id,name,values:extractGlassPresetValues(config)}]);store.state.presetSaveMode="",store.updateConfig({userPresets:next,activePresetId:id})}},t("confirmBtn")),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{store.state.presetSaveMode="",store.notify()}},t("cancelBtn")))):null,store.state.presetSaveMode==="export"?el("div",{className:"we-picker__editor"},el("div",{className:"we-picker__row"},el("select",{className:"we-picker__select",style:{flex:"1"},value:store.state.presetExportId||"current",onChange:e=>{store.state.presetExportId=e.target.value,store.notify()}},[el("option",{value:"current",selected:store.state.presetExportId==="current"},isZh?"当前画面全部参数":"Current live glass config"),...allPresets.map(p=>el("option",{value:p.id,selected:store.state.presetExportId===p.id},p.name||(isZh?p.nameZh:p.nameEn)))]),el("button",{type:"button",className:"we-picker__btn we-picker__btn--primary",onClick:()=>{let picked=allPresets.find(p=>p.id===store.state.presetExportId),payload={name:picked?picked.name||picked.nameZh||picked.nameEn:"agy-skins-preset",values:picked?picked.values:extractGlassPresetValues(config)},blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob);el("a",{href:url,download:`${payload.name.replace(/[^\w\u4e00-\u9fa5-]+/g,"-")}.json`}).click(),setTimeout(()=>URL.revokeObjectURL(url),1e3),store.state.presetSaveMode="",store.showToast(t("presetExported"))}},isZh?"下载 JSON":"Download JSON"),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{store.state.presetSaveMode="",store.notify()}},t("cancelBtn")))):null]:null)}function renderGlassSection(store){let{config}=store.state,t=store.getT(),isZh=store.isZh(),open=store.state.sectionsOpen.glassUi!==!1,glassColor=config.glassColor||{light:"#ffffff",dark:"#0d1524"},withSurfaceCustom=(surface,patch,opts)=>{let nextMode={...store.state.config?.glassMode||config.glassMode||{},[surface]:"custom"};store.updateConfig({...patch,glassMode:nextMode,activePresetId:""},opts)},surfaceSlider=(surface,cfgKey,label)=>{let r=PARAM_RANGES[cfgKey];return SliderRow({label,min:r.min,max:r.max,step:1,unit:r.unit||"",value:config[cfgKey],defaultValue:DEFAULT_CONFIG[cfgKey],onChange:v=>withSurfaceCustom(surface,{[cfgKey]:v},{defer:!0,rerender:!1}),onCommit:v=>withSurfaceCustom(surface,{[cfgKey]:v},{defer:!1,rerender:!1})})},autoFollowBtn=(surface,cfgKey)=>{let isInherited=!config[cfgKey]&&(!surface||config.glassMode?.[surface]!=="custom");return el("button",{type:"button",className:`we-picker__swatch we-picker__swatch--auto ${isInherited?"we-picker__swatch--active":""}`,onClick:()=>{let nextMode={...store.state.config?.glassMode||config.glassMode||{}};surface&&(nextMode[surface]="inherit"),store.updateConfig({[cfgKey]:"",glassMode:nextMode,activePresetId:""},{rerender:!1})}},isZh?"跟随":"Auto")};return el("div",{className:"we-picker__section"},sectionHead({title:t("sectionGlass"),open,onToggle:()=>toggleSection(store,"glassUi"),resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("glass")})}),open?[switchRow({label:isZh?"启用液态玻璃 UI":"Enable Liquid Glass UI",hint:isZh?"开启后对顶栏、侧栏、输入卡、对话区与设置弹窗应用统一两段可读性玻璃。":"Unified two-stage readability glass across workbench & Settings.",checked:config.glassEnabled!==!1,onChange:v=>void store.updateConfig({glassEnabled:v,activePresetId:""},{rerender:!1})}),switchRow({label:isZh?"深浅色分别配置玻璃底色":"Separate light/dark glass tints",checked:config.glassDarkSeparate!==!1,onChange:v=>void store.updateConfig({glassDarkSeparate:v,activePresetId:""})}),config.glassDarkSeparate!==!1?[swatchRow({label:isZh?"浅色模式玻璃底色":"Light tint color",presets:GLASS_COLOR_PRESETS,value:glassColor.light,colorValue:glassColor.light,customTitle:t("customColorTitle"),onPick:(c,defer)=>void store.updateConfig({glassColor:{...store.state.config?.glassColor||glassColor,light:c},activePresetId:""},{defer,rerender:!1})}),swatchRow({label:isZh?"深色模式玻璃底色":"Dark tint color",presets:GLASS_COLOR_PRESETS,value:glassColor.dark,colorValue:glassColor.dark,customTitle:t("customColorTitle"),onPick:(c,defer)=>void store.updateConfig({glassColor:{...store.state.config?.glassColor||glassColor,dark:c},activePresetId:""},{defer,rerender:!1})})]:swatchRow({label:isZh?"玻璃底色":"Glass tint color",presets:GLASS_COLOR_PRESETS,value:glassColor.light,colorValue:glassColor.light,customTitle:t("customColorTitle"),onPick:(c,defer)=>void store.updateConfig({glassColor:{light:c,dark:c},activePresetId:""},{defer,rerender:!1})}),configSlider(store,"panelGlass",t("panelGlass")),configSlider(store,"surfaceFrost",t("surfaceFrost")),configSlider(store,"settingsMaskStrength",isZh?"设置背板遮罩强度":"Settings backdrop scrim"),configSlider(store,"glassSaturation",t("glassSaturation")),configSlider(store,"glassFidelity",isZh?"玻璃色彩保真度":"Surface color fidelity"),segRow({label:isZh?"思考过程块外观":"Thinking Block",hint:isZh?"三档独立控制，避免长文思考卡片过透或生硬白框。":"Three-mode glass/off/native style for reasoning blocks.",value:config.thinkingMode||"glass",syncActive:!0,items:[{id:"off",label:isZh?"关":"Off"},{id:"glass",label:isZh?"液态玻璃":"Liquid Glass"},{id:"native",label:isZh?"原生":"Native"}],onPick:id=>void store.updateConfig({thinkingMode:id,activePresetId:""},{rerender:!1})}),switchRow({label:isZh?"左侧边栏液态玻璃":"Left sidebar glass",checked:config.leftSidebarGlass!==!1,onChange:v=>void store.updateConfig({leftSidebarGlass:v,activePresetId:""},{rerender:!1})}),switchRow({label:isZh?"顶部标题栏液态玻璃":"Titlebar glass",checked:!!config.titlebarGlass,onChange:v=>void store.updateConfig({titlebarGlass:v,activePresetId:""},{rerender:!1})}),switchRow({label:isZh?"辅助/右侧栏液态玻璃":"Aux sidebar glass",checked:config.sidebarGlass!==!1,onChange:v=>void store.updateConfig({sidebarGlass:v,activePresetId:""},{rerender:!1})}),switchRow({label:isZh?"全透侧栏模式":"Full-clear sidebar",hint:isZh?"移除侧栏毛玻璃雾化层，使左侧导航直通壁纸层。":"Removes frost layer so sidebar sits straight over wallpaper.",checked:!!config.sidebarFullClear,onChange:v=>void store.updateConfig({sidebarFullClear:v,activePresetId:""},{rerender:!1})}),switchRow({label:isZh?"浮层保留底层可读衬底":"Floater readable base",checked:config.floaterSolidBase!==!1,onChange:v=>void store.updateConfig({floaterSolidBase:v,activePresetId:""},{rerender:!1})}),el("div",{className:"we-picker__row"},el("button",{type:"button",className:`we-picker__btn ${store.state.showGlassDetail?"is-on":""}`,onClick:()=>{store.state.showGlassDetail=!store.state.showGlassDetail,store.notify()}},store.state.showGlassDetail?isZh?"收起按面细节调节 ▴":"Hide Per-Surface Details ▴":isZh?"展开详细按面调节 ▾":"Per-Surface Glass Details ▾")),store.state.showGlassDetail?el("div",{className:"we-picker__editor"},configSlider(store,"composerFrost",t("composerFrost")),configSlider(store,"bubbleOpacity",t("bubbleOpacity")),surfaceSlider("conversation","chatGlassFidelity",isZh?"对话区色彩保真度":"Chat fidelity"),swatchRow({label:isZh?"对话区独立底色":"Conversation tint",presets:GLASS_COLOR_PRESETS,value:config.conversationColor,colorValue:config.conversationColor||glassColor.light,autoBtn:autoFollowBtn("conversation","conversationColor"),customTitle:t("customColorTitle"),onPick:(c,defer)=>withSurfaceCustom("conversation",{conversationColor:c},{defer,rerender:!1})}),surfaceSlider("leftSidebar","leftSidebarTransparency",isZh?"左侧栏透明度":"Left sidebar transparency"),surfaceSlider("leftSidebar","leftSidebarBlur",isZh?"左侧栏模糊":"Left sidebar blur"),surfaceSlider("titlebar","titlebarTransparency",isZh?"标题栏透明度":"Titlebar transparency"),surfaceSlider("titlebar","titlebarBlur",isZh?"标题栏模糊":"Titlebar blur"),switchRow({label:isZh?"辅助侧栏跟随全局参数":"Aux sidebar follows global glass",checked:config.sidebarFollowGlobal!==!1,onChange:v=>void store.updateConfig({sidebarFollowGlobal:v},{rerender:!1})}),SliderRow({label:isZh?"辅助侧栏透明度":"Aux sidebar transparency",min:PARAM_RANGES.sidebarAlpha.min,max:PARAM_RANGES.sidebarAlpha.max,step:1,unit:PARAM_RANGES.sidebarAlpha.unit||"%",value:config.sidebarAlpha,defaultValue:DEFAULT_CONFIG.sidebarAlpha,onChange:v=>void store.updateConfig({sidebarAlpha:v,sidebarFollowGlobal:!1,activePresetId:""},{defer:!0,rerender:!1}),onCommit:v=>{let followChanged=store.state.config?.sidebarFollowGlobal!==!1;store.updateConfig({sidebarAlpha:v,sidebarFollowGlobal:!1,activePresetId:""},{defer:!1,rerender:followChanged})}}),SliderRow({label:isZh?"辅助侧栏模糊":"Aux sidebar blur",min:PARAM_RANGES.sidebarBlur.min,max:PARAM_RANGES.sidebarBlur.max,step:1,unit:PARAM_RANGES.sidebarBlur.unit||"px",value:config.sidebarBlur,defaultValue:DEFAULT_CONFIG.sidebarBlur,onChange:v=>void store.updateConfig({sidebarBlur:v,sidebarFollowGlobal:!1,activePresetId:""},{defer:!0,rerender:!1}),onCommit:v=>{let followChanged=store.state.config?.sidebarFollowGlobal!==!1;store.updateConfig({sidebarBlur:v,sidebarFollowGlobal:!1,activePresetId:""},{defer:!1,rerender:followChanged})}}),swatchRow({label:isZh?"辅助侧栏底色":"Aux sidebar tint",presets:GLASS_COLOR_PRESETS,value:config.sidebarColor,colorValue:config.sidebarColor||glassColor.light,customTitle:t("customColorTitle"),onPick:(c,defer)=>{let followChanged=!defer&&store.state.config?.sidebarFollowGlobal!==!1;store.updateConfig({sidebarColor:c,sidebarFollowGlobal:!1,activePresetId:""},{defer,rerender:followChanged})}}),configSlider(store,"sidebarContentAlpha",isZh?"侧栏列表项底色浓度":"Sidebar row density"),swatchRow({label:isZh?"侧栏列表项底色":"Sidebar row tint",presets:GLASS_COLOR_PRESETS,value:config.sidebarContentColor,colorValue:config.sidebarContentColor||glassColor.light,autoBtn:autoFollowBtn("sidebarContent","sidebarContentColor"),customTitle:t("customColorTitle"),onPick:(c,defer)=>withSurfaceCustom("sidebarContent",{sidebarContentColor:c},{defer,rerender:!1})}),surfaceSlider("settingsWindow","settingsWindowTransparency",isZh?"设置弹窗透明度":"Settings transparency"),surfaceSlider("settingsWindow","settingsWindowBlur",isZh?"设置弹窗模糊":"Settings blur"),swatchRow({label:isZh?"设置弹窗底色":"Settings window tint",presets:GLASS_COLOR_PRESETS,value:config.settingsWindowColor,colorValue:config.settingsWindowColor||glassColor.light,autoBtn:autoFollowBtn("settingsWindow","settingsWindowColor"),customTitle:t("customColorTitle"),onPick:(c,defer)=>withSurfaceCustom("settingsWindow",{settingsWindowColor:c},{defer,rerender:!1})})):null]:null)}function renderFontSection(store){let{config,systemFonts,fontsLoaded,fontsLoading}=store.state,t=store.getT(),isZh=store.isZh(),open=store.state.sectionsOpen.font===!0;open&&!fontsLoaded&&!fontsLoading&&(store.state.fontsLoading=!0,store.rpc("fonts-list",{refresh:!1}).then(res=>{Array.isArray(res?.fonts)&&(store.state.systemFonts=res.fonts,store.state.fontsLoaded=!0),store.state.fontsLoading=!1,store.notify()}).catch(()=>{store.state.fontsLoading=!1}));let fontSets=config.fontSets||[],activeSet=fontSets.find(s=>s.id===config.fontSetId)||null,fontOpts=[{value:"",label:t("fontFamilyPlaceholder")},...systemFonts.map(f=>({value:f,label:f}))];config.globalFamily&&!systemFonts.includes(config.globalFamily)&&fontOpts.splice(1,0,{value:config.globalFamily,label:config.globalFamily});let updateThemeRoleColor=(role,mode,hexVal)=>{let next=structuredClone(config.themeColors||{}),cur=next[role]||{};next[role]={light:cur.light||"#111827",dark:cur.dark||"#f8fafc",[mode]:hexVal},store.updateConfig({themeColors:next})},updateRoleType=(field,role,val)=>{let next={...config[field]||{}};val===""||val===null||val===void 0?delete next[role]:next[role]=val,store.updateConfig({[field]:next})},updateCompFont=(id,patch)=>{let next=structuredClone(config.componentFonts||{});next[id]={...next[id]||{},...patch},store.updateConfig({componentFonts:next})},rolesToRender=store.state.fontOnlyModified?TYPE_ROLE_IDS.filter(r=>config.themeSize?.[r]||config.themeWeight?.[r]||config.themeFamily?.[r]):TYPE_ROLE_IDS;return el("div",{className:"we-picker__section"},sectionHead({title:t("sectionTypography"),open,onToggle:()=>toggleSection(store,"font"),resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("font")})}),open?[switchRow({label:t("fontCustom"),checked:!!config.fontCustom,onChange:v=>void store.updateConfig({fontCustom:v})}),el("div",{className:"we-picker__row"},el("select",{className:"we-picker__select",style:{flex:"1"},value:config.fontSetId||"",onChange:e=>{let found=fontSets.find(s=>s.id===e.target.value);found?store.updateConfig({fontSetId:found.id,...structuredClone(found.values)}):store.updateConfig({fontSetId:""})}},[el("option",{value:"",selected:!config.fontSetId},isZh?"未命名草稿字体集":"Draft / Unsaved Set"),...fontSets.map(s=>el("option",{value:s.id,selected:s.id===config.fontSetId},s.name))]),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{let id=`fs_${Date.now().toString(36)}`,next=[...fontSets,{id,name:isZh?`字体集 ${fontSets.length+1}`:`Font Set ${fontSets.length+1}`,values:pickFontSetValues(config)}];store.updateConfig({fontSets:next,fontSetId:id})}},isZh?"新建字体集":"Save New"),activeSet?el("button",{type:"button",className:"we-picker__btn",onClick:()=>{let next=fontSets.map(s=>s.id===activeSet.id?{...s,values:pickFontSetValues(config)}:s);store.updateConfig({fontSets:next}),store.showToast(isZh?"已更新字体集":"Font set updated")}},isZh?"覆盖保存":"Overwrite"):null,activeSet?el("button",{type:"button",className:"we-picker__btn we-picker__btn--danger",onClick:()=>{let next=fontSets.filter(s=>s.id!==activeSet.id);store.updateConfig({fontSets:next,fontSetId:next[0]?.id||""})}},isZh?"删除":"Delete"):null),el("div",{className:"we-picker__ctl"},selectRow({label:t("fontFamily"),value:config.globalFamily||"",options:fontOpts,onChange:v=>void store.updateConfig({globalFamily:v})}),el("button",{type:"button",className:"we-picker__btn",disabled:fontsLoading,onClick:async()=>{store.state.fontsLoading=!0,store.notify();try{let res=await store.rpc("fonts-list",{refresh:!0});Array.isArray(res?.fonts)&&(store.state.systemFonts=res.fonts,store.state.fontsLoaded=!0,store.showToast(isZh?`已扫描 ${res.fonts.length} 个本机字体`:`Scanned ${res.fonts.length} system fonts`))}finally{store.state.fontsLoading=!1,store.notify()}}},t(fontsLoading?"fontScanning":"scanFonts"))),selectRow({label:isZh?"终端代码块字体":"Terminal font family",value:config.componentFonts?.terminal?.family||"",options:fontOpts.map(o=>o.value?o:{value:"",label:isZh?"继承全局字体":"Inherit global"}),onChange:v=>updateCompFont("terminal",{family:v})}),switchRow({label:isZh?"深浅色分别设定文字颜色":"Separate light/dark text role colors",checked:!!config.themeDarkSeparate,onChange:v=>void store.updateConfig({themeDarkSeparate:v})}),...THEME_COLOR_ROLE_IDS.map(role=>{let pair=config.themeColors?.[role]||{};return el("div",{className:"we-picker__ctl"},el("span",{className:"we-picker__ctl-label"},`text.${role}`),el("div",{className:"we-picker__ctl-side"},el("span",{className:"we-picker__hint"},"L"),el("label",{className:"we-picker__swatch-custom"},el("input",{type:"color",value:pair.light||"#111827",onInput:e=>updateThemeRoleColor(role,"light",e.target.value)})),config.themeDarkSeparate?[el("span",{className:"we-picker__hint"},"D"),el("label",{className:"we-picker__swatch-custom"},el("input",{type:"color",value:pair.dark||"#f8fafc",onInput:e=>updateThemeRoleColor(role,"dark",e.target.value)}))]:null))}),switchRow({label:isZh?"仅显示已修改排版角色":"Only show modified roles",checked:store.state.fontOnlyModified,onChange:v=>{store.state.fontOnlyModified=v,store.notify()}}),el("table",{className:"we-picker__font-table"},el("thead",null,el("tr",null,el("th",null,isZh?"排版角色":"Role"),el("th",null,isZh?"字号(px)":"Size"),el("th",null,isZh?"字重":"Weight"),el("th",null,isZh?"字体覆盖":"Family"))),el("tbody",null,rolesToRender.map(role=>{let labelPair=TYPE_ROLE_LABELS[role]||[role,role];return el("tr",null,el("td",{style:{fontSize:"12px"}},isZh?labelPair[0]:labelPair[1]),el("td",null,el("input",{type:"number",className:"we-picker__text",style:{width:"58px",height:"26px",padding:"0 6px"},min:"8",max:"48",placeholder:"auto",value:config.themeSize?.[role]?String(config.themeSize[role]):"",onChange:e=>updateRoleType("themeSize",role,e.target.value?Number(e.target.value):"")})),el("td",null,el("input",{type:"number",className:"we-picker__text",style:{width:"64px",height:"26px",padding:"0 6px"},min:"100",max:"900",step:"100",placeholder:"auto",value:config.themeWeight?.[role]?String(config.themeWeight[role]):"",onChange:e=>updateRoleType("themeWeight",role,e.target.value?Number(e.target.value):"")})),el("td",null,el("select",{className:"we-picker__select",style:{height:"26px",maxWidth:"140px"},value:config.themeFamily?.[role]||"",onChange:e=>updateRoleType("themeFamily",role,e.target.value)},fontOpts.map(o=>el("option",{value:o.value,selected:o.value===(config.themeFamily?.[role]||"")},o.label)))))}))),el("div",{className:"we-picker__hint",style:{marginTop:"4px"}},isZh?"组件级覆盖":"Component Overrides"),el("table",{className:"we-picker__font-table"},el("thead",null,el("tr",null,el("th",null,isZh?"组件":"Component"),el("th",null,isZh?"字号":"Size"),el("th",null,isZh?"字重":"Weight"),el("th",null,isZh?"字体":"Family"))),el("tbody",null,COMPONENT_FONT_TARGETS.map(target=>{let cur=config.componentFonts?.[target.id]||{};return el("tr",null,el("td",{style:{fontSize:"12px"}},isZh?target.label:target.labelEn),el("td",null,el("input",{type:"number",className:"we-picker__text",style:{width:"58px",height:"26px",padding:"0 6px"},min:"8",max:"48",placeholder:"auto",value:cur.size?String(cur.size):"",onChange:e=>updateCompFont(target.id,{size:e.target.value?Number(e.target.value):""})})),el("td",null,el("input",{type:"number",className:"we-picker__text",style:{width:"64px",height:"26px",padding:"0 6px"},min:"100",max:"900",step:"100",placeholder:"auto",value:cur.weight?String(cur.weight):"",onChange:e=>updateCompFont(target.id,{weight:e.target.value?Number(e.target.value):""})})),el("td",null,el("select",{className:"we-picker__select",style:{height:"26px",maxWidth:"140px"},value:cur.family||"",onChange:e=>updateCompFont(target.id,{family:e.target.value})},fontOpts.map(o=>el("option",{value:o.value,selected:o.value===(cur.family||"")},o.label)))))})))]:null)}function renderAppearanceTab(store){let{config,embed}=store.state,t=store.getT(),isZh=store.isZh(),equalCorners=embed!=="aux",radiusItems=[{id:"native",label:isZh?"跟随原生":"Native"},{id:"6",label:"6px"},{id:"12",label:"12px"},{id:"20",label:"20px"}],autoColorBtn=(cfgKey,autoText)=>el("button",{type:"button",className:`we-picker__swatch we-picker__swatch--auto ${config[cfgKey]?"":"we-picker__swatch--active"}`,onClick:()=>void store.updateConfig({[cfgKey]:""},{rerender:!1})},autoText),uiElements=[{key:"uiColorSend",label:isZh?"发送按钮与主 CTA":"Send & CTA button"},{key:"uiColorLink",label:isZh?"链接文字":"Link text"},{key:"uiColorFileIcon",label:isZh?"文件图标与引用芯片":"File icons & chips"},{key:"uiColorTab",label:isZh?"标签栏激活指示线":"Active tab indicator"},{key:"uiColorDeepDiving",label:isZh?"深度思考脉冲高亮":"Thinking / Highlight accent"}];return el("div",{className:"we-tabpanel"},renderPresetsSection(store),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"主题跟随":"Theme Follow",resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("theme")})}),switchRow({label:isZh?"从当前壁纸自动取色作为强调色":"Extract accent color from wallpaper",checked:!!config.themeFollow,onChange:v=>void store.updateConfig({themeFollow:v},{rerender:!1})})),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"细节":"Details",open:store.state.sectionsOpen.detail!==!1,onToggle:()=>toggleSection(store,"detail"),resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("detail")})}),store.state.sectionsOpen.detail!==!1?[configSlider(store,"glassBorder",t("glassBorder")),switchRow({label:t("glassHighlight"),checked:config.glassHighlight!==!1,onChange:v=>void store.updateConfig({glassHighlight:v,activePresetId:""},{rerender:!1})})]:null),renderGlassSection(store),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"侧边栏圆角":"Sidebar Corners",open:store.state.sectionsOpen.corners!==!1,onToggle:()=>toggleSection(store,"corners"),resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("corners")})}),store.state.sectionsOpen.corners!==!1?[segRow({label:isZh?"左侧边栏统一圆角":"Left sidebar radius",value:config.leftSidebarCornerRadius||"native",syncActive:!0,items:radiusItems,onPick:id=>void store.updateConfig({leftSidebarCornerRadius:id,activePresetId:""},{rerender:!1})}),cornerButtons(store,"leftSidebar",isZh?"左侧边栏单独改直角":"Left sidebar square corners",equalCorners),segRow({label:isZh?"右侧栏统一圆角":"Right sidebar radius",value:config.rightSidebarCornerRadius||"native",syncActive:!0,items:radiusItems,onPick:id=>void store.updateConfig({rightSidebarCornerRadius:id,activePresetId:""},{rerender:!1})}),cornerButtons(store,"rightSidebar",isZh?"右侧栏单独改直角":"Right sidebar square corners",equalCorners)]:null),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"全局 UI 配色":"Global UI Colors",open:store.state.sectionsOpen.uiColor===!0,onToggle:()=>toggleSection(store,"uiColor"),resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("uiColor")})}),store.state.sectionsOpen.uiColor===!0?[swatchRow({label:isZh?"全局强调色 (Accent)":"Global accent color",disabled:!!config.uiColorCustom,presets:ACCENT_PRESETS,value:config.accent||"#4f8cff",colorValue:COLOR_HEX_RE.test(config.accent||"")?config.accent:"#4f8cff",customTitle:t("customColorTitle"),onPick:(c,defer)=>void store.updateConfig({accent:c},{defer,rerender:!1})}),switchRow({label:isZh?"分元素自定义界面配色":"Customize per-element colors",checked:!!config.uiColorCustom,onChange:v=>void store.updateConfig({uiColorCustom:v})}),...uiElements.map(item=>swatchRow({label:item.label,disabled:!config.uiColorCustom,presets:ACCENT_PRESETS,value:config[item.key],colorValue:COLOR_HEX_RE.test(config[item.key]||"")?config[item.key]:config.accent||"#4f8cff",autoBtn:autoColorBtn(item.key,isZh?"跟随":"Auto"),customTitle:t("customColorTitle"),onPick:(c,defer)=>void store.updateConfig({[item.key]:c,uiColorCustom:!0},{defer,rerender:!1})})),swatchRow({label:t("caretColor"),presets:CARET_COLOR_PRESETS,value:config.caretColor,colorValue:COLOR_HEX_RE.test(config.caretColor||"")?config.caretColor:"#4f8cff",autoBtn:autoColorBtn("caretColor",isZh?"自动":"Auto"),customTitle:t("customColorTitle"),onPick:(c,defer)=>void store.updateConfig({caretColor:c},{defer,rerender:!1})})]:null),renderFontSection(store))}function renderPlaybackTab(store){let{config}=store.state,t=store.getT(),isZh=store.isZh();return config.wallpaperEnabled?el("div",{className:"we-tabpanel"},el("div",{className:"we-picker__section"},sectionHead({title:isZh?"画面与构图":"Picture & Framing",resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("effectsPicture")})}),segRow({label:t("wallpaperFit"),value:config.wallpaperFit||"cover",syncActive:!0,items:[{id:"cover",label:isZh?"铺满":"Cover"},{id:"contain",label:isZh?"适应":"Contain"},{id:"fill",label:isZh?"拉伸":"Fill"},{id:"center",label:isZh?"居中":"Center"}],onPick:id=>void store.updateConfig({wallpaperFit:id},{rerender:!1})}),configSlider(store,"wallpaperBlur",t("wallpaperBlur")),configSlider(store,"maskOcclusion",t("maskOcclusion")),configSlider(store,"wallpaperOpacity",t("wallpaperOpacity")),configSlider(store,"backgroundBrightness",isZh?"亮度":"Brightness"),configSlider(store,"backgroundContrast",isZh?"对比度":"Contrast"),configSlider(store,"backgroundSaturate",isZh?"饱和度":"Saturation"),switchRow({label:isZh?"水平镜像翻转":"Horizontal flip",checked:!!config.wallpaperFlip,onChange:v=>void store.updateConfig({wallpaperFlip:v},{rerender:!1})}),configSlider(store,"layerPositionX",isZh?"水平构图偏移":"Horizontal position"),configSlider(store,"layerPositionY",isZh?"垂直构图偏移":"Vertical position"),configSlider(store,"layerScale",isZh?"画面缩放":"Layer scale")),el("div",{className:"we-picker__section"},sectionHead({title:t("sectionPlayback"),resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("effectsLive")})}),segRow({label:t("wallpaperMode"),value:config.wallpaperMode||"live",syncActive:!0,items:[{id:"live",label:t("wallpaperModeLive")},{id:"frame",label:t("wallpaperModeFrame")}],onPick:id=>void store.updateConfig({wallpaperMode:id},{rerender:!1})}),segRow({label:t("videoPlaybackRate"),value:String(config.videoPlaybackRate??1),syncActive:!0,items:[{id:"0.5",label:"0.5×"},{id:"1",label:"1×"},{id:"1.5",label:"1.5×"},{id:"2",label:"2×"}],onPick:id=>void store.updateConfig({videoPlaybackRate:Number(id)},{rerender:!1})}),switchRow({label:t("sceneLive"),hint:t("sceneLiveDesc"),checked:config.sceneLive!==!1,onChange:v=>void store.updateConfig({sceneLive:v},{rerender:!1})}),segRow({label:t("sceneLiveFps"),value:String(config.sceneLiveFps??30),syncActive:!0,items:[{id:"15",label:"15 FPS"},{id:"30",label:"30 FPS"},{id:"60",label:"60 FPS"}],onPick:id=>void store.updateConfig({sceneLiveFps:Number(id)},{rerender:!1})}),switchRow({label:t("sceneAutoQuality"),hint:t("sceneAutoQualityDesc"),checked:config.sceneAutoQuality!==!1,onChange:v=>void store.updateConfig({sceneAutoQuality:v},{rerender:!1})}),segRow({label:t("sceneRenderDpr"),value:String(config.sceneRenderDpr??0),syncActive:!0,items:[{id:"0",label:t("sceneRenderDprAuto")},{id:"1",label:"1×"},{id:"1.5",label:"1.5×"},{id:"2",label:"2×"}],onPick:id=>void store.updateConfig({sceneRenderDpr:Number(id)},{rerender:!1})}),segRow({label:t("sceneVideoTexScale"),value:String(config.sceneVideoTexScale??0),syncActive:!0,items:[{id:"0",label:t("sceneVideoTexScaleAuto")},{id:"0.5",label:t("sceneVideoTexScaleHalf")},{id:"1",label:t("sceneVideoTexScaleFull")}],onPick:id=>void store.updateConfig({sceneVideoTexScale:Number(id)},{rerender:!1})}),segRow({label:isZh?"实时壁纸延迟激活":"Live boot delay",value:String(config.liveBootDelay??3),syncActive:!0,items:[{id:"0",label:"0s"},{id:"1",label:"1s"},{id:"3",label:"3s"},{id:"5",label:"5s"}],onPick:id=>void store.updateConfig({liveBootDelay:Number(id)},{rerender:!1})}))):el("div",{className:"we-tabpanel"},el("div",{className:"we-picker__empty"},el("div",{className:"we-picker__empty-title"},t("selectWallpaperFirst")),el("div",{className:"we-picker__hint"},isZh?"启用壁纸后即可在这里微调画面适配、模糊、暗化遮罩与实时渲染帧率。":"Select or enable a wallpaper to adjust framing, blur, dimming and live render quality."),el("button",{type:"button",className:"we-picker__btn we-picker__btn--primary",onClick:()=>{store.state.tab="library",store.state.pickerOpen=!0,store.state.pickerDraft=!1,store.notify()}},t("chooseWallpaper"))))}function renderAudioTab(store){let{config}=store.state,t=store.getT(),isZh=store.isZh();return el("div",{className:"we-tabpanel"},el("div",{className:"we-picker__section"},sectionHead({title:isZh?"壁纸声音控制":"Wallpaper Audio",resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("audio")})}),switchRow({label:t("wallpaperSound"),hint:isZh?"视频、网页及内含音轨的 Scene 壁纸声音输出。":"Play embedded audio tracks for Video, Web and Scene wallpapers.",checked:!!config.wallpaperSound,onChange:v=>{let patch={wallpaperSound:v};v&&Number(config.wallpaperVolume)===0&&(patch.wallpaperVolume=50),store.updateConfig(patch)}}),configSlider(store,"wallpaperVolume",t("wallpaperVolume"))))}function renderSystemTab(store){let{config,cdp,diagnostics,busyAction}=store.state,t=store.getT(),isZh=store.isZh();return el("div",{className:"we-tabpanel"},el("div",{className:"we-picker__section"},sectionHead({title:t("sectionSystem"),resetBtn:moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("system")})}),segRow({label:isZh?"壁纸库卡片排布":"Library card style",value:config.pickerLayout||"fixed",syncActive:!0,items:[{id:"fixed",label:isZh?"常规网格":"Fixed Grid"},{id:"classic",label:isZh?"CD 架叠放":"CD Rack"}],onPick:id=>void store.updateConfig({pickerLayout:id},{rerender:!1})}),selectRow({label:isZh?"界面显示语言":"Display language",hint:isZh?"默认跟随 Antigravity 当前界面语言自动切换（包含设置侧边栏、面板与右键菜单）。":"Follows Antigravity UI language automatically (Settings sidebar, panel and context menu).",value:config.uiLanguage||"auto",options:[{value:"auto",label:isZh?"跟随 Antigravity 界面语言（推荐）":"Follow Antigravity UI (Recommended)"},{value:"zh",label:"简体中文"},{value:"en",label:"English"}],onChange:v=>void store.updateConfig({uiLanguage:v})})),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"Antigravity 原生集成与连接诊断":"Antigravity Integration & CDP Health"}),switchRow({label:t("browserHoleCutout"),hint:t("browserHoleCutoutDesc"),checked:config.browserHoleCutout!==!1,onChange:v=>void store.updateConfig({browserHoleCutout:v},{rerender:!1})}),switchRow({label:t("studioShortcut"),hint:t("studioShortcutDesc"),checked:config.studioShortcut!==!1,onChange:v=>void store.updateConfig({studioShortcut:v},{rerender:!1})}),el("div",{className:"we-picker__ctl"},el("div",{className:"we-picker__ctl-text"},el("span",{className:"we-picker__ctl-label"},t("cdpHealthTitle")),el("span",{className:"we-picker__ctl-hint"},cdp?.state==="connected"||Number(cdp?.targets)>0?`${t("cdpStatusOk")} (CDP :${cdp.port||"?"})`:t("cdpStatusMissing"))),el("button",{type:"button",className:"we-picker__btn",disabled:busyAction==="cdp-fix",onClick:async()=>{store.state.busyAction="cdp-fix",store.notify();try{let res=await store.rpc("fix-cdp-shortcut",{});res?.updated>0?store.showToast(isZh?`已更新 ${res.updated} 个快捷方式，下次重启生效`:`Updated ${res.updated} shortcut(s)`):store.showToast(isZh?"桌面与开始菜单快捷方式均已包含调试参数":"Shortcuts already configured");let fresh=await store.rpc("get-state");fresh?.cdp&&(store.state.cdp=fresh.cdp)}finally{store.state.busyAction="",store.notify()}}},t("cdpFixShortcuts")))),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"电源与启停策略":"Power & Startup Policy"}),switchRow({label:t("pauseOnHidden"),checked:config.pauseOnHidden!==!1,onChange:v=>void store.updateConfig({pauseOnHidden:v},{rerender:!1})}),switchRow({label:t("pauseOnBlur"),checked:!!config.pauseOnBlur,onChange:v=>void store.updateConfig({pauseOnBlur:v},{rerender:!1})}),switchRow({label:t("pauseOnBattery"),checked:!!config.pauseOnBattery,onChange:v=>void store.updateConfig({pauseOnBattery:v},{rerender:!1})}),switchRow({label:t("startPaused"),hint:isZh?"开启后每次冷启动时默认暂停动态渲染，按需再播放。":"Start wallpaper paused after each cold launch.",checked:!!config.startPaused,onChange:v=>void store.updateConfig({startPaused:v},{rerender:!1})})),el("div",{className:"we-picker__section"},sectionHead({title:isZh?"维护与恢复出厂":"Maintenance & Reset"}),el("div",{className:"we-picker__row"},el("button",{type:"button",className:"we-picker__btn",disabled:busyAction==="diag",onClick:async()=>{store.state.busyAction="diag",store.notify();try{store.state.diagnostics=await store.rpc("diagnostics",{})}finally{store.state.busyAction="",store.notify()}}},isZh?"查看实时诊断":"Run Diagnostics"),el("button",{type:"button",className:"we-picker__btn",disabled:busyAction==="cache",onClick:async()=>{store.state.busyAction="cache",store.notify();try{await store.rpc("cache-clear",{}),store.showToast(isZh?"已清理壁纸缓存并准备重新扫描":"Cache cleared"),await store.rescanLibrary()}finally{store.state.busyAction="",store.notify()}}},isZh?"清理预览缓存":"Clear Preview Cache"),el("button",{type:"button",className:"we-picker__btn we-picker__btn--danger",onClick:()=>{store.state.armedConfirm="reset-all",store.notify()}},t("resetAll"))),renderConfirmRow({armedToken:store.state.armedConfirm,token:"reset-all",question:t("resetAllConfirm"),confirmLabel:t("confirmBtn"),cancelLabel:t("cancelBtn"),danger:!0,onConfirm:()=>{let patch=structuredClone(DEFAULT_CONFIG);patch.weRoots=[...config.weRoots||[]],store.state.armedConfirm="",store.updateConfig(patch),store.showToast(isZh?"已恢复全部默认设置":"All settings restored to defaults")},onCancel:()=>{store.state.armedConfirm="",store.notify()}}),diagnostics?el("pre",{className:"we-log-pre"},JSON.stringify(diagnostics,null,2)):null))}function renderExtensionsTab(store){let{config,discoveredSlots}=store.state,t=store.getT(),isZh=store.isZh(),clickLabel={ripple:t("fxStyleRipple"),spark:t("fxStyleSpark"),both:t("fxStyleBoth")},trailLabel={comet:t("fxTrailComet"),dust:t("fxTrailSparkle")},blendLabel={screen:t("fxBlendScreen"),normal:t("fxBlendNormal"),overlay:t("fxBlendOverlay"),multiply:t("fxBlendMultiply"),lighten:t("fxBlendAdd")},colorLabel={accent:t("fxColorAccent"),rainbow:t("fxColorRainbow"),custom:t("fxColorCustom")};return el("div",{className:"we-tabpanel we-ext"},el("div",{className:"we-ext__module"},el("div",{className:"we-ext__module-head"},el("span",{className:"we-ext__module-title"},t("sectionFx")),moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("fx")})),el("div",{className:"we-picker__hint"},t("sectionFxDesc")),switchRow({label:t("fxEnabled"),checked:!!config.fxEnabled,onChange:v=>void store.updateConfig({fxEnabled:v},{rerender:!1})}),switchRow({label:t("fxClick"),checked:config.fxClick!==!1,onChange:v=>void store.updateConfig({fxClick:v},{rerender:!1})}),segRow({label:t("fxClickStyle"),value:config.fxClickStyle||"ripple",syncActive:!0,items:FX_CLICK_STYLES.map(id=>({id,label:clickLabel[id]||id})),onPick:id=>void store.updateConfig({fxClickStyle:id},{rerender:!1})}),configSlider(store,"fxClickSize",t("fxClickSize")),configSlider(store,"fxClickGlow",t("fxClickGlow")),switchRow({label:t("fxTrail"),checked:config.fxTrail!==!1,onChange:v=>void store.updateConfig({fxTrail:v},{rerender:!1})}),segRow({label:t("fxTrailStyle"),value:config.fxTrailStyle||"comet",syncActive:!0,items:FX_TRAIL_STYLES.map(id=>({id,label:trailLabel[id]||id})),onPick:id=>void store.updateConfig({fxTrailStyle:id},{rerender:!1})}),configSlider(store,"fxTrailLength",t("fxTrailLength")),configSlider(store,"fxTrailWidth",t("fxTrailWidth")),configSlider(store,"fxTrailGlow",t("fxTrailGlow")),configSlider(store,"fxOpacity",t("fxOpacity")),selectRow({label:t("fxBlend"),value:config.fxBlend||"screen",options:FX_BLEND_VALUES.map(v=>({value:v,label:blendLabel[v]||v})),onChange:v=>void store.updateConfig({fxBlend:v},{rerender:!1})}),segRow({label:t("fxColorMode"),value:config.fxColorMode||"accent",items:FX_COLOR_MODES.map(id=>({id,label:colorLabel[id]||id})),onPick:id=>void store.updateConfig({fxColorMode:id})}),config.fxColorMode==="custom"?swatchRow({label:t("fxColor"),presets:ACCENT_PRESETS,value:config.fxColor||"#4f8cff",colorValue:config.fxColor||"#4f8cff",customTitle:t("customColorTitle"),onPick:(c,defer)=>void store.updateConfig({fxColor:c},{defer,rerender:!1})}):null),el("div",{className:"we-ext__module"},el("div",{className:"we-ext__module-head"},el("span",{className:"we-ext__module-title"},t("sectionParallax")),moduleResetButton({title:t("resetModuleTitle"),onClick:()=>store.resetModule("parallax")})),el("div",{className:"we-picker__hint"},t("sectionParallaxDesc")),switchRow({label:t("parallaxEnabled"),checked:!!config.parallaxEnabled,onChange:v=>void store.updateConfig({parallaxEnabled:v},{rerender:!1})}),configSlider(store,"parallaxBg",t("parallaxBgDepth"),{step:.1}),configSlider(store,"parallaxSmooth",t("parallaxSmooth")),switchRow({label:t("parallaxUi"),checked:!!config.parallaxUi,onChange:v=>void store.updateConfig({parallaxUi:v},{rerender:!1})}),configSlider(store,"parallaxUiChatDepth",t("parallaxUiChat"),{step:.1}),configSlider(store,"parallaxUiComposerDepth",t("parallaxUiComposer"),{step:.1}),configSlider(store,"parallaxUiSidebarDepth",t("parallaxUiSidebar"),{step:.1}),configSlider(store,"parallaxUiBubbleDepth",t("parallaxUiBubble"),{step:.1}),el("div",{className:"we-picker__ctl"},switchRow({label:isZh?"联动扩展槽位视差 ([data-slot])":"Follow extension UI slots ([data-slot])",checked:!!config.parallaxPlugin,onChange:v=>void store.updateConfig({parallaxPlugin:v},{rerender:!1})}),el("button",{type:"button",className:"we-picker__btn we-picker__btn--mini",onClick:async()=>{let slots=await store.refreshSlots();store.notify(),store.showToast(isZh?`已扫描到 ${slots.length} 个扩展槽位`:`Detected ${slots.length} slot(s)`)}},isZh?"刷新槽位":"Scan Slots")),discoveredSlots.length?discoveredSlots.map(slot=>SliderRow({label:slot,min:0,max:10,step:.1,unit:"%",defaultValue:1,value:config.parallaxPluginDepths?.[slot]??1,onChange:v=>{let next={...store.state.config?.parallaxPluginDepths||{},[slot]:v};store.updateConfig({parallaxPluginDepths:next},{defer:!0,rerender:!1})},onCommit:v=>{let next={...store.state.config?.parallaxPluginDepths||{},[slot]:v};store.updateConfig({parallaxPluginDepths:next},{defer:!1,rerender:!1})}})):el("div",{className:"we-picker__hint"},isZh?"当前工作台未发现额外 [data-slot] 扩展面板。":"No extra [data-slot] panels detected right now.")))}var REPO_URL="https://github.com/CaptainMusX/agy-skins",UPSTREAM_DSH_URL="https://github.com/elysia395/dsh-wallpaper-engine";function isSafeGithubHref(raw){try{let u=new URL(String(raw||""));return u.protocol==="https:"&&u.hostname.toLowerCase()==="github.com"}catch{return!1}}function formatCheckedTime(ms,isZh){if(!ms||!Number.isFinite(ms))return"";try{return new Intl.DateTimeFormat(isZh?"zh-CN":"en-US",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(ms))}catch{return""}}function renderAboutTab(store){let{config,update,updateChecking}=store.state,t=store.getT(),isZh=store.isZh(),curVer=store.state.version||update?.currentVersion||"2.3.0",installState=update?.installState||{status:"idle"},instStatus=installState.status||"idle",activeInstall=["preparing","downloading","verifying","installing"].includes(instStatus),hasAvailable=update?.status==="available"&&!!update.version,installMsg={preparing:t("updateStatusPreparing"),downloading:t("updateStatusDownloading"),verifying:t("updateStatusVerifying"),installing:t("updateStatusInstalling"),completed:t("updateStatusCompleted"),failed:installState.error?`${t("updateStatusFailed")}: ${installState.error}`:t("updateStatusFailed")}[instStatus]||"",statusText="";activeInstall||instStatus==="completed"||instStatus==="failed"?statusText=installMsg:hasAvailable?statusText=update.isDevCheckout?`${t("updateAvailableTitle",update.version)} · ${t("updateDevCheckoutHint")}`:t("updateAvailableTitle",update.version):update?.status==="current"?statusText=t("updateUpToDate"):update?.status==="rate-limited"?statusText=t("updateRateLimited"):update?.status==="error"&&(statusText=t("updateCheckFailed"));let checkedStr=formatCheckedTime(update?.checkedAtMs,isZh),fullStatusLine=[statusText,checkedStr?t("updateLastChecked",checkedStr):""].filter(Boolean).join(" · "),actionNodes=[];return hasAvailable&&update.canInstall&&instStatus!=="completed"&&actionNodes.push(el("button",{type:"button",className:"we-picker__btn we-picker__btn--primary",disabled:activeInstall||updateChecking,onClick:()=>void store.installUpdate()},activeInstall?installMsg:instStatus==="failed"?t("updateRetryBtn"):t("updateToVersion",update.version))),actionNodes.push(el("button",{type:"button",className:"we-picker__btn",disabled:updateChecking||activeInstall,onClick:()=>void store.checkForUpdates(!0)},updateChecking?t("updateChecking"):update?.checkedAtMs||hasAvailable?t("updateRecheckBtn"):t("updateCheckBtn"))),hasAvailable&&isSafeGithubHref(update.releaseUrl)&&actionNodes.push(el("a",{href:update.releaseUrl,target:"_blank",rel:"noopener noreferrer",className:"we-picker__btn we-update-link"},`${t("updateReleasePage")} ↗`)),el("div",{className:"we-tabpanel we-about__lead"},el("div",{className:"we-picker__section we-update-card"},sectionHead({title:t("updateCardTitle")}),el("div",{className:"we-update-head"},el("div",{className:"we-update-ver-wrap"},el("span",{className:"we-update-ver"},`v${curVer}`),fullStatusLine?el("span",{className:"we-update-status"},fullStatusLine):null),el("div",{className:"we-picker__row"},actionNodes)),hasAvailable&&update.notes?el("details",{className:"we-update-notes-box",open:!!store.state.updateNotesOpen,onToggle:e=>{store.state.updateNotesOpen=!!e.currentTarget.open}},el("summary",{className:"we-update-notes-summary"},t("updateReleaseNotes")),el("pre",{className:"we-update-notes"},update.notes)):null,switchRow({label:t("updateAutoCheck"),hint:t("updateAutoCheckDesc"),checked:config.autoCheckUpdates!==!1,onChange:v=>void store.updateConfig({autoCheckUpdates:v},{rerender:!1})}),switchRow({label:t("updateNotifyBanner"),hint:t("updateNotifyBannerDesc"),checked:config.updateNotifyBanner!==!1,onChange:v=>void store.updateConfig({updateNotifyBanner:v},{rerender:!1})})),el("p",{className:"we-about__p"},isZh?`Wallpaper Engine (agy-skins) v${curVer} —— 专为 Google Antigravity 打造的纯净动态壁纸与全组件统一 iOS 液态玻璃 UI 插件。`:`Wallpaper Engine (agy-skins) v${curVer} — Wallpaper Engine & full-surface unified iOS Liquid Glass skin system for Google Antigravity.`),el("p",{className:"we-about__p"},isZh?"架构特点：WebWallGL 3.0.1 实时 Scene/Web 渲染、HMAC-SHA256 签名本地回环 HTTP 206 流媒体、零 BypassCSP、整窗与右键/浮层/Tooltip 一体化两段可读性玻璃、自动跟随 Antigravity 界面语言与原生设置导航融合（无 iframe 嵌套）。":"Architecture: WebWallGL 3.0.1 live Scene/Web runtime, HMAC-signed loopback HTTP 206 streaming, zero BypassCSP, full-surface two-stage readability Liquid Glass (including context menus, tooltips & popovers), native host-DOM settings integration, and automatic Antigravity UI language sync."),el("div",{className:"we-picker__section"},el("span",{className:"we-picker__ctl-label"},isZh?"项目仓库 (MIT License)":"Repository (MIT License)"),el("div",{className:"we-picker__row"},el("span",{className:"we-about__url",style:{flex:"1"}},REPO_URL),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{navigator.clipboard?.writeText(REPO_URL),store.showToast(isZh?"已复制 GitHub 仓库地址":"Repository URL copied")}},isZh?"复制链接":"Copy"))),el("div",{className:"we-picker__section"},el("span",{className:"we-picker__ctl-label"},isZh?"开源致谢与版权归属（MIT License）":"Open-Source Attributions & Licenses (MIT)"),el("p",{className:"we-about__p"},isZh?"• 本项目基于 elysia395/dsh-wallpaper-engine（MIT License · Copyright © 2026 elysia395）改写适配，界面组件与两段可读性液态玻璃色板均保留上游完整 MIT 授权与署名。":"• Adapted from elysia395/dsh-wallpaper-engine (MIT License · Copyright © 2026 elysia395), retaining full upstream copyright and MIT permission notices."),el("div",{className:"we-picker__row"},el("span",{className:"we-about__url",style:{flex:"1"}},UPSTREAM_DSH_URL),el("button",{type:"button",className:"we-picker__btn",onClick:()=>{navigator.clipboard?.writeText(UPSTREAM_DSH_URL),store.showToast(isZh?"已复制上游项目地址":"Upstream URL copied")}},isZh?"复制上游":"Copy")),el("p",{className:"we-about__p"},isZh?"• Wallpaper Engine .pkg 场景解析与 WebGL 2 渲染采用 oneincase/webwallgl v3.0.1（MIT License · Copyright © 2026 oneincase）。":"• Scene (.pkg) parsing & WebGL 2 runtime powered by oneincase/webwallgl v3.0.1 (MIT License · Copyright © 2026 oneincase).")))}var PICKER_STYLE_ID="agy-skins-picker-css",TABS=[{id:"library",key:"tabLibrary",render:renderLibraryTab},{id:"appearance",key:"tabAppearance",render:renderAppearanceTab},{id:"effects",key:"tabEffects",render:renderPlaybackTab},{id:"audio",key:"tabAudio",render:renderAudioTab},{id:"advanced",key:"tabAdvanced",render:renderSystemTab},{id:"extensions",key:"tabExtensions",render:renderExtensionsTab},{id:"about",key:"tabAbout",render:renderAboutTab}];function ensureWePickerStyles(doc=document){if(!doc?.head)return null;let styleEl=doc.getElementById(PICKER_STYLE_ID);return styleEl||(styleEl=doc.createElement("style"),styleEl.id=PICKER_STYLE_ID,styleEl.dataset.plugin="agy-skins",doc.head.appendChild(styleEl)),styleEl.dataset?.cssReady!=="1"&&(styleEl.textContent=WE_PICKER_CSS,styleEl.dataset&&(styleEl.dataset.cssReady="1")),styleEl}function captureFocusState(rootEl){let active=rootEl?.ownerDocument?.activeElement;return!active||!rootEl.contains(active)||!(active instanceof HTMLInputElement||active instanceof HTMLSelectElement||active instanceof HTMLTextAreaElement)?null:{tag:active.tagName,type:active.type||"",placeholder:active.placeholder||"",selStart:typeof active.selectionStart=="number"?active.selectionStart:null,selEnd:typeof active.selectionEnd=="number"?active.selectionEnd:null}}function restoreFocusState(rootEl,snap){if(!snap||!rootEl)return;let candidates=rootEl.querySelectorAll(snap.tag.toLowerCase());for(let node of candidates)if((node.type||"")===snap.type&&!(snap.placeholder&&node.placeholder!==snap.placeholder)){if(node.focus({preventScroll:!0}),snap.selStart!==null&&typeof node.setSelectionRange=="function")try{node.setSelectionRange(snap.selStart,snap.selEnd??snap.selStart)}catch{}break}}function mountWePicker(rootEl,{embed="settings",getAuth=null,initialData=null,onStateCache=null,initialTab=""}={}){if(!rootEl)throw new Error("mountWePicker requires a target root element");let doc=rootEl.ownerDocument||document;ensureWePickerStyles(doc);let store=createPanelStore({getAuth,embed,initialData,onStateCache,initialTab}),hostWrap=el("div",{className:"we-picker",dataset:{weEmbed:embed}}),bumpInteract=()=>store.markInteracting(650);hostWrap.addEventListener("pointerdown",bumpInteract,!0),hostWrap.addEventListener("input",bumpInteract,!0),hostWrap.addEventListener("change",bumpInteract,!0);let loadingHintEl=el("div",{className:"we-picker__hint"},store.getT()("syncingStatus")),loadingEl=el("div",{className:"we-picker__empty"},loadingHintEl),cardNameEl=el("span",{className:"we-picker__card-name"}),headBadgeEl=el("span",{className:"we-picker__head-badge"}),cardDescEl=el("span",{className:"we-picker__card-desc"}),headerShell=el("div",{className:"we-picker__card-shell"},el("div",{className:"we-picker__card-head"},cardNameEl,headBadgeEl,cardDescEl)),pillEl=el("span",{className:"we-tabs__pill","aria-hidden":"true"}),tabRefs=TABS.map(item=>{let labelSpan=el("span",{className:"we-tabs__label"},""),dotSpan=item.id==="about"?el("span",{className:"we-tabs__dot","aria-hidden":"true",style:{display:"none"}}):null,btn=el("button",{type:"button",role:"tab",className:"we-tabs__tab",onClick:()=>{store.state.tab!==item.id&&(store.state.tab=item.id,store.state.armedConfirm="",store.notify())}},labelSpan,dotSpan);return{item,btn,labelSpan,dotSpan}}),tabBtns=tabRefs.map(r=>r.btn),tabsBar=el("div",{className:"we-tabs",role:"tablist"},pillEl,tabBtns),bodyEl=el("div",{className:"we-picker__body"}),footerEl=el("div",{className:"we-picker__footer"}),toastEl=el("div",{className:"we-picker__toast",role:"status",style:{display:"none"}});hostWrap.replaceChildren(loadingEl,headerShell,tabsBar,bodyEl,footerEl,toastEl),rootEl.innerHTML="",rootEl.appendChild(hostWrap);let lastAccent="",lastTabsVisible=!1,lastRenderKey="",resizeObserver=null,positionPill=(immediate=!1)=>{let activeTab=tabsBar.querySelector(".we-tabs__tab--active");if(!activeTab)return;let left=activeTab.offsetLeft-3,width=activeTab.offsetWidth;width<=0||(immediate&&(pillEl.style.transition="none"),pillEl.style.width=`${width}px`,pillEl.style.transform=`translateX(${left}px)`,immediate&&(pillEl.offsetWidth,pillEl.style.transition=""))};typeof ResizeObserver=="function"&&(resizeObserver=new ResizeObserver(()=>{tabsBar.style.display!=="none"&&positionPill(!0)}),resizeObserver.observe(tabsBar));let render=()=>{let{config,weItems,tab,toast,pickerOpen}=store.state,hasConfig=!!config;if(loadingEl.style.display=hasConfig?"none":"",headerShell.style.display=hasConfig?"":"none",bodyEl.style.display=hasConfig?"":"none",!config){let loadingStr=store.getT()("syncingStatus");loadingHintEl.textContent!==loadingStr&&(loadingHintEl.textContent=loadingStr),tabsBar.style.display="none",footerEl.style.display="none",toastEl.style.display="none";return}let accent=/^#[0-9a-f]{6}$/i.test(config.accent||"")?config.accent:"#4f8cff";accent!==lastAccent&&(lastAccent=accent,hostWrap.style.setProperty("--we-accent-src",accent),hostWrap.style.setProperty("--we-accent-ink",weAccentInk(accent)));let t=store.getT();if((embed==="aux"||embed==="studio")&&doc.documentElement){let targetDocLang=store.isZh()?"zh-CN":"en";doc.documentElement.lang!==targetDocLang&&(doc.documentElement.lang=targetDocLang)}let hiddenSet=new Set(config.hiddenWallpaperIds||[]),playableCount=weItems.filter(i=>!hiddenSet.has(i.id)).length,activeTabDef=TABS.find(item=>item.id===tab)||TABS[0],titleStr=t("wallpaperEngineTitle"),badgeStr=t("playableBadge",playableCount),descStr=t("wallpaperEngineDesc");cardNameEl.textContent!==titleStr&&(cardNameEl.textContent=titleStr),headBadgeEl.textContent!==badgeStr&&(headBadgeEl.textContent=badgeStr),cardDescEl.textContent!==descStr&&(cardDescEl.textContent=descStr);let tabsVisible=!pickerOpen;if(tabsBar.style.display=tabsVisible?"":"none",tabsVisible){let upd=store.state.update,showAboutDot=!!(upd?.status==="available"&&upd.version&&upd.version!==upd.dismissedVersion);tabRefs.forEach(({item,btn,labelSpan,dotSpan})=>{let label=t(item.key),active=item.id===activeTabDef.id;labelSpan.textContent!==label&&(labelSpan.textContent=label),dotSpan&&(dotSpan.style.display=showAboutDot?"":"none"),btn.setAttribute("aria-selected",active?"true":"false"),btn.classList.toggle("we-tabs__tab--active",active)}),requestAnimationFrame(()=>positionPill(!lastTabsVisible))}lastTabsVisible=tabsVisible,toast?.message?(toastEl.textContent!==toast.message&&(toastEl.textContent=toast.message),toastEl.style.display=""):toastEl.style.display="none";let focusSnap=captureFocusState(bodyEl);bodyEl.replaceChildren(activeTabDef.render(store)),!pickerOpen&&TAB_RESET_KEYS[activeTabDef.id]?(footerEl.style.display="",footerEl.replaceChildren(renderTabReset(store,activeTabDef.id))):(footerEl.style.display="none",footerEl.replaceChildren()),focusSnap&&lastRenderKey===activeTabDef.id&&restoreFocusState(bodyEl,focusSnap),lastRenderKey=activeTabDef.id},onKeyDown=e=>{e.key==="Escape"&&store.state.pickerOpen&&rootEl.isConnected&&rootEl.style.display!=="none"&&(e.preventDefault(),e.stopPropagation(),store.state.pickerOpen=!1,store.state.pickerDraft=!1,store.state.batchMode=!1,store.state.batchSelected=[],store.notify())};doc.addEventListener("keydown",onKeyDown,!0);let unsubscribe=store.subscribe(render);return render(),store.loadInitial(),{store,reload:()=>store.loadInitial(),syncExternal:payload=>store.syncExternal(payload),destroy(){unsubscribe(),store.destroy?.(),doc.removeEventListener("keydown",onKeyDown,!0),resizeObserver&&resizeObserver.disconnect(),hostWrap.remove()}}}var NAV_ID="agy-skins-settings-nav",NAV_WRAP_ID="agy-skins-settings-nav-wrap",PANE_ID="agy-skins-settings-pane",BACKDROP_ID="agy-skins-studio-backdrop",DIALOG_ID="agy-skins-studio-dialog",CALLOUT_ID="agy-skins-update-callout",EXTRA_CSS_ID="agy-skins-host-entries-css",SVG_NS="http://www.w3.org/2000/svg",NAV_BASE_CLASS="flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none",NAV_INACTIVE_CLASS=`${NAV_BASE_CLASS} hover:bg-sidebar-muted`,NAV_ACTIVE_CLASS=`${NAV_BASE_CLASS} bg-sidebar-secondary`,ICON_BASE_CLASS="shrink-0 transition-colors",ICON_INACTIVE_CLASS=`${ICON_BASE_CLASS} text-muted-foreground group-hover/nav-item:text-foreground`,ICON_ACTIVE_CLASS=`${ICON_BASE_CLASS} text-foreground`,SPAN_INACTIVE_CLASS="transition-colors select-none truncate flex-1 text-secondary-foreground group-hover/nav-item:text-foreground",SPAN_ACTIVE_CLASS="transition-colors select-none truncate flex-1 text-foreground";function createNavIcon(){let svg=document.createElementNS(SVG_NS,"svg");svg.setAttribute("xmlns",SVG_NS),svg.setAttribute("width","16"),svg.setAttribute("height","16"),svg.setAttribute("viewBox","0 0 24 24"),svg.setAttribute("fill","none"),svg.setAttribute("aria-hidden","true"),svg.setAttribute("data-agy-nav-icon","true"),svg.setAttribute("class",ICON_INACTIVE_CLASS);let frame=document.createElementNS(SVG_NS,"rect");frame.setAttribute("x","3.75"),frame.setAttribute("y","3.75"),frame.setAttribute("width","16.5"),frame.setAttribute("height","16.5"),frame.setAttribute("rx","2"),frame.setAttribute("stroke","currentColor"),frame.setAttribute("stroke-width","1.5");let sun=document.createElementNS(SVG_NS,"circle");sun.setAttribute("cx","9"),sun.setAttribute("cy","8.75"),sun.setAttribute("r","1.25"),sun.setAttribute("fill","currentColor");let mountains=document.createElementNS(SVG_NS,"path");return mountains.setAttribute("d","M6.5 17 9.75 13.25 11.9 15.25 14.75 11.25 17.5 17Z"),mountains.setAttribute("fill","currentColor"),svg.appendChild(frame),svg.appendChild(sun),svg.appendChild(mountains),svg}var EXTRA_HOST_CSS=`
[data-agy-native-nav-muted="true"] {
  background: transparent !important;
  background-color: transparent !important;
  box-shadow: none !important;
}
[data-agy-native-nav-muted="true"]:hover {
  background-color: var(--sidebar-muted) !important;
}
[data-agy-native-nav-muted="true"] > svg {
  color: var(--muted-foreground) !important;
}
[data-agy-native-nav-muted="true"] > span {
  color: var(--secondary-foreground) !important;
}
[data-agy-native-nav-muted="true"]:hover > svg,
[data-agy-native-nav-muted="true"]:hover > span {
  color: var(--foreground) !important;
}
#${PANE_ID} {
  padding: 20px 28px 36px;
  max-width: 860px;
  margin: 0 auto;
  color: inherit;
}
#${BACKDROP_ID} {
  position: fixed;
  inset: 0;
  z-index: 99990;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--we-modal-backdrop, rgba(15, 23, 42, 0.14));
  backdrop-filter: blur(calc(var(--we-settings-blur-px, 24px) * 0.45));
  -webkit-backdrop-filter: blur(calc(var(--we-settings-blur-px, 24px) * 0.45));
}
#${DIALOG_ID} {
  width: min(880px, 92vw);
  max-height: min(780px, 88vh);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  background-color: var(--we-settings-tint, rgba(255, 255, 255, 0.78));
  background-image: linear-gradient(180deg, rgba(255, 255, 255, var(--we-sheen-top, 0.08)), rgba(255, 255, 255, 0.025) 38%, rgba(255, 255, 255, 0.04));
  backdrop-filter: var(--we-settings-frost, blur(24px) saturate(175%));
  -webkit-backdrop-filter: var(--we-settings-frost, blur(24px) saturate(175%));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, var(--we-highlight-alpha, 0.16)),
    inset 0 0 0 1px rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28)),
    0 24px 64px rgba(0, 0, 0, 0.30);
  color: var(--foreground, #0f172a);
}
#${DIALOG_ID} .agy-studio-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  border-bottom: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.22));
  font-size: 14px;
  font-weight: 600;
}
#${DIALOG_ID} .agy-studio-close {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
}
#${DIALOG_ID} .agy-studio-close:hover {
  background: rgba(128, 128, 128, 0.14);
}
#${DIALOG_ID} .agy-studio-body {
  flex: 1;
  overflow: auto;
  padding: 18px 22px 28px;
}
.agy-nav-update-pill {
  margin-left: auto;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  padding: 2px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--we-accent, var(--primary, #4f8cff)) 18%, transparent);
  color: var(--we-accent, var(--primary, #4f8cff));
  border: 1px solid color-mix(in srgb, var(--we-accent, var(--primary, #4f8cff)) 36%, transparent);
  flex-shrink: 0;
}
@keyframes agyCalloutIn {
  from { opacity: 0; transform: translateY(10px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
#${CALLOUT_ID} {
  position: fixed;
  right: 18px;
  bottom: 20px;
  z-index: 99980;
  width: min(352px, calc(100vw - 36px));
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  background-color: var(--we-floating-tint, var(--we-settings-tint, rgba(255, 255, 255, 0.84)));
  background-image: linear-gradient(180deg, rgba(255, 255, 255, var(--we-sheen-top, 0.08)), rgba(255, 255, 255, 0.025) 38%, rgba(255, 255, 255, 0.04));
  backdrop-filter: var(--we-floating-frost, var(--we-settings-frost, blur(22px) saturate(175%)));
  -webkit-backdrop-filter: var(--we-floating-frost, var(--we-settings-frost, blur(22px) saturate(175%)));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, var(--we-highlight-alpha, 0.16)),
    inset 0 0 0 1px rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28)),
    0 16px 40px rgba(0, 0, 0, 0.24);
  color: var(--foreground, #0f172a);
  font-size: 13px;
  line-height: 1.45;
  animation: agyCalloutIn 180ms cubic-bezier(0.16, 1, 0.3, 1);
}
#${CALLOUT_ID} .agy-callout-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 13.5px;
}
#${CALLOUT_ID} .agy-callout-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#${CALLOUT_ID} .agy-callout-close {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--muted-foreground, #64748b);
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
#${CALLOUT_ID} .agy-callout-close:hover {
  background: rgba(128, 128, 128, 0.14);
  color: inherit;
}
#${CALLOUT_ID} .agy-callout-meta {
  margin-top: 6px;
  color: var(--secondary-foreground, #475569);
  font-size: 12.5px;
}
#${CALLOUT_ID} .agy-callout-notes {
  margin-top: 6px;
  color: var(--muted-foreground, #64748b);
  font-size: 12px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
#${CALLOUT_ID} .agy-callout-actions {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
#${CALLOUT_ID} .agy-callout-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
#${CALLOUT_ID} .agy-callout-btn:hover:not(:disabled) {
  background: rgba(128, 128, 128, 0.12);
}
#${CALLOUT_ID} .agy-callout-btn:disabled {
  opacity: 0.6;
  cursor: default;
}
#${CALLOUT_ID} .agy-callout-btn--primary {
  background: var(--we-accent, var(--primary, #4f8cff));
  border-color: transparent;
  color: var(--we-accent-ink, #ffffff);
}
#${CALLOUT_ID} .agy-callout-btn--primary:hover:not(:disabled) {
  filter: brightness(1.06);
  background: var(--we-accent, var(--primary, #4f8cff));
}
#${CALLOUT_ID} .agy-callout-btn--ghost {
  border-color: transparent;
  color: var(--muted-foreground, #64748b);
  margin-left: auto;
}
`;function createHostEntries(){let authState={runtimeOrigin:"",studioToken:"",systemLocale:"",hostLocale:detectHostUiLocale(),shortcutEnabled:!0},hostCache={config:null,weItems:[],cdp:null,mediaOrigin:"",systemLocale:"",hostLocale:detectHostUiLocale(),version:"",update:null},saveHostCache=next=>{!next||typeof next!="object"||(next.config&&(hostCache.config=next.config),Array.isArray(next.weItems)&&next.weItems.length&&(hostCache.weItems=next.weItems),next.cdp&&(hostCache.cdp=next.cdp),next.mediaOrigin&&(hostCache.mediaOrigin=next.mediaOrigin),next.systemLocale&&(hostCache.systemLocale=next.systemLocale),next.hostLocale&&(hostCache.hostLocale=next.hostLocale),next.version&&(hostCache.version=next.version),next.update&&(hostCache.update=next.update))},settingsActive=!1,settingsPicker=null,modalPicker=null,observer=null,langObserver=null,boundSidebar=null,keyListenerAttached=!1,syncRaf=0,sessionClosedUpdateVersion="",calloutPollTimer=null,calloutStartedInstall=!1,hasUndismissedUpdate=()=>{let upd=hostCache.update;return!!(upd&&upd.status==="available"&&upd.version&&upd.version!==upd.dismissedVersion)},onSidebarCaptureClick=ev=>{let targetBtn=ev.target?.closest?.("button");targetBtn&&targetBtn.id!==NAV_ID&&settingsActive&&deactivateSettingsPane()},getAuth=()=>({origin:authState.runtimeOrigin,studioToken:authState.studioToken,systemLocale:authState.systemLocale,hostLocale:authState.hostLocale||hostCache.hostLocale||detectHostUiLocale()}),getT=()=>createTranslator(hostCache.config?.uiLanguage||"auto",authState.systemLocale||hostCache.systemLocale||"",authState.hostLocale||hostCache.hostLocale||detectHostUiLocale()),ensureExtraCss=()=>{ensureWePickerStyles(document);let styleEl=document.getElementById(EXTRA_CSS_ID);styleEl||(styleEl=document.createElement("style"),styleEl.id=EXTRA_CSS_ID,document.head.appendChild(styleEl)),styleEl.textContent!==EXTRA_HOST_CSS&&(styleEl.textContent=EXTRA_HOST_CSS,styleEl.dataset&&(styleEl.dataset.cssReady="1"))},syncNavButtonClasses=(navBtn,active)=>{if(!navBtn)return;let wantCls=active?NAV_ACTIVE_CLASS:NAV_INACTIVE_CLASS,wantIconCls=active?ICON_ACTIVE_CLASS:ICON_INACTIVE_CLASS,wantSpanCls=active?SPAN_ACTIVE_CLASS:SPAN_INACTIVE_CLASS,wantLabel=getT()("navSettingsLabel");navBtn.className!==wantCls&&(navBtn.className=wantCls),active?navBtn.setAttribute("aria-current","page"):navBtn.removeAttribute?.("aria-current");let span=navBtn.querySelector?.('[data-agy-nav-label="true"]')||navBtn.querySelector?.("span")||null,icon=navBtn.querySelector?.('[data-agy-nav-icon="true"]')||navBtn.querySelector?.("svg")||null;icon||(icon=createNavIcon(),span&&navBtn.insertBefore?navBtn.insertBefore(icon,span):navBtn.appendChild(icon)),span?span.dataset&&span.dataset.agyNavLabel!=="true"&&(span.dataset.agyNavLabel="true"):(span=document.createElement("span"),span.dataset&&(span.dataset.agyNavLabel="true"),navBtn.appendChild(span)),icon.getAttribute?.("class")!==wantIconCls&&icon.setAttribute("class",wantIconCls),span.className!==wantSpanCls&&(span.className=wantSpanCls),span.textContent!==wantLabel&&(span.textContent=wantLabel);let badge=navBtn.querySelector?.('[data-agy-nav-badge="true"]')||null;if(hasUndismissedUpdate()){let wantBadge=getT()("updateBadgeShort");badge||(badge=document.createElement("span"),badge.className="agy-nav-update-pill",badge.dataset&&(badge.dataset.agyNavBadge="true"),navBtn.appendChild(badge)),badge.textContent!==wantBadge&&(badge.textContent=wantBadge)}else badge&&badge.remove();active?navBtn.dataset.agyNavActive="true":delete navBtn.dataset.agyNavActive},findSettingsScroller=sidebar=>{let modal=sidebar?.closest(".settings-modal-container")||sidebar?.parentElement?.parentElement;return modal&&([...modal.querySelectorAll(".overflow-auto")].find(el2=>el2!==sidebar&&!sidebar.contains(el2))||sidebar.nextElementSibling)||null},hideNativeChildren=(scroller,hide)=>{if(scroller){for(let child of scroller.children)if(child.id!==PANE_ID){if(hide)child.dataset.agyPrevDisplay||(child.dataset.agyPrevDisplay=child.style.display||"__empty__"),child.style.display!=="none"&&(child.style.display="none");else if(child.dataset.agyPrevDisplay!==void 0){let prev=child.dataset.agyPrevDisplay;child.style.display=prev==="__empty__"?"":prev,delete child.dataset.agyPrevDisplay}}}},setNativeNavMuted=(sidebar,mute)=>{if(sidebar)for(let btn of sidebar.querySelectorAll("button"))btn.id!==NAV_ID&&(mute?btn.dataset.agyNativeNavMuted!=="true"&&(btn.dataset.agyNativeNavMuted="true"):btn.dataset.agyNativeNavMuted!==void 0&&delete btn.dataset.agyNativeNavMuted)},deactivateSettingsPane=()=>{settingsActive=!1;let navBtn=document.getElementById(NAV_ID);syncNavButtonClasses(navBtn,!1);let pane=document.getElementById(PANE_ID);pane&&pane.style.display!=="none"&&(pane.style.display="none");let sidebar=document.querySelector('[data-testid="settings-sidebar"]');sidebar&&(setNativeNavMuted(sidebar,!1),hideNativeChildren(findSettingsScroller(sidebar),!1))},activateSettingsPane=sidebar=>{ensureExtraCss();let scroller=findSettingsScroller(sidebar);if(!scroller)return;settingsActive=!0,syncNavButtonClasses(document.getElementById(NAV_ID),!0),setNativeNavMuted(sidebar,!0),hideNativeChildren(scroller,!0);let pane=document.getElementById(PANE_ID);(!pane||pane.parentElement!==scroller)&&(settingsPicker&&(settingsPicker.destroy(),settingsPicker=null),pane=document.createElement("div"),pane.id=PANE_ID,scroller.appendChild(pane)),pane.style.display==="none"&&(pane.style.display=""),settingsPicker||(settingsPicker=mountWePicker(pane,{embed:"settings",getAuth,initialData:hostCache,onStateCache:saveHostCache}))},ensureSettingsNav=()=>{let sidebar=document.querySelector('[data-testid="settings-sidebar"]');if(!sidebar){settingsPicker&&(settingsPicker.destroy(),settingsPicker=null),settingsActive=!1;return}ensureExtraCss();let navBtn=document.getElementById(NAV_ID),appearanceAnchor=sidebar.querySelector('[data-testid="settings-nav-item-Appearance"]');if(navBtn)syncNavButtonClasses(navBtn,settingsActive),boundSidebar!==sidebar&&(boundSidebar?.removeEventListener?.("click",onSidebarCaptureClick,!0),sidebar.addEventListener?.("click",onSidebarCaptureClick,!0),boundSidebar=sidebar);else{navBtn=document.createElement("button"),navBtn.type="button",navBtn.id=NAV_ID,navBtn.setAttribute("data-testid","settings-nav-item-Wallpaper"),navBtn.appendChild(createNavIcon());let span=document.createElement("span");span.dataset&&(span.dataset.agyNavLabel="true"),navBtn.appendChild(span),syncNavButtonClasses(navBtn,settingsActive),navBtn.addEventListener("click",e=>{e.preventDefault(),e.stopPropagation(),activateSettingsPane(sidebar)}),boundSidebar!==sidebar&&(boundSidebar?.removeEventListener?.("click",onSidebarCaptureClick,!0),sidebar.addEventListener?.("click",onSidebarCaptureClick,!0),boundSidebar=sidebar)}let anchorWrap=appearanceAnchor?.closest?.(".group\\/nav-item")||(appearanceAnchor?.parentElement?.className?.includes?.("group/nav-item")?appearanceAnchor.parentElement:null);if(anchorWrap){let navWrap=document.getElementById(NAV_WRAP_ID);navWrap||(navWrap=document.createElement("div"),navWrap.id=NAV_WRAP_ID,navWrap.className=anchorWrap.className||"relative group/nav-item mx-2"),navWrap.contains(navBtn)||navWrap.appendChild(navBtn),sidebar.contains(navWrap)||anchorWrap.insertAdjacentElement("afterend",navWrap)}else sidebar.contains(navBtn)||(appearanceAnchor?appearanceAnchor.insertAdjacentElement("afterend",navBtn):sidebar.appendChild(navBtn));if(settingsActive){let pane=document.getElementById(PANE_ID),scroller=findSettingsScroller(sidebar);(!pane||!pane.isConnected||pane.style.display==="none"||!!(scroller&&[...scroller.children].some(c=>c.id!==PANE_ID&&c.style.display!=="none")))&&activateSettingsPane(sidebar)}},closeStudioDialog=()=>{let backdrop=document.getElementById(BACKDROP_ID);modalPicker&&(modalPicker.destroy(),modalPicker=null),backdrop&&backdrop.remove()},syncStudioHeader=()=>{let dialog=document.getElementById(DIALOG_ID);if(!dialog)return;let t=getT(),titleEl=dialog.querySelector?.('[data-agy-studio-title="true"]'),closeBtn=dialog.querySelector?.(".agy-studio-close"),wantTitle=t("navSettingsLabel"),wantCloseLabel=t("closeDialog");titleEl&&titleEl.textContent!==wantTitle&&(titleEl.textContent=wantTitle),closeBtn&&closeBtn.getAttribute?.("aria-label")!==wantCloseLabel&&closeBtn.setAttribute("aria-label",wantCloseLabel)},openStudioDialog=({initialTab=""}={})=>{if(document.getElementById(BACKDROP_ID)){if(initialTab&&modalPicker?.store){modalPicker.store.state.tab=initialTab,modalPicker.store.notify();return}closeStudioDialog();return}ensureExtraCss();let t=getT(),backdrop=document.createElement("div");backdrop.id=BACKDROP_ID;let dialog=document.createElement("div");dialog.id=DIALOG_ID;let head=document.createElement("div");head.className="agy-studio-head";let title=document.createElement("span");title.dataset&&(title.dataset.agyStudioTitle="true"),title.textContent=t("navSettingsLabel");let closeBtn=document.createElement("button");closeBtn.type="button",closeBtn.className="agy-studio-close",closeBtn.textContent="×",closeBtn.setAttribute("aria-label",t("closeDialog")),closeBtn.addEventListener("click",closeStudioDialog),head.appendChild(title),head.appendChild(closeBtn);let body=document.createElement("div");body.className="agy-studio-body",dialog.appendChild(head),dialog.appendChild(body),backdrop.appendChild(dialog),backdrop.addEventListener("click",e=>{e.target===backdrop&&closeStudioDialog()}),document.body.appendChild(backdrop),modalPicker=mountWePicker(body,{embed:"modal",getAuth,initialData:hostCache,onStateCache:saveHostCache,initialTab})},stopCalloutPoll=()=>{calloutPollTimer&&(clearInterval(calloutPollTimer),calloutPollTimer=null)},callStudioApi=async(action,body={})=>{if(!authState.runtimeOrigin||!authState.studioToken||typeof fetch!="function")return null;let res=await fetch(`${authState.runtimeOrigin}/studio-api/${action}`,{method:"POST",headers:{"Content-Type":"application/json","x-agy-studio-token":authState.studioToken},body:JSON.stringify(body)});if(!res.ok)throw new Error(`HTTP ${res.status}`);return await res.json()},statusLabelForInstall=(t,st)=>({preparing:t("updateStatusPreparing"),downloading:t("updateStatusDownloading"),verifying:t("updateStatusVerifying"),installing:t("updateStatusInstalling"),completed:t("updateStatusCompleted"),failed:t("updateStatusFailed")})[st]||"",pollCalloutStatus=()=>{calloutPollTimer||(calloutPollTimer=setInterval(async()=>{try{let res=await callStudioApi("update-status",{});if(res?.update){hostCache.update=res.update;let st=res.update.installState?.status||"idle";["preparing","downloading","verifying","installing"].includes(st)||stopCalloutPoll(),syncNavButtonClasses(document.getElementById(NAV_ID),settingsActive),syncUpdateCallout()}}catch{}},600))},syncUpdateCallout=()=>{let upd=hostCache.update,installState=upd?.installState||{status:"idle"},st=installState.status||"idle",activeInstall=["preparing","downloading","verifying","installing"].includes(st),activeResult=calloutStartedInstall&&["completed","failed"].includes(st),bannerAllowed=hostCache.config?.updateNotifyBanner!==!1,shouldShow=!!(document.body&&bannerAllowed&&upd&&(hasUndismissedUpdate()&&sessionClosedUpdateVersion!==upd.version||activeInstall||activeResult)),existing=document.getElementById(CALLOUT_ID);if(!shouldShow){existing&&existing.remove(),activeInstall||stopCalloutPoll();return}ensureExtraCss();let t=getT(),targetVer=upd.version||installState.version||"",curVer=upd.currentVersion||hostCache.version||"",callout=existing||document.createElement("div");existing||(callout.id=CALLOUT_ID,callout.setAttribute("role","status"),document.body.appendChild(callout));let head=document.createElement("div");head.className="agy-callout-head";let icon=createNavIcon(),title=document.createElement("span");title.className="agy-callout-title",title.textContent=t("updateAvailableTitle",targetVer);let closeBtn=document.createElement("button");closeBtn.type="button",closeBtn.className="agy-callout-close",closeBtn.textContent="×",closeBtn.setAttribute("aria-label",t("closeDialog")),closeBtn.addEventListener("click",()=>{sessionClosedUpdateVersion=targetVer,calloutStartedInstall=!1,stopCalloutPoll(),callout.remove()}),head.appendChild(icon),head.appendChild(title),head.appendChild(closeBtn);let meta=document.createElement("div");meta.className="agy-callout-meta";let statusText=statusLabelForInstall(t,st);st==="failed"&&installState.error?meta.textContent=`${statusText}: ${installState.error}`:statusText&&(activeInstall||activeResult)?meta.textContent=statusText:!upd.canInstall&&upd.isDevCheckout?meta.textContent=`v${curVer} → v${targetVer} · ${t("updateDevCheckoutHint")}`:meta.textContent=`v${curVer} → v${targetVer}`;let children=[head,meta];if(upd.notes&&!activeInstall&&st!=="completed"){let notes=document.createElement("div");notes.className="agy-callout-notes",notes.textContent=String(upd.notes).replace(/[#>*_`]+/g," ").replace(/\s+/g," ").trim(),notes.textContent&&children.push(notes)}let actions=document.createElement("div");if(actions.className="agy-callout-actions",upd.canInstall&&st!=="completed"){let updateBtn=document.createElement("button");updateBtn.type="button",updateBtn.className="agy-callout-btn agy-callout-btn--primary",updateBtn.disabled=activeInstall,updateBtn.textContent=activeInstall?statusText:t(st==="failed"?"updateRetryBtn":"updateNowBtn"),updateBtn.addEventListener("click",async()=>{calloutStartedInstall=!0,updateBtn.disabled=!0;try{let res=await callStudioApi("update-install",{version:targetVer});res?.update&&(hostCache.update=res.update),res?.ok===!1&&res?.error?hostCache.update={...hostCache.update||upd,installState:{status:"failed",version:targetVer,error:res.error}}:pollCalloutStatus()}catch(err){hostCache.update={...hostCache.update||upd,installState:{status:"failed",version:targetVer,error:String(err?.message||err)}}}syncUpdateCallout()}),actions.appendChild(updateBtn)}let detailsBtn=document.createElement("button");if(detailsBtn.type="button",detailsBtn.className="agy-callout-btn",detailsBtn.textContent=t("updateDetailsBtn"),detailsBtn.addEventListener("click",()=>{openStudioDialog({initialTab:"about"})}),actions.appendChild(detailsBtn),!activeInstall&&st!=="completed"&&targetVer){let dismissBtn=document.createElement("button");dismissBtn.type="button",dismissBtn.className="agy-callout-btn agy-callout-btn--ghost",dismissBtn.textContent=t("updateDismissBtn"),dismissBtn.addEventListener("click",()=>{calloutStartedInstall=!1,stopCalloutPoll(),hostCache.update={...hostCache.update||upd,dismissedVersion:targetVer},syncNavButtonClasses(document.getElementById(NAV_ID),settingsActive),syncUpdateCallout(),settingsPicker?.syncExternal({update:hostCache.update}),modalPicker?.syncExternal({update:hostCache.update}),callStudioApi("update-dismiss",{version:targetVer}).then(res=>{res?.update&&(hostCache.update=res.update,syncNavButtonClasses(document.getElementById(NAV_ID),settingsActive),syncUpdateCallout())}).catch(()=>{})}),actions.appendChild(dismissBtn)}children.push(actions),callout.replaceChildren(...children)},handleGlobalKeyDown=e=>{if(e.key==="Escape"&&document.getElementById(BACKDROP_ID)){closeStudioDialog();return}authState.shortcutEnabled&&e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&(e.key==="W"||e.key==="w")&&(e.preventDefault(),openStudioDialog())},isInternalPluginMutation=mutations=>{let pane=document.getElementById(PANE_ID),studio=document.getElementById(BACKDROP_ID),callout=document.getElementById(CALLOUT_ID),backdrop=document.getElementById("agy-skins-backdrop-root"),fxCanvas=document.getElementById("agy-skins-fx-canvas"),ctxMenu=document.getElementById("agy-skins-context-menu"),ctxSub=document.getElementById("agy-skins-context-submenu");return mutations.every(m=>{let t=m.target;return!!(pane&&pane.contains(t)||studio&&studio.contains(t)||callout&&callout.contains(t)||backdrop&&backdrop.contains(t)||fxCanvas&&fxCanvas===t||ctxMenu&&ctxMenu.contains(t)||ctxSub&&ctxSub.contains(t))})},scheduleSync=mutations=>{Array.isArray(mutations)&&mutations.length&&isInternalPluginMutation(mutations)||syncRaf||(syncRaf=requestAnimationFrame(()=>{syncRaf=0,ensureSettingsNav()}))},startObserving=()=>{!observer&&typeof MutationObserver=="function"&&(ensureExtraCss(),observer=new MutationObserver(scheduleSync),observer.observe(document.body||document.documentElement,{childList:!0,subtree:!0})),!langObserver&&typeof MutationObserver=="function"&&document.documentElement&&(langObserver=new MutationObserver(()=>{let nextLocale=detectHostUiLocale();nextLocale&&(authState.hostLocale=nextLocale,hostCache.hostLocale=nextLocale),syncNavButtonClasses(document.getElementById(NAV_ID),settingsActive),syncStudioHeader(),syncUpdateCallout(),settingsPicker?.syncExternal({hostLocale:nextLocale}),modalPicker?.syncExternal({hostLocale:nextLocale})}),langObserver.observe(document.documentElement,{attributes:!0,attributeFilter:["lang"]})),!keyListenerAttached&&typeof window<"u"&&(window.addEventListener("keydown",handleGlobalKeyDown),keyListenerAttached=!0),ensureSettingsNav()};return{start(){startObserving()},update(opts={}){opts.runtimeOrigin&&(authState.runtimeOrigin=opts.runtimeOrigin,hostCache.mediaOrigin=opts.runtimeOrigin),opts.studioToken&&(authState.studioToken=opts.studioToken),opts.systemLocale&&(authState.systemLocale=opts.systemLocale,hostCache.systemLocale=opts.systemLocale);let nextHostLocale=opts.hostLocale||detectHostUiLocale();nextHostLocale&&(authState.hostLocale=nextHostLocale,hostCache.hostLocale=nextHostLocale),opts.config&&(hostCache.config=opts.config),opts.cdp&&(hostCache.cdp=opts.cdp),opts.version&&(hostCache.version=opts.version),opts.update&&(hostCache.update=opts.update),opts.shortcutEnabled!==void 0&&(authState.shortcutEnabled=opts.shortcutEnabled!==!1),startObserving(),syncNavButtonClasses(document.getElementById(NAV_ID),settingsActive),syncStudioHeader(),syncUpdateCallout();let syncPayload={systemLocale:authState.systemLocale,hostLocale:authState.hostLocale||detectHostUiLocale(),cdp:opts.cdp,version:hostCache.version,update:hostCache.update,uiLanguage:opts.config?.uiLanguage};settingsPicker?.syncExternal(syncPayload),modalPicker?.syncExternal(syncPayload)},destroy(){syncRaf&&cancelAnimationFrame(syncRaf),stopCalloutPoll(),observer?.disconnect(),observer=null,langObserver?.disconnect(),langObserver=null,boundSidebar?.removeEventListener?.("click",onSidebarCaptureClick,!0),boundSidebar=null,keyListenerAttached&&(window.removeEventListener("keydown",handleGlobalKeyDown),keyListenerAttached=!1),deactivateSettingsPane(),settingsPicker?.destroy(),settingsPicker=null,document.getElementById(NAV_ID)?.remove?.(),document.getElementById(NAV_WRAP_ID)?.remove?.(),document.getElementById(PANE_ID)?.remove?.(),document.getElementById(CALLOUT_ID)?.remove?.(),closeStudioDialog(),document.getElementById(EXTRA_CSS_ID)?.remove(),document.getElementById("agy-skins-picker-css")?.remove()}}}var HostEntries=class{constructor(){this._impl=createHostEntries()}start(){return this._impl.start()}update(opts){return this._impl.update(opts)}destroy(){return this._impl.destroy()}};var MENU_ID="agy-skins-context-menu",SUBMENU_ID="agy-skins-context-submenu",CTX_LABELS={en:{cut:"Cut",copy:"Copy",paste:"Paste",selectAll:"Select All",copyLink:"Copy Link"},zh:{cut:"剪切",copy:"复制",paste:"粘贴",selectAll:"全选",copyLink:"复制链接"}},NON_TEXT_INPUT_TYPES=new Set(["button","checkbox","color","file","hidden","image","radio","range","reset","submit"]),NON_MENU_ITEM_TYPES=new Set(["header","row","section-header","spacer"]),FALLBACK_ICON_BY_ID={copy:"content_copy","copy-selection":"content_copy","copy-link":"link",cut:"content_cut",paste:"content_paste","select-all":"select_all",rename:"edit",pin:"keep","mark-read":"mark_chat_unread",split:"splitscreen_vertical_add",stop:"stop_circle",archive:"archive",delete:"delete"},SVG_ICONS={content_copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',content_cut:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88"/><path d="M14.47 14.48 20 20"/><path d="M8.12 8.12 12 12"/>',content_paste:'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',select_all:'<rect x="5" y="5" width="14" height="14" rx="2" stroke-dasharray="3 2"/><path d="M9 9h6v6H9z"/>',edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',keep:'<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z"/>',mark_chat_unread:'<path d="M21 11.5V16a2 2 0 0 1-2 2H7l-4 4V6a2 2 0 0 1 2-2h9.5"/><circle cx="19" cy="5" r="3"/>',splitscreen_vertical_add:'<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/>',stop_circle:'<circle cx="12" cy="12" r="9"/><rect x="9" y="9" width="6" height="6" rx="1"/>',archive:'<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',delete:'<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',link:'<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',open_in_new:'<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.51 1H21a2 2 0 1 1 0 4h-.09c-.74-.02-1.25.4-1.51 1Z"/>',check:'<path d="M20 6 9 17l-5-5"/>',chevron_right:'<path d="m9 18 6-6-6-6"/>'};function isMacPlatform(){return typeof navigator>"u"?!1:/mac/i.test(navigator.platform||navigator.userAgent||"")}function formatAccelerator(accel){if(typeof accel!="string"||!accel.trim())return"";let isMac=isMacPlatform();return accel.replace(/CmdOrCtrl\+/gi,isMac?"⌘":"Ctrl+").replace(/Command\+/gi,"⌘").replace(/Control\+/gi,isMac?"⌃":"Ctrl+").replace(/Shift\+/gi,isMac?"⇧":"Shift+").replace(/Alt\+/gi,isMac?"⌥":"Alt+")}function findReactFiber(node){let cur=node?.nodeType===1?node:node?.parentElement||null;for(;cur;){try{let fk=Object.keys(cur).find(k=>k.startsWith("__reactFiber$"));if(fk&&cur[fk])return cur[fk]}catch{}cur=cur.parentElement||null}return null}var qiTypeCache=new WeakMap;function isQiComponentType(type){if(typeof type!="function")return!1;let cached=qiTypeCache.get(type);if(cached!==void 0)return cached;let matched=!1;try{let src=Function.prototype.toString.call(type);matched=/\bnativeOnly\b|\bdisableLegacyFallback\b|\ballowNativeBrowserMenu\b|\bcontextMenuSystem\b/.test(src)}catch{}return qiTypeCache.set(type,matched),matched}function isQiFiber(fiber){let p=fiber?.memoizedProps;return!p||typeof p!="object"||!("items"in p)?!1:(fiber.type?.name||fiber.type?.displayName||"")==="QI"||"nativeOnly"in p||"allowNativeBrowserMenu"in p||"disableLegacyFallback"in p||"legacyPopupFn"in p||isQiComponentType(fiber.type)}function isMenuCandidateList(list){return!Array.isArray(list)||list.length===0?!1:list.some(it=>it&&(it.type==="separator"||typeof it.label=="string"&&!NON_MENU_ITEM_TYPES.has(it.type)||typeof(it.onClick??it.click)=="function"))}function normalizeQiItems(rawItems,event){let resolved;try{resolved=typeof rawItems=="function"?rawItems(event):rawItems}catch{return[]}if(!Array.isArray(resolved)||!isMenuCandidateList(resolved))return[];let out=[];for(let item of resolved){if(!item||typeof item!="object"||NON_MENU_ITEM_TYPES.has(item.type))continue;if(item.type==="separator"){out.length>0&&out[out.length-1].type!=="separator"&&out.push({type:"separator"});continue}let subItems=Array.isArray(item.items)&&item.items.length?normalizeQiItems(item.items,event):null,onClick=typeof item.onClick=="function"?item.onClick:typeof item.click=="function"?item.click:null,type=item.type||(subItems?.length?"submenu":"item"),disabled=!!(item.disabled??(item.enabled!==void 0?!item.enabled:!1)??type==="label"),iconName=item.icon?.props?.name||FALLBACK_ICON_BY_ID[item.id]||null;out.push({id:item.id||"",label:typeof item.label=="string"?item.label:"",type,disabled:disabled||type==="label",checked:!!item.checked,destructive:!!item.destructive,accelerator:formatAccelerator(item.accelerator),iconName,onClick,items:subItems?.length?subItems:null})}for(;out.length>0&&out[out.length-1].type==="separator";)out.pop();return out}function isEditableElement(node){let el2=node?.nodeType===1?node:node?.parentElement||null;if(!el2)return null;if(typeof el2.closest=="function"){let candidate=el2.closest('textarea, input, [contenteditable="true"], [contenteditable=""]');candidate&&(el2=candidate)}let tag=(el2.tagName||"").toUpperCase();if(tag==="TEXTAREA")return el2.disabled?null:el2;if(tag==="INPUT"){let type=String(el2.type||"text").toLowerCase();return NON_TEXT_INPUT_TYPES.has(type)||el2.disabled?null:el2}return el2.isContentEditable?el2:null}function usesInDomPopup(qiFiber,target){if(!qiFiber||qiFiber.memoizedProps?.nativeOnly)return!1;let childProps=qiFiber.child?.memoizedProps;return!!(childProps&&typeof childProps=="object"&&"open"in childProps&&typeof childProps.onOpenChange=="function"&&!isEditableElement(target))}function hasQiWithinParentChain(fiber,maxHops=3){let cur=fiber;for(let i=0;i<=maxHops&&cur;i++,cur=cur.return)if(isQiFiber(cur))return!0;return!1}function createSvgIcon(name){let pathData=SVG_ICONS[name];if(!pathData)return null;let svg=document.createElementNS("http://www.w3.org/2000/svg","svg");return svg.setAttribute("viewBox","0 0 24 24"),svg.setAttribute("width","15"),svg.setAttribute("height","15"),svg.setAttribute("fill","none"),svg.setAttribute("stroke","currentColor"),svg.setAttribute("stroke-width","1.8"),svg.setAttribute("stroke-linecap","round"),svg.setAttribute("stroke-linejoin","round"),svg.setAttribute("aria-hidden","true"),svg.innerHTML=pathData,svg}async function writeTextWithFallback(text,execCopyFn){let copied=!1;if(typeof execCopyFn=="function")try{copied=!!execCopyFn()}catch{}if(typeof text=="string"&&text.length>0&&navigator?.clipboard?.writeText)try{await navigator.clipboard.writeText(text),copied=!0}catch{}return copied}function restoreRanges(ranges){if(!(!ranges?.length||typeof window>"u"||typeof window.getSelection!="function"))try{let sel=window.getSelection();if(!sel)return;sel.removeAllRanges();for(let r of ranges)sel.addRange(r)}catch{}}function restoreEditableSelection(el2,snap){if(!el2)return;try{el2.focus?.({preventScroll:!0})}catch{}let tag=(el2.tagName||"").toUpperCase();if((tag==="TEXTAREA"||tag==="INPUT")&&typeof snap?.start=="number"&&typeof snap?.end=="number")try{el2.setSelectionRange?.(snap.start,snap.end)}catch{}else snap?.ranges?.length&&restoreRanges(snap.ranges)}var ContextMenuController=class{constructor(options={}){this.enabled=options.enabled!==void 0?!!options.enabled:!0,this.isDark=options.isDark??!0,this.lang=options.lang==="zh"?"zh":"en",this.listenerAttached=!1,this.menuEl=null,this.submenuEl=null,this.activeOnClose=null,this.openSubmenuTrigger=null,this.dismissAc=null,this.highlightedIndex=-1,this.handleWindowContextMenu=this.onContextMenu.bind(this),this.enabled&&typeof window<"u"&&this.attachContextListener()}attachContextListener(){this.listenerAttached||typeof window>"u"||(window.addEventListener("contextmenu",this.handleWindowContextMenu,{capture:!0}),this.listenerAttached=!0)}detachContextListener(){!this.listenerAttached||typeof window>"u"||(window.removeEventListener("contextmenu",this.handleWindowContextMenu,{capture:!0}),this.listenerAttached=!1)}update(params={}){params.isDark!==void 0&&(this.isDark=!!params.isDark),params.lang!==void 0&&(this.lang=params.lang==="zh"?"zh":"en"),params.enabled!==void 0&&(this.enabled=!!params.enabled),this.enabled?this.attachContextListener():(this.close(),this.detachContextListener())}shouldSkipTarget(event,target){return!!(!target||event.shiftKey||typeof target.closest=="function"&&target.closest('.xterm, webview, iframe, [data-has-browser-hole="true"], #agy-skins-context-menu, #agy-skins-context-submenu'))}resolveTargetSpec(event,target){let f=findReactFiber(target);for(;f;){if(typeof f.memoizedProps?.onContextMenu=="function"&&!hasQiWithinParentChain(f,3))return{mode:"custom-handler"};if(isQiFiber(f)){let p=f.memoizedProps;if(p.disabled){f=f.return;continue}if(p.nativeOnly)break;if(usesInDomPopup(f,target))return{mode:"native-in-dom"};let items=normalizeQiItems(p.items,event);if(items.length>0)return{mode:"qi",fiber:f,props:p,items}}f=f.return}let editable=isEditableElement(target);return editable?{mode:"editable",editable}:{mode:"workbench",target}}buildEditableItems(el2){let tag=(el2.tagName||"").toUpperCase(),isInput=tag==="TEXTAREA"||tag==="INPUT",readOnly=!!el2.readOnly,mac=isMacPlatform(),selectedText="",snap={start:0,end:0,ranges:[]};if(isInput){let start=Number(el2.selectionStart??0),end=Number(el2.selectionEnd??start);snap={start,end,ranges:[]},selectedText=typeof el2.value=="string"&&end>start?el2.value.slice(start,end):""}else if(typeof window<"u"&&typeof window.getSelection=="function"){let sel=window.getSelection(),ranges=[];if(sel){for(let i=0;i<sel.rangeCount;i++){let r=sel.getRangeAt(i);ranges.push(typeof r?.cloneRange=="function"?r.cloneRange():r)}selectedText=sel.toString()||""}snap={start:0,end:0,ranges}}let hasSelection=selectedText.length>0,hasContent=isInput?!!el2.value?.length:!!el2.textContent?.length,labels=CTX_LABELS[this.lang]||CTX_LABELS.en;return[{id:"cut",label:labels.cut,iconName:"content_cut",accelerator:mac?"⌘X":"Ctrl+X",disabled:readOnly||!hasSelection,onClick:async()=>{restoreEditableSelection(el2,snap);let beforeVal=isInput?el2.value:null;await writeTextWithFallback(selectedText,()=>document.execCommand?.("cut")),isInput&&el2.value===beforeVal&&snap.end>snap.start&&(typeof el2.setRangeText=="function"?el2.setRangeText("",snap.start,snap.end,"end"):(el2.value=el2.value.slice(0,snap.start)+el2.value.slice(snap.end),snap.end=snap.start,el2.setSelectionRange?.(snap.start,snap.start)),el2.dispatchEvent(new Event("input",{bubbles:!0})))}},{id:"copy",label:labels.copy,iconName:"content_copy",accelerator:mac?"⌘C":"Ctrl+C",disabled:!hasSelection,onClick:async()=>{restoreEditableSelection(el2,snap),await writeTextWithFallback(selectedText,()=>document.execCommand?.("copy"))}},{id:"paste",label:labels.paste,iconName:"content_paste",accelerator:mac?"⌘V":"Ctrl+V",disabled:readOnly,onClick:async()=>{let text="";try{text=await navigator?.clipboard?.readText?.()??""}catch{text=""}if(restoreEditableSelection(el2,snap),!text){try{document.execCommand?.("paste")}catch{}return}let inserted=!1;try{inserted=!!document.execCommand?.("insertText",!1,text)}catch{}if(!inserted&&isInput){if(typeof el2.setRangeText=="function")el2.setRangeText(text,snap.start,snap.end,"end");else{el2.value=el2.value.slice(0,snap.start)+text+el2.value.slice(snap.end);let caret=snap.start+text.length;el2.setSelectionRange?.(caret,caret)}el2.dispatchEvent(new Event("input",{bubbles:!0}))}}},{type:"separator"},{id:"select-all",label:labels.selectAll,iconName:"select_all",accelerator:mac?"⌘A":"Ctrl+A",disabled:!hasContent,onClick:()=>{try{el2.focus?.({preventScroll:!0})}catch{}if(isInput){try{el2.select?.()}catch{}return}if(typeof document.createRange=="function"&&typeof window.getSelection=="function")try{let range=document.createRange();range.selectNodeContents(el2);let sel=window.getSelection();sel?.removeAllRanges(),sel?.addRange(range)}catch{}}}]}buildWorkbenchItems(target){let mac=isMacPlatform(),selText="",ranges=[];if(typeof window<"u"&&typeof window.getSelection=="function"){let sel=window.getSelection();if(sel){selText=sel.toString()||"";for(let i=0;i<sel.rangeCount;i++){let r=sel.getRangeAt(i);ranges.push(typeof r?.cloneRange=="function"?r.cloneRange():r)}}}let labels=CTX_LABELS[this.lang]||CTX_LABELS.en,items=[{id:"copy",label:labels.copy,iconName:"content_copy",accelerator:mac?"⌘C":"Ctrl+C",disabled:selText.length===0,onClick:async()=>{restoreRanges(ranges);let ok=!1;try{ok=!!document.execCommand?.("copy")}catch{}if((!ok||navigator?.clipboard?.writeText)&&!ok&&navigator?.clipboard?.writeText)try{await navigator.clipboard.writeText(selText)}catch{}}}],anchor=typeof target?.closest=="function"?target.closest("a[href]"):null,href=anchor?.getAttribute?.("href")||"";if(anchor&&href&&!href.trim().toLowerCase().startsWith("javascript:")){let resolvedHref=anchor.href||href;items.push({id:"copy-link",label:labels.copyLink,iconName:"link",onClick:async()=>{await writeTextWithFallback(resolvedHref,null)}})}return items}onContextMenu(event){if(!this.enabled||typeof document>"u"||!document.body)return;let target=event?.target?.nodeType===1?event.target:event?.target?.parentElement||null;if(this.shouldSkipTarget(event,target))return;let spec=this.resolveTargetSpec(event,target);if(spec.mode==="custom-handler"||spec.mode==="native-in-dom"){this.close();return}let items=[],onClose=null;if(spec.mode==="qi"){try{spec.props.onOpenChange?.(!0)}catch{}items=spec.items,onClose=()=>{try{spec.props.onOpenChange?.(!1)}catch{}}}else spec.mode==="editable"?items=this.buildEditableItems(spec.editable):items=this.buildWorkbenchItems(target);if(!items.length)return;event.preventDefault(),event.stopPropagation(),typeof event.stopImmediatePropagation=="function"&&event.stopImmediatePropagation();let clientX=Number.isFinite(event.clientX)?event.clientX:16,clientY=Number.isFinite(event.clientY)?event.clientY:16;this.open({items,x:clientX,y:clientY,onClose})}renderMenuList(container,items,{isSubmenu=!1}={}){container.innerHTML="";for(let item of items){if(item.type==="separator"){let sep=document.createElement("div");sep.className="agy-skins-ctx-sep",sep.setAttribute("role","separator"),container.appendChild(sep);continue}let btn=document.createElement("button");btn.type="button",btn.className="agy-skins-ctx-item agy-overlay-item",btn.setAttribute("role","menuitem"),item.id&&(btn.dataset.itemId=item.id),item.disabled&&(btn.disabled=!0,btn.setAttribute("aria-disabled","true"),btn.dataset.disabled="true"),item.destructive&&(btn.dataset.destructive="true"),item.items?.length&&btn.setAttribute("aria-haspopup","menu");let iconWrap=document.createElement("span");iconWrap.className="agy-skins-ctx-icon";let iconName=item.checked?"check":item.iconName,svg=iconName?createSvgIcon(iconName):null;svg&&iconWrap.appendChild(svg),btn.appendChild(iconWrap);let labelSpan=document.createElement("span");if(labelSpan.className="agy-skins-ctx-label",labelSpan.textContent=item.label||"",btn.appendChild(labelSpan),item.accelerator){let accelSpan=document.createElement("span");accelSpan.className="agy-skins-ctx-shortcut",accelSpan.textContent=item.accelerator,btn.appendChild(accelSpan)}if(item.items?.length){let arrowWrap=document.createElement("span");arrowWrap.className="agy-skins-ctx-arrow";let arrowSvg=createSvgIcon("chevron_right");arrowSvg&&arrowWrap.appendChild(arrowSvg),btn.appendChild(arrowWrap)}btn.addEventListener("pointerdown",ev=>{ev.preventDefault(),ev.stopPropagation()}),btn.addEventListener("mousedown",ev=>{ev.preventDefault(),ev.stopPropagation()}),item.disabled||(btn.addEventListener("pointerenter",()=>{this.setHighlightedButton(container,btn),isSubmenu||(item.items?.length?this.openSubmenu(btn,item.items):this.closeSubmenu())}),btn.addEventListener("click",ev=>{if(ev.preventDefault(),ev.stopPropagation(),item.items?.length){this.openSubmenu(btn,item.items);return}let fn=item.onClick;if(this.close(),typeof fn=="function")try{fn()}catch{}})),container.appendChild(btn)}}setHighlightedButton(container,activeBtn){let buttons=container.querySelectorAll(".agy-skins-ctx-item");for(let b of buttons)b===activeBtn?b.dataset.highlighted="true":delete b.dataset.highlighted}positionElement(el2,x,y,anchorRect=null){let vw=typeof window<"u"&&window.innerWidth?window.innerWidth:1280,vh=typeof window<"u"&&window.innerHeight?window.innerHeight:800;el2.style.left=`${x}px`,el2.style.top=`${y}px`;let rect=el2.getBoundingClientRect?.()||{width:180,height:140},w=rect.width||180,h=rect.height||140,left=x,top=y;anchorRect?(anchorRect.right+4+w<=vw-8?left=anchorRect.right+4:left=Math.max(8,anchorRect.left-w-4),top=Math.min(anchorRect.top-4,vh-h-8)):(left+w>vw-8&&(left=vw-w-8),top+h>vh-8&&(top=vh-h-8)),left=Math.max(8,Math.min(left,Math.max(8,vw-w-8))),top=Math.max(8,Math.min(top,Math.max(8,vh-h-8))),el2.style.left=`${Math.round(left)}px`,el2.style.top=`${Math.round(top)}px`}openSubmenu(triggerBtn,subItems){if(!document.body||!subItems?.length)return;this.openSubmenuTrigger&&this.openSubmenuTrigger!==triggerBtn&&delete this.openSubmenuTrigger.dataset.submenuOpen,this.openSubmenuTrigger=triggerBtn,triggerBtn.dataset.submenuOpen="true",this.submenuEl||(this.submenuEl=document.createElement("div"),this.submenuEl.id=SUBMENU_ID,this.submenuEl.dataset.testid=SUBMENU_ID,this.submenuEl.className="agy-overlay agy-skins-context-menu agy-skins-context-submenu",this.submenuEl.setAttribute("role","menu"),this.submenuEl.addEventListener("contextmenu",ev=>{ev.preventDefault(),ev.stopPropagation()}),document.body.appendChild(this.submenuEl)),this.renderMenuList(this.submenuEl,subItems,{isSubmenu:!0});let anchorRect=triggerBtn.getBoundingClientRect?.()||{left:100,right:260,top:100};this.positionElement(this.submenuEl,anchorRect.right+4,anchorRect.top-4,anchorRect)}closeSubmenu(){this.openSubmenuTrigger&&(delete this.openSubmenuTrigger.dataset.submenuOpen,this.openSubmenuTrigger=null),this.submenuEl&&(this.submenuEl.remove(),this.submenuEl=null)}moveHighlight(delta){let scope=this.submenuEl||this.menuEl;if(!scope)return;let enabledBtns=[...scope.querySelectorAll(".agy-skins-ctx-item:not([disabled])")];if(!enabledBtns.length)return;let curIdx=enabledBtns.findIndex(b=>b.dataset.highlighted==="true"),nextIdx=curIdx===-1?delta>=0?0:enabledBtns.length-1:(curIdx+delta+enabledBtns.length)%enabledBtns.length;this.setHighlightedButton(scope,enabledBtns[nextIdx])}open({items,x,y,onClose=null}){if(this.close(),!document.body||!items?.length)return;this.activeOnClose=typeof onClose=="function"?onClose:null;let menu=document.createElement("div");menu.id=MENU_ID,menu.dataset.testid=MENU_ID,menu.className="agy-overlay agy-skins-context-menu",menu.setAttribute("role","menu"),menu.addEventListener("contextmenu",ev=>{ev.preventDefault(),ev.stopPropagation()}),this.renderMenuList(menu,items,{isSubmenu:!1}),document.body.appendChild(menu),this.menuEl=menu,this.positionElement(menu,x,y,null);let ac=new AbortController;this.dismissAc=ac;let{signal}=ac,isInsideMenu=target=>!!(target&&(this.menuEl?.contains(target)||this.submenuEl?.contains(target))),onOutsidePointer=ev=>{isInsideMenu(ev.target)||this.close()},onKeyDown=ev=>{if(ev.key==="Escape"){ev.preventDefault(),ev.stopPropagation(),this.close();return}if(ev.key==="ArrowDown"){ev.preventDefault(),ev.stopPropagation(),this.moveHighlight(1);return}if(ev.key==="ArrowUp"){ev.preventDefault(),ev.stopPropagation(),this.moveHighlight(-1);return}if(ev.key==="ArrowRight"){let hi=this.menuEl?.querySelector('.agy-skins-ctx-item[data-highlighted="true"]');hi&&hi.getAttribute("aria-haspopup")==="menu"&&(ev.preventDefault(),ev.stopPropagation(),hi.click());return}if(ev.key==="ArrowLeft"&&this.submenuEl){ev.preventDefault(),ev.stopPropagation(),this.closeSubmenu();return}if(ev.key==="Enter"||ev.key===" "){let hi=(this.submenuEl||this.menuEl)?.querySelector('.agy-skins-ctx-item[data-highlighted="true"]:not([disabled])');hi&&(ev.preventDefault(),ev.stopPropagation(),hi.click())}},onScroll=ev=>{isInsideMenu(ev.target)||this.close()};window.addEventListener("pointerdown",onOutsidePointer,{capture:!0,signal}),window.addEventListener("mousedown",onOutsidePointer,{capture:!0,signal}),window.addEventListener("keydown",onKeyDown,{capture:!0,signal}),window.addEventListener("blur",()=>this.close(),{signal}),window.addEventListener("resize",()=>this.close(),{signal}),window.addEventListener("scroll",onScroll,{capture:!0,signal})}close(){this.dismissAc?.abort(),this.dismissAc=null,this.closeSubmenu(),this.menuEl&&(this.menuEl.remove(),this.menuEl=null),typeof document<"u"&&(document.getElementById(SUBMENU_ID)?.remove(),document.getElementById(MENU_ID)?.remove());let cb=this.activeOnClose;if(this.activeOnClose=null,typeof cb=="function")try{cb()}catch{}}destroy(){this.close(),this.detachContextListener()}};var OWNER=typeof __AGY_SKINS_OWNER__=="number"?__AGY_SKINS_OWNER__:Date.now(),HASH=typeof __AGY_SKINS_HASH__=="string"?__AGY_SKINS_HASH__:"dev";function teardownLegacyThemes(){try{globalThis.__AGY_MODAL_OBSERVER__?.disconnect?.(),globalThis.__AGY_MODAL_OBSERVER__=null,globalThis.__AGY_SHELL_RO__?.disconnect?.(),globalThis.__AGY_SHELL_RO__=null,globalThis.__AGY_SCROLL_AC__?.abort?.(),globalThis.__AGY_TICK_TIMER__&&(clearTimeout(globalThis.__AGY_TICK_TIMER__),globalThis.__AGY_TICK_TIMER__=0),globalThis.__AGY_TICK_RAF__&&(cancelAnimationFrame(globalThis.__AGY_TICK_RAF__),globalThis.__AGY_TICK_RAF__=0),globalThis.__AGY_SCENE_ENGINE__?.pause?.(),globalThis.__AGY_SCENE_ENGINE__=null,globalThis.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__?.()}catch{}if(typeof document<"u"){let oldVid=document.getElementById("agy-live-wp-layer")?.querySelector?.("video");if(oldVid)try{oldVid.pause(),oldVid.removeAttribute("src"),oldVid.load()}catch{}for(let legacyId of["antigravity-custom-theme-active","agy-live-wp-layer","agy-live-wp-video","agy-live-wp-scrim","agy-custom-theme-sidebar-btn","agy-custom-theme-settings-btn","agy-custom-theme-modal-backdrop","agy-wallpaper-backdrop"])document.getElementById(legacyId)?.remove();let shell=document.querySelector(".agy-shell");shell&&(delete shell.dataset?.agyHoleActive,shell.style?.removeProperty?.("--agy-hole-clip"),shell.style?.removeProperty?.("--agy-l-glass-bg"),shell.style?.removeProperty?.("--agy-static-wp"))}}function createRuntime(){if(globalThis.__agySkinsRuntime&&typeof globalThis.__agySkinsRuntime.owner=="number"&&globalThis.__agySkinsRuntime.owner>OWNER)return"superseded";try{globalThis.__agySkinsRuntime?.dispose?.()}catch{}teardownLegacyThemes();let lastPayload=null,currentIsDark=detectIsDark(),currentHostLocale=detectHostUiLocale(),lastReportedHostLocale="",hostLangObserver=null,glass=new GlassController,fonts=new FontController,fx=new FxOverlay,parallax=new ParallaxController,themeFollow=new ThemeFollowController,titlebar=new TitlebarController,hostEntries=new HostEntries,contextMenu=new ContextMenuController({enabled:!1}),backdrop=new BackdropManager({onMediaEnd:()=>{let origin=lastPayload?.runtimeOrigin,token=lastPayload?.runtimeToken;!origin||!token||fetch(`${origin}/runtime-event`,{method:"POST",headers:{"Content-Type":"application/json","x-agy-runtime-token":token},body:JSON.stringify({type:"videoEnd"})}).catch(()=>{})}}),lastCoreVisualKey="",lastVisualWasPreview=!1,bodyReadyListener=null,clearBodyReadyListener=()=>{!bodyReadyListener||typeof document>"u"||(document.removeEventListener("DOMContentLoaded",bodyReadyListener),document.removeEventListener("readystatechange",bodyReadyListener),typeof window<"u"&&window.removeEventListener("load",bodyReadyListener),bodyReadyListener=null)},buildFlatSceneProps=cfg=>{let out={},props=cfg?.weSelection?.properties;if(Array.isArray(props))for(let p of props)p&&typeof p.name=="string"&&p.value!==void 0&&p.value!==null&&(out[p.name]=p.value);let selId=cfg?.weSelection?.id,overrides=selId&&cfg?.userProps&&typeof cfg.userProps=="object"?cfg.userProps[selId]:null;if(overrides&&typeof overrides=="object"&&!Array.isArray(overrides))for(let[k,v]of Object.entries(overrides))v!=null&&(out[k]=v);return out},applyVisuals=(cfg,res,nowPlaying=null,{isPreview=!1}={})=>{if(typeof document>"u"||!document.body)return!1;let isDark=detectIsDark();currentIsDark=isDark,backdrop.setMediaSnapshot(nowPlaying);let effectiveSlideMs=Number(cfg.pictureSlideSeconds)>0?Math.round(Number(cfg.pictureSlideSeconds)*1e3):cfg.weSelection?.slideIntervalMs,coreKey=JSON.stringify({cfg,src:res.resolvedSrc||null,preview:res.previewUrl||null,sceneDir:res.scenePayload?.dir||null,weAssets:!!res.scenePayload?.weAssetsAvailable,isDark});if(coreKey===lastCoreVisualKey&&(isPreview||!lastVisualWasPreview))return!0;let active=cfg.wallpaperEnabled===!0&&!!res.resolvedSrc,sceneProps=buildFlatSceneProps(cfg);return backdrop.update({enabled:active,type:cfg.wallpaperType,src:res.resolvedSrc,scenePayload:res.scenePayload,webPreview:res.previewUrl,blur:cfg.wallpaperBlur,occlusion:cfg.maskOcclusion,isDark,mode:cfg.wallpaperMode,fit:cfg.wallpaperFit,opacity:cfg.wallpaperOpacity,pauseOnHidden:cfg.pauseOnHidden,pauseOnBlur:cfg.pauseOnBlur,pauseOnBattery:cfg.pauseOnBattery,sound:cfg.wallpaperSound,volume:cfg.wallpaperVolume,playbackRate:cfg.videoPlaybackRate,sceneLive:cfg.sceneLive,sceneLiveFps:cfg.sceneLiveFps,sceneAutoQuality:cfg.sceneAutoQuality,sceneRenderDpr:cfg.sceneRenderDpr,sceneVideoTexScale:cfg.sceneVideoTexScale,liveBootDelay:cfg.liveBootDelay,slides:res.slides,slideIntervalMs:effectiveSlideMs,transition:cfg.wallpaperTransition,transitionDir:cfg.wallpaperTransitionDir,transitionSpeed:cfg.wallpaperTransitionSpeed,brightness:cfg.backgroundBrightness,contrast:cfg.backgroundContrast,saturate:cfg.backgroundSaturate,flip:cfg.wallpaperFlip,layerPositionX:cfg.layerPositionX,layerPositionY:cfg.layerPositionY,layerScale:cfg.layerScale,userProps:cfg.userProps,sceneProps,paused:cfg.wallpaperPaused===!0,browserHoleCutout:cfg.browserHoleCutout}),glass.update({enabled:active,glassTransparency:cfg.panelGlass,bubbleOpacity:cfg.bubbleOpacity,composerFrost:cfg.composerFrost,surfaceFrost:cfg.surfaceFrost,saturation:cfg.glassSaturation,border:cfg.glassBorder,highlight:cfg.glassHighlight,accent:cfg.accent,glassColor:cfg.glassColor,glassDarkSeparate:cfg.glassDarkSeparate,glassFidelity:cfg.glassFidelity,chatGlassFidelity:cfg.chatGlassFidelity,settingsWindowTransparency:cfg.settingsWindowTransparency,settingsWindowBlur:cfg.settingsWindowBlur,sidebarGlass:cfg.sidebarGlass,sidebarFollowGlobal:cfg.sidebarFollowGlobal,sidebarBlur:cfg.sidebarBlur,sidebarAlpha:cfg.sidebarAlpha,sidebarColor:cfg.sidebarColor,leftSidebarGlass:cfg.leftSidebarGlass,leftSidebarCornerRadius:cfg.leftSidebarCornerRadius,leftSidebarSquareTL:cfg.leftSidebarSquareTL,leftSidebarSquareTR:cfg.leftSidebarSquareTR,leftSidebarSquareBR:cfg.leftSidebarSquareBR,leftSidebarSquareBL:cfg.leftSidebarSquareBL,rightSidebarCornerRadius:cfg.rightSidebarCornerRadius,rightSidebarSquareTL:cfg.rightSidebarSquareTL,rightSidebarSquareTR:cfg.rightSidebarSquareTR,rightSidebarSquareBR:cfg.rightSidebarSquareBR,rightSidebarSquareBL:cfg.rightSidebarSquareBL,titlebarGlass:cfg.titlebarGlass,wallpaperEnabled:active,glassEnabled:cfg.glassEnabled!==!1,sidebarFullClear:cfg.sidebarFullClear===!0,thinkingMode:cfg.thinkingMode,floaterSolidBase:cfg.floaterSolidBase!==!1,settingsMaskStrength:cfg.settingsMaskStrength,glassMode:cfg.glassMode,leftSidebarTransparency:cfg.leftSidebarTransparency,leftSidebarBlur:cfg.leftSidebarBlur,titlebarTransparency:cfg.titlebarTransparency,titlebarBlur:cfg.titlebarBlur,sidebarContentAlpha:cfg.sidebarContentAlpha,sidebarContentColor:cfg.sidebarContentColor,conversationColor:cfg.conversationColor,settingsWindowColor:cfg.settingsWindowColor,isPreview,isDark}),fonts.update(cfg),fx.update(cfg),parallax.update({...cfg,wallpaperEnabled:active}),themeFollow.update({enabled:active&&cfg.themeFollow===!0,previewUrl:res.previewUrl,isDark}),titlebar.update({enabled:active,isDark}),currentHostLocale=detectHostUiLocale()||currentHostLocale,contextMenu.update({enabled:!!(active||cfg.glassEnabled!==!1),isDark,lang:resolveLanguage(cfg.uiLanguage||"auto",lastPayload?.systemLocale||"",currentHostLocale)}),lastCoreVisualKey=coreKey,lastVisualWasPreview=isPreview,!0},previewRaf=0,pendingPreviewCfg=null,reportHostLocale=(payload,locale)=>{let clean=typeof locale=="string"?locale.trim():"";if(!clean||clean===lastReportedHostLocale)return;let origin=payload?.runtimeOrigin,token=payload?.runtimeToken;!origin||!token||typeof fetch!="function"||(lastReportedHostLocale=clean,fetch(`${origin}/runtime-event`,{method:"POST",headers:{"Content-Type":"application/json","x-agy-runtime-token":token},body:JSON.stringify({type:"hostLocale",locale:clean})}).catch(()=>{}))},ensureHostLangObserver=()=>{hostLangObserver||typeof MutationObserver!="function"||typeof document>"u"||!document.documentElement||(hostLangObserver=new MutationObserver(()=>{let nextLocale=detectHostUiLocale();if(!nextLocale||nextLocale===currentHostLocale)return;currentHostLocale=nextLocale;let cfg=lastPayload?.config||{};contextMenu.update({lang:resolveLanguage(cfg.uiLanguage||"auto",lastPayload?.systemLocale||"",currentHostLocale)}),hostEntries.update({hostLocale:currentHostLocale,config:cfg,systemLocale:lastPayload?.systemLocale}),reportHostLocale(lastPayload,currentHostLocale)}),hostLangObserver.observe(document.documentElement,{attributes:!0,attributeFilter:["lang"]}))},scheduleWhenBodyReady=()=>{typeof document>"u"||document.body||bodyReadyListener||(bodyReadyListener=()=>{document.body&&(clearBodyReadyListener(),watcher.start(),hostEntries.start(),ensureHostLangObserver(),lastPayload&&applyAll(lastPayload))},document.addEventListener("DOMContentLoaded",bodyReadyListener),document.addEventListener("readystatechange",bodyReadyListener),typeof window<"u"&&window.addEventListener("load",bodyReadyListener))},applyAll=(payload,{isPreview=!1}={})=>{if(!payload||typeof payload!="object")return!1;if(lastPayload=payload,typeof document>"u"||!document.body)return scheduleWhenBodyReady(),!1;clearBodyReadyListener(),watcher.start(),ensureHostLangObserver(),currentHostLocale=detectHostUiLocale()||currentHostLocale;let cfg=payload.config||{},res=payload.resolved||{},visualApplied=applyVisuals(cfg,res,payload.nowPlaying||null,{isPreview:!!isPreview});if(hostEntries.update({studioUrl:payload.studioUrl,runtimeOrigin:payload.runtimeOrigin,studioToken:payload.studioToken,systemLocale:payload.systemLocale,hostLocale:currentHostLocale,cdp:payload.cdp,version:payload.version,update:payload.update,shortcutEnabled:cfg.studioShortcut!==!1,config:cfg}),reportHostLocale(payload,currentHostLocale),payload.runtimeOrigin&&payload.runtimeToken&&typeof fetch=="function"){let slotList=[...document.querySelectorAll("[data-slot]")].map(el2=>el2.getAttribute("data-slot")?.trim()).filter(Boolean),uniqueSlots=[...new Set(slotList)],key=uniqueSlots.join("|");uniqueSlots.length&&window.__AGY_SKINS_LAST_SLOTS__!==key&&(window.__AGY_SKINS_LAST_SLOTS__=key,fetch(`${payload.runtimeOrigin}/runtime-event`,{method:"POST",headers:{"Content-Type":"application/json","x-agy-runtime-token":payload.runtimeToken},body:JSON.stringify({type:"slots",slots:uniqueSlots})}).catch(()=>{}))}return visualApplied},watcher=new ThemeWatcher(isDark=>{isDark!==currentIsDark&&(currentIsDark=isDark,lastPayload&&applyAll(lastPayload))});typeof document<"u"&&document.body?(watcher.start(),ensureHostLangObserver()):scheduleWhenBodyReady(),hostEntries.start();let api={owner:OWNER,hash:HASH,readState(callerOwner){if(typeof callerOwner=="number"&&callerOwner<OWNER)return"superseded";let cfg=lastPayload?.config||{},res=lastPayload?.resolved||{},backdropExpected=cfg.wallpaperEnabled===!0&&!!res.resolvedSrc,glassExpected=backdropExpected||cfg.glassEnabled!==!1,mounted=!!(lastPayload&&typeof document<"u"&&document.body&&(!glassExpected||document.body.getAttribute("data-agy-skins-active")==="true")&&(!backdropExpected||document.getElementById("agy-skins-backdrop-root")));return{ok:!0,owner:OWNER,hash:HASH,active:!!lastPayload,mounted}},apply(payload,callerOwner,isPreview=!1){return typeof callerOwner=="number"&&callerOwner<OWNER?"superseded":applyAll(payload,{isPreview:!!isPreview})?{ok:!0,owner:OWNER}:!1},previewConfig(nextCfg){return!lastPayload||!nextCfg||typeof nextCfg!="object"?!1:(pendingPreviewCfg={...lastPayload.config||{},...nextCfg},lastPayload={...lastPayload,config:pendingPreviewCfg},previewRaf||(previewRaf=(typeof requestAnimationFrame=="function"?requestAnimationFrame:cb=>setTimeout(cb,0))(()=>{previewRaf=0;let cfg=pendingPreviewCfg;pendingPreviewCfg=null,cfg&&lastPayload&&(applyVisuals(cfg,lastPayload.resolved||{},lastPayload.nowPlaying||null,{isPreview:!0}),hostEntries.update({config:cfg,hostLocale:currentHostLocale}))})),!0)},dispose(){clearBodyReadyListener(),previewRaf&&typeof cancelAnimationFrame=="function"&&cancelAnimationFrame(previewRaf),previewRaf=0,hostLangObserver?.disconnect(),hostLangObserver=null,watcher.destroy(),contextMenu.destroy(),hostEntries.destroy(),titlebar.destroy(),themeFollow.destroy(),parallax.destroy(),fx.destroy(),fonts.destroy(),glass.destroy(),backdrop.destroy(),globalThis.__agySkinsRuntime===api&&delete globalThis.__agySkinsRuntime}};return globalThis.__agySkinsRuntime=api,api}createRuntime();})();
