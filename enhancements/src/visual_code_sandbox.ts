import {observe_content_zoom} from './workspace_content_zoom';
import {readable_svg_width,reading_vector_font} from './reading_vector_size';
import {mermaid_theme_options} from './reading_mermaid_theme';

type visual_payload={source:string;theme:Record<string,unknown>;dark:boolean;foreground:string;background:string;font:number};
type visual_result={load?:boolean; height?:number;svg?:string;error?:string;ready?:boolean;capture?:number};
const assets=new Map<string,Promise<string>>();

/** Only allow-listed bundled assets enter the document; author content never selects a path. */
export async function read_visual_asset(name:string):Promise<string>{
 const known=/^(?:(?:svg|html|html_live|javascript_live|react|mermaid|graphviz|wavedrom|vega|vega_lite|echarts|plantuml|flow|sequence)\.js|math\.css)$/u;
 if(!known.test(name))throw Error('Unknown visual asset');
 let loading=assets.get(name);if(loading)return loading;
 const host=window as any;
 loading=(async()=>{
  if(!host.reqnode||!host._options?.userDataPath)throw Error('Local visual assets unavailable');
  const path=host.reqnode('path'),fs=host.reqnode('fs');
  return fs.promises.readFile(path.join(host._options.userDataPath,'typora_code','assets','visual',name),'utf8');
 })();
 assets.set(name,loading);loading.catch(()=>assets.delete(name));
 if(assets.size>4)assets.delete(assets.keys().next().value!);
 return loading;
}

// Typora measures the editable HTML. Keep libraries and author input out of srcdoc.
function visual_document(token:string,format:string):string{
 const vector=['svg','mermaid','graphviz','wavedrom','vega','vega_lite','echarts','plantuml','flow','sequence'].includes(format);
 const bootstrap=`(()=>{
  const token=${JSON.stringify(token)},send=value=>parent.postMessage({visual_code:token,...value},'*');
  const root=document.getElementById('root'),readable_width=${readable_svg_width.toString()};let font=0;
  const snapshot=()=>{const original=root.querySelector('svg');if(!original)return;
   const result=${format==='svg'}?original.cloneNode(true):original;if(${format==='svg'}){const style=getComputedStyle(original);result.style.color=style.color;result.style.font=style.font;
    const rect=original.getBoundingClientRect(),width=parseFloat(original.style.width);if(original.style.width.endsWith('px')&&width>0&&rect.width>0){result.setAttribute('width',String(width));result.setAttribute('height',String(width*rect.height/rect.width));}}
   return new XMLSerializer().serializeToString(result);};
  addEventListener('message',event=>{if(event.source===parent&&event.data?.visual_code===token&&event.data.capture)send({capture:event.data.capture,svg:snapshot()});});
  const fit=()=>{if(!${vector})return;for(const svg of root.querySelectorAll('svg')){
   if(svg.ownerSVGElement)continue;const width=svg.width.baseVal,box=svg.viewBox.baseVal;
   const natural=svg.hasAttribute('width')&&width.unitType!==2&&width.value>0?width.value:box.width;
   if(Number.isFinite(natural)&&natural>0)svg.style.width=natural+'px';
   const readable=readable_width(svg,font);if(readable)svg.style.width=readable+'px';
   svg.style.maxWidth='100%';svg.style.height='auto';svg.style.display='block';
  }};
  addEventListener('message',event=>{if(event.source===parent&&event.data?.visual_code===token&&Number.isFinite(event.data.font)&&event.data.font>0){font=event.data.font;fit();measure();}});
  let last=0;
  const measure=()=>{const height=Math.max(1,Math.ceil(Math.max(root.getBoundingClientRect().height,root.scrollHeight)));if(height!==last){last=height;send({height});}};
  addEventListener('error',event=>send({error:event.message}));
  addEventListener('unhandledrejection',event=>send({error:String(event.reason)}));
  const load=event=>{
   if(event.source!==parent||event.data?.visual_code!==token||typeof event.data.library!=='string')return;
   removeEventListener('message',load);
   const {library,payload}=event.data;
   const script=document.createElement('script');
   script.textContent=library;document.head.append(script);script.remove();
   document.body.style.color=payload.foreground;
   if(!font)font=payload.font;
   new ResizeObserver(measure).observe(root);
   Promise.resolve().then(()=>globalThis.render_visual(payload,root)).then(()=>{fit();measure();send({ready:true,svg:snapshot()});}).catch(error=>send({error:String(error.message||error)}));
  };
  addEventListener('message',load);
  send({load:true});
 })();`;
 return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><style>html,body{margin:0;padding:0;overflow:${vector?'hidden':'auto'};background:transparent;font:14px system-ui}#root{display:flow-root;box-sizing:border-box;padding:${vector?0:8}px;min-height:${vector?0:64}px;overflow:${vector?'visible':'auto'}}svg{max-width:100%;height:auto}img{max-width:100%}</style><div id="root"></div><script>${bootstrap}</script>`;
}

/** Opaque origin and allow-scripts alone prevent host DOM/Node/storage access. */
export function create_visual_sandbox(container:HTMLElement,format:string,source:string,on_result:(value:visual_result)=>void){
 const frame=document.createElement('iframe');frame.className='visual-code-frame';frame.title=format;
 frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('referrerpolicy','no-referrer');
 frame.setAttribute('allow','camera \'none\'; microphone \'none\'; geolocation \'none\'; clipboard-read \'none\'; clipboard-write \'none\'');
 const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),value=>value.toString(16).padStart(2,'0')).join('');let disposed=false,requested=false,timer=0,serial=0;const captures=new Map<number,(svg:string|undefined)=>void>();
 const receive=(event:MessageEvent)=>{
  if(disposed||event.source!==frame.contentWindow||event.data?.visual_code!==token)return;
  const value=event.data as visual_result;
  if(value.load===true){
   if(requested)return;
   requested=true;
   void read_visual_asset(format+'.js').then(library=>{
    if(!disposed)frame.contentWindow?.postMessage({visual_code:token,library,payload},'*');
   }).catch(error=>{if(!disposed){clearTimeout(timer);on_result({error:String(error.message||error)});}});
   return;
  }
  if(value.capture){const resolve=captures.get(value.capture);captures.delete(value.capture);resolve?.(typeof value.svg==='string'&&value.svg.length<8_000_000?value.svg:undefined);return;}
  if(value.ready||value.error)clearTimeout(timer);
  if(typeof value.height==='number'&&Number.isFinite(value.height))frame.style.height=`${Math.max(1,Math.ceil(value.height))}px`;
  on_result({ready:value.ready===true,svg:typeof value.svg==='string'&&value.svg.length<8_000_000?value.svg:undefined,error:typeof value.error==='string'?value.error.slice(0,1000):undefined});
 };
 window.addEventListener('message',receive);container.append(frame);
 const style=getComputedStyle(container),theme=mermaid_theme_options();
 const payload:visual_payload={source,theme,dark:theme.theme==='dark',foreground:style.color,background:style.backgroundColor,font:reading_vector_font(container)};
 timer=window.setTimeout(()=>{if(!disposed){frame.remove();on_result({error:'Rendering timed out'});}},30000);
 frame.srcdoc=visual_document(token,format);
 let font_frame=0;const sync_font=()=>{if(!font_frame)font_frame=requestAnimationFrame(()=>{font_frame=0;if(!disposed)frame.contentWindow?.postMessage({visual_code:token,font:reading_vector_font(container)},'*');});};
 const release_font=observe_content_zoom(sync_font),resize=new ResizeObserver(sync_font);resize.observe(container);
 return {frame,capture():Promise<string|undefined>{if(disposed)return Promise.resolve(undefined);const id=++serial;return new Promise(resolve=>{const timeout=setTimeout(()=>{captures.delete(id);resolve(undefined);},2000);captures.set(id,value=>{clearTimeout(timeout);resolve(value);});frame.contentWindow?.postMessage({visual_code:token,capture:id},'*');});},dispose(){if(disposed)return;disposed=true;release_font();cancelAnimationFrame(font_frame);resize.disconnect();for(const resolve of captures.values())resolve(undefined);captures.clear();clearTimeout(timer);window.removeEventListener('message',receive);frame.remove();}};
}
