// Test-only observer shared by the isolated native media fixtures and their image windows.
window.addEventListener('DOMContentLoaded', () => {
  const fs = reqnode('fs'), path = reqnode('path'), base = __CASE_ROOT__;
  const channel = new BroadcastChannel('typora-media-window-qa:' + base);
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const read = name => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8').replace(/^\uFEFF/, ''));
  const write = (name, value) => fs.writeFileSync(path.join(base, name), JSON.stringify(value, null, 2));
  const await_value = async (get, label, limit = 12000) => {
    const start = Date.now();
    while (Date.now() - start < limit) {
      const value = get();
      if (value) return value;
      await pause(45);
    }
    throw Error(label);
  };
  async function input(kind, options = {}) {
    const id = crypto.randomUUID();
    write('native_input_request.json', {id,kind,x:0,y:0,width:innerWidth,height:innerHeight,...options});
    return await_value(() => {
      try { const result = read('native_input_result.json'); return result.id === id && result; } catch { return false; }
    }, 'Native input response for ' + kind);
  }
  async function identify() {
    const previous = document.title, title = 'Image QA ' + crypto.randomUUID();
    try {
      document.title = title;
      let result;
      for (let i=0; i<8; i++) {
        result = await input('inspect_window', {window_title:title});
        if (result.delivered) return result.window;
        await pause(80);
      }
      throw Error('Private top-level window not found: ' + title);
    } finally { document.title = previous; }
  }
  const id = crypto.randomUUID(), live = new Set(), pending = new Map(), focus = [];
  let observing = false, native_window;
  const viewer = () => document.querySelector('.reading-media-viewer');
  const bounds = selector => viewer().querySelector(selector).getBoundingClientRect().toJSON();
  function snapshot() {
    const image = viewer().querySelector('img');
    return {
      id, hwnd:native_window.hwnd, width:image.naturalWidth, height:image.naturalHeight, viewport:[innerWidth,innerHeight],
      src:image.currentSrc, image:bounds('img'), canvas:bounds('.reading-media-canvas'), close:bounds('[data-action="close"]'),
      titlebar:document.querySelector('#top-titlebar')?.getBoundingClientRect().toJSON(),
      scale: Number(viewer().style.getPropertyValue('--reading-media-scale')),
      x:parseFloat(viewer().style.getPropertyValue('--reading-media-pan-x')),
      y:parseFloat(viewer().style.getPropertyValue('--reading-media-pan-y')), focus:focus.slice()
    };
  }
  async function after_parent_exit(args) {
    const {source_hwnd,checks,results} = args;
    try {
      let closed = false;
      for (let i=0; i<40&&!closed; i++) {
        await pause(120);
        closed = !(await input('inspect_window',{hwnd:source_hwnd})).delivered;
      }
      if (!closed) throw Error('The source window did not close');
      const before = snapshot();
      viewer().querySelector('[data-action="zoom-in"]').click();
      const after = snapshot();
      if (after.width !== before.width || !after.width || after.scale <= before.scale)
        throw Error('The remaining image failed to zoom after its parent closed');
      checks.push('The independent image still decodes and zooms after the source HWND closes');
      write('checks.json',{status:'PASS',checks,results,after_parent_exit:{width:after.width,scale:after.scale}});
    } catch (error) {
      write('checks.json',{status:'ERROR',checks,results,error:String(error.stack||error)});
    }
  }
  channel.onmessage = async event => {
    const message = event.data;
    if (message.ready) { live.add(message.ready); return; }
    if (message.gone) { live.delete(message.gone); return; }
    if (message.reply) { pending.get(message.reply)?.(message); return; }
    if (message.to !== id || !observing) return;
    try {
      let result;
      switch (message.action) {
        case 'snapshot': result = snapshot(); break;
        case 'zoom-in': viewer().querySelector('[data-action="zoom-in"]').click(); result=snapshot(); break;
        case 'sha256': {
          const data = await (await fetch(viewer().querySelector('img').currentSrc)).arrayBuffer();
          result = reqnode('crypto').createHash('sha256').update(new Uint8Array(data)).digest('hex'); break;
        }
        case 'after-parent-exit': setTimeout(() => void after_parent_exit(message.args),200); break;
        default: throw Error('Unknown fixture command');
      }
      channel.postMessage({reply:message.request,value:result});
    } catch(error) { channel.postMessage({reply:message.request,error:String(error.stack||error)}); }
  };
  async function call(to,action,args) {
    const request=crypto.randomUUID();
    let reply;
    pending.set(request, value => { reply=value; });
    try {
      channel.postMessage({to,action,args,request});
      await await_value(() => reply,'Image window did not answer '+action);
      if (reply.error) throw Error(reply.error);
      return reply.value;
    } finally { pending.delete(request); }
  }
  async function next(previous=[]) {
    return await_value(() => [...live].find(token => !previous.includes(token)), 'A new image window did not become ready');
  }
  async function native(to,kind,options={}) {
    const state=await call(to,'snapshot');
    const result=await input(kind, {hwnd:state.hwnd,width:state.viewport[0],height:state.viewport[1],...options});
    if (!result.delivered) throw Error('Native window rejected '+kind);
    return result.window;
  }
  async function close(to,escape=false) {
    const state=await call(to,'snapshot');
    if (escape) await native(to,'key',{key:27});
    else await native(to,'click',{x:state.close.x+state.close.width/2,y:state.close.y+state.close.height/2});
    for(let i=0;i<20;i++){
      if(!(await input('inspect_window',{hwnd:state.hwnd})).delivered){live.delete(to);return;}
      await pause(100);
    }
    throw Error('Image window did not close');
  }
  window.media_window_qa = {input,identify,call,native,close,next,list:()=>[...live]};
  const poll=setInterval(async () => {
    if (document.documentElement.dataset.typoraCodeImageWindow!=='ready' || !viewer()?.querySelector('img')?.naturalWidth) return;
    clearInterval(poll);
    try {
      native_window=await identify();
      const record=e=>focus.push({type:e.type,trusted:e.isTrusted,focused:document.hasFocus()});
      window.addEventListener('blur',record); window.addEventListener('focus',record);
      observing=true; channel.postMessage({ready:id});
      window.addEventListener('pagehide',()=>channel.postMessage({gone:id}),{once:true});
    } catch(error) { write('child_probe_error.json',{error:String(error.stack||error)}); }
  },80);
});
