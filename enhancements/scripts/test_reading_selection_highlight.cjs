// Use Chromium's own selections, custom highlights and open shadow trees.
const {app,BrowserWindow}=require('electron');
const {build}=require('esbuild');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const base=fs.mkdtempSync(path.join(os.tmpdir(),'typora_reader_selection_'));
app.setPath('userData',path.join(base,'profile'));
app.disableHardwareAcceleration();

async function exercise(){
  const checks=[],ok=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const settle=async()=>{await next();await next();await next();};
  const ranges=()=>[...CSS.highlights.get('typora-selection-match')||[]];
  const values=()=>ranges().map(item=>{
    const range=new Range();
    range.setStart(item.startContainer,item.startOffset);
    range.setEnd(item.endContainer,item.endOffset);
    return range.toString();
  });
  const select=async(node,from,to)=>{
    getSelection().setBaseAndExtent(node,from,node,to);
    await settle();
  };
  const root=document.querySelector('#write');
  root.innerHTML='<p>读代码读代码 Read reader read .+ .+</p><p>读<strong>代</strong>码</p><p>读</p><p>代码</p><button>读代码</button><p hidden>读代码</p><pre><code><span>Re</span><span>ad</span></code></pre>';
  const fence=root.appendChild(document.createElement('pre'));
  fence.className='CodeMirror CodeMirror-focused';
  fence.innerHTML='<span class="CodeMirror-selected"></span>';
  const text=root.firstChild.firstChild,initial=root.innerHTML;
  const binding=qa.bind_reading_selection_highlight();
  const search=new Highlight();
  CSS.highlights.set('preview-find-test',search);
  await select(text,3,0);
  ok(root.hasAttribute('data-typora-selection-matches')&&!root.querySelector('[data-typora-selection-matches]'),'Only the active reader owns highlight styling');
  // The matcher can publish a partial batch before reaching the formatted phrase.
  for(let i=0;i<20&&ranges().length<2;i++)await next();
  ok(values().join('|')==='读代码|读代码','Reverse selection finds adjacent and formatted phrases without crossing paragraphs');
  ok(getSelection().anchorOffset===3&&getSelection().focusOffset===0,'Selection direction and endpoints stay intact');
  const style=document.head.appendChild(document.createElement('style'));
  const swatch=document.body.appendChild(document.createElement('div'));
  for(const [mode,hex] of Object.entries({light:'#ADD6FF',dark:'#264F78',light_2026:'#0069CC40',dark_2026:'#276782dd'})){
    document.documentElement.dataset.workspaceCodeTheme=mode;
    style.textContent=palette.code_editor_state_css(mode);
    swatch.style.backgroundColor=hex;
    const active=getComputedStyle(swatch).backgroundColor;
    const match=getComputedStyle(root.querySelector('strong'),'::highlight(typora-selection-match)').backgroundColor;
    ok(active===match&&active===getComputedStyle(fence.firstChild).backgroundColor,mode+' inline matches have the active code selection color and alpha');
  }
  root.style.setProperty('--select-text-bg-color','#dae3ea');
  ok(getComputedStyle(root.querySelector('strong'),'::highlight(typora-selection-match)').backgroundColor==='rgb(218, 227, 234)',
    'An active prose selection follows the reading theme independently of fenced code');
  root.style.removeProperty('--select-text-bg-color');
  swatch.remove();style.remove();delete document.documentElement.dataset.workspaceCodeTheme;
  await select(text,7,11);
  ok(values().join('|')==='read|read|Read','Case-insensitive fragments and adjacent syntax tokens');
  ok(CSS.highlights.get('preview-find-test')===search&&CSS.highlights.get('typora-selection-match').priority<search.priority,'Independent Find layer keeps priority');
  const literal=text.data.indexOf('.+');
  await select(text,literal,literal+2);
  ok(values().join('|')==='.+','Regular expression syntax matches literally');
  await select(text,6,7);
  ok(!ranges().length,'Whitespace selection clears');
  await select(text,0,1);
  ok(ranges().length===3,'Single character matches');
  await select(text,2,2);
  ok(!root.hasAttribute('data-typora-selection-matches'),'No inherited highlight style in an idle reader');
  ok(!ranges().length&&root.innerHTML===initial,'Collapse clears without modifying markup');
  const extra=root.appendChild(document.createElement('p'));
  extra.textContent='q'.repeat(201)+' '+'q'.repeat(201);
  await select(extra.firstChild,0,200);
  ok(ranges().length===1,'Exactly 200 characters');
  await select(extra.firstChild,0,201);
  ok(!ranges().length,'Over the selection length limit');
  getSelection().setBaseAndExtent(text,0,extra.firstChild,2);
  await settle();
  ok(!ranges().length,'Cross-paragraph selection clears');
  await select(text,7,11);
  extra.textContent='read';
  await settle();
  ok(ranges().length===4,'Changing another block refreshes stale matches');
  const split=document.querySelector('.typ-markdown-preview');
  split.innerHTML='<p>Read Read</p>';
  await select(split.firstChild.firstChild,0,4);
  ok(ranges().length===1&&split.contains(ranges()[0].startContainer),'Split readers have separate scopes');
  const shadow=document.querySelector('aside').attachShadow({mode:'open'});
  shadow.innerHTML='<article id="write"><p>Read Read read</p></article>';
  const paragraph=shadow.querySelector('p');
  paragraph.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}));
  await select(paragraph.firstChild,0,4);
  ok(ranges().length===2&&ranges().every(r=>paragraph.contains(r.startContainer)),'Shadow reader selection stays in its document');
  text.parentElement.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}));
  await select(text,7,11);
  ok(ranges().length===4,'Main reader works again after leaving a shadow tree');
  const large=document.createDocumentFragment();
  for(let i=0;i<1000;i++){
    const p=document.createElement('p');
    p.textContent='单行内容 target passage '+i;
    large.appendChild(p);
  }
  root.replaceChildren(large);
  const first=root.firstChild.firstChild;
  await select(first,5,11);
  for(let i=0;i<60&&ranges().length!==999;i++)await next();
  ok(ranges().length===999&&ranges().at(-1).startContainer===root.lastChild.firstChild,'1000 paragraph scan reaches final block');
  const top=scrollY;
  for(let i=0;i<100;i++)getSelection().setBaseAndExtent(first,5,first,6+i%6);
  await select(first,0,2);
  for(let i=0;i<60&&ranges().length!==999;i++)await next();
  ok(ranges().length===999&&values().every(value=>value==='单行')&&top===scrollY,'Latest of 100 changes wins without scrolling');
  binding.reset();await settle();
  ok(!ranges().length,'Switching documents cancels marks');
  await select(first,5,11);
  binding.dispose();
  await select(first,0,2);
  ok(!ranges().length&&CSS.highlights.get('preview-find-test')===search,'Disposal leaves other highlights and no selection listener');
  return checks;
}

async function trusted_input(view){
  const page=view.webContents;
  const evaluate=code=>page.executeJavaScript(code);
  page.debugger.attach();
  const input=(name,params)=>page.debugger.sendCommand(name,params);
  await input('Emulation.setFocusEmulationEnabled',{enabled:true});
  const points=await evaluate(`(()=>{
    const reader=document.querySelector('#write');
    reader.innerHTML='<p>双向选择，双向选择，两处选择</p>';
    reader.style.font='28px sans-serif';
    window.binding=qa.bind_reading_selection_highlight();
    const range=document.createRange();
    range.setStart(reader.firstChild.firstChild,0);
    range.setEnd(reader.firstChild.firstChild,4);
    const r=range.getBoundingClientRect();
    return {x:r.left+1,y:r.top+r.height/2,end:r.right-1};
  })()`);
  const assert_selected=async(word,hits)=>{
    const result=await evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>
      resolve([getSelection().toString(),CSS.highlights.get('typora-selection-match')?.size])))))`);
    if(result[0]!==word||result[1]!==hits)throw Error('Trusted selection: '+JSON.stringify(result));
  };
  const mouse=(type,x)=>input('Input.dispatchMouseEvent',{type,x,y:points.y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
  await mouse('mousePressed',points.x);
  await mouse('mouseMoved',points.end);
  await mouse('mouseReleased',points.end);
  await assert_selected('双向选择',1);
  for(let i=0;i<2;i++){
    for(const type of ['keyDown','keyUp'])await input('Input.dispatchKeyEvent',{type,key:'ArrowLeft',code:'ArrowLeft',windowsVirtualKeyCode:37,modifiers:8});
  }
  await assert_selected('双向',1);
  await evaluate('binding.dispose();');
  page.debugger.detach();
  return ['Trusted Chinese drag in contenteditable','Trusted Shift+Left shrinks the active selection'];
}

app.whenReady().then(async()=>{
  const view=new BrowserWindow({show:false,webPreferences:{offscreen:true,backgroundThrottling:false}});
  const page=path.join(base,'test.html');
  fs.writeFileSync(page,'<!doctype html><meta charset="utf-8"><article id="write" contenteditable></article><section class="typ-markdown-preview"></section><aside></aside>');
  await view.loadFile(page);
  const bundle=await build({entryPoints:[path.join(__dirname,'../src/reading_selection_highlight.ts')],bundle:true,write:false,format:'iife',globalName:'qa'});
  const colors=await build({entryPoints:[path.join(__dirname,'../src/reading_code_editor_colors.ts')],bundle:true,write:false,format:'iife',globalName:'palette'});
  const checks=await view.webContents.executeJavaScript(colors.outputFiles[0].text+bundle.outputFiles[0].text+'\n('+exercise.toString()+')()');
  checks.push(...await trusted_input(view));
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks},null,2));
  console.log(JSON.stringify({status:'PASS',checks:checks.length}));
  view.destroy();app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
