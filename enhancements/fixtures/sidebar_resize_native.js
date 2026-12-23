// R071.6 / R071.11: trusted container and activity drags in the isolated native host.
(async () => {
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__;
 const core=window[Symbol.for('typora-code:workspace')], files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
 const checks=[],samples=[],cleanup=[],pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const wait=async(test,label)=>{for(let i=0;i<600;i++){if(test())return;await pause(25);}throw Error(label);};
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 const baseline=fs.existsSync(path.join(base,'baseline')),now=()=>performance.now();
 const p95=values=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1];
 let current,leg,frame=0,input_id=0;
 const write=()=>fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'RUNNING',checks,samples},null,2));
 try {
  reqnode(path.join(_options.userDataPath,'typora_code/assets/update/workspace_update_service.cjs')).check_update=async()=>undefined;
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'window ready');
  const dismiss=()=>Array.from(document.querySelectorAll('.workspace-onboarding button')).find(node=>/^(跳过|Skip)$/.test(node.textContent.trim()))?.click();dismiss();
  const sidebar=core.app.workspace.sidebar;sidebar.show();
  const content=document.querySelector('content'),ribbon=document.querySelector('.typ-ribbon[data-workspace-activity=ready]');
  const rect_original=Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect=function(){
   if(leg?.down!==undefined){
    current.rects++;
    if(current.activity&&ribbon.contains(this))current.slot_reads++;
   }
   return rect_original.call(this);
  };
  cleanup.push(()=>{Element.prototype.getBoundingClientRect=rect_original;});
  // Visible fences can acquire their native editor after the gesture has started.
  for(const method of ['refresh','setSize']){
   const original=CodeMirror.prototype[method];
   CodeMirror.prototype[method]=function(...args){
    if(leg?.down===undefined)return original.apply(this,args);
    const start=now();
    try{return original.apply(this,args);}
    finally{current[method]++;current.cm_ms+=now()-start;leg.last_work=now();}
   };
   cleanup.push(()=>{CodeMirror.prototype[method]=original;});
  }
  const event=ev=>{
   if(!leg)return;
   if(ev.type==='pointerdown'&&ev.isTrusted&&ev.button===0)leg.down=ev.timeStamp;
   if(leg.down===undefined)return;
   if(ev.type==='pointermove'&&ev.buttons===1&&leg.up===undefined){
    current.inputs++;leg.inputs++;current.trusted+=Number(ev.isTrusted);
    current.input_stamps.push(ev.timeStamp);
    leg.last_input=ev.timeStamp;leg.pending??=ev.timeStamp;
   }else if(ev.type==='pointerup'&&ev.isTrusted&&ev.button===0){
    leg.up=ev.timeStamp;
   }else if(ev.type==='resize'||ev.type==='optimizedResize')current[ev.type]=(current[ev.type]||0)+1;
  };
  for(const name of ['pointerdown','pointermove','pointerup','resize','optimizedResize']){
   window.addEventListener(name,event,true);cleanup.push(()=>window.removeEventListener(name,event,true));
  }
  // Use input timestamps, including time spent queued before the renderer listener ran.
  const feedback=(value,time)=>{
   if(leg.previous!==undefined)current.updates.push(time-leg.previous);
   leg.previous=time;
   if(leg.pending!==undefined){
    current.latencies.push(time-leg.pending);
    leg.pending=undefined;leg.responses++;
   }
   leg.positions.push(value);
  };
  let latest_width;
  const observer=new ResizeObserver(entries=>{
   const width=entries[0].contentRect.width;
   if(width===latest_width)return;
   latest_width=width;
   if(leg?.inputs&&!current.activity)feedback(width,now());
  });
  observer.observe(content);cleanup.push(()=>observer.disconnect());
  const tick=()=>{
   if(leg?.down!==undefined&&!leg.ended){
    const time=now();
    if(leg.frame!==undefined)current.gaps.push(time-leg.frame);
    leg.frame=time;
    if(current.activity&&leg.inputs){
     const preview=document.querySelector('[data-workspace-drag-preview=true]');
     const marker=document.querySelector('[data-workspace-drop-marker=true]');
     const transform=preview?.style.transform;
     if(transform&&transform!==leg.transform){
      leg.transform=transform;
      feedback(new DOMMatrixReadOnly(transform).m42,time);
     }
     if(marker?.style.display==='block')leg.markers.push(parseFloat(marker.style.top));
     if(leg.up!==undefined&&!preview&&marker?.style.display!=='block')leg.cleared=time;
    }
    if(leg.up!==undefined)leg.ended=time;
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);cleanup.push(()=>cancelAnimationFrame(frame));
  const begin=(name,activity=false)=>{
   current={name,activity,inputs:0,trusted:0,input_stamps:[],rects:0,slot_reads:0,refresh:0,setSize:0,cm_ms:0,
    gaps:[],latencies:[],updates:[],tail_ms:0,legs:[],cm:document.querySelectorAll('#write .CodeMirror').length};
  };
  const finish=()=>{
   const row=current;current=undefined;
   row.p95_ms={latency:p95(row.latencies),gap:p95(row.gaps),update:p95(row.updates)};
   samples.push(row);write();
   assert(row.inputs>5&&row.trusted===row.inputs&&row.legs.every(item=>item.inputs>2&&item.up>=item.last_input),row.name+': trusted drag paths');
   if(!baseline){
    assert(row.legs.every(item=>item.responses>=Math.max(4,item.inputs*.25)),row.name+': continuous visual feedback on each path');
    assert(row.p95_ms.latency<=100&&row.p95_ms.update<=100&&Math.max(...row.gaps)<=160&&row.tail_ms<=250,row.name+': input, geometry, frame and release budgets');
    if(row.name==='fences_1000'||row.name==='split_1000'){
     assert(row.refresh<row.inputs/4&&row.rects<row.inputs*350,row.name+': bounded editor refresh and layout reads');
    }
    if(row.activity)assert(row.slot_reads<50,row.name+': bounded slot measurements');
   }
   return row;
  };
  const drag=async(x,y,dx,dy,steps)=>{
   const id=++input_id;
   // Keep separate clocks per leg. The idle pause and the next press never form a frame or update interval.
   if(current)leg={dx,dy,steps,inputs:0,responses:0,positions:[],markers:[]};
   fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id,kind:'drag',x,y,dx,dy,steps,interval:8,width:innerWidth,height:innerHeight}));
   await wait(()=>{try{const result=JSON.parse(fs.readFileSync(path.join(base,'native_input_result.json'),'utf8').replace(/^\uFEFF/,''));return result.id===id&&result.delivered;}catch{return false;}},'drag receipt');
   if(current)await wait(()=>leg.ended!==undefined,'trusted release: '+current.name);
   await pause(850);
   if(current){
    leg.tail_ms=Math.max(leg.ended,leg.previous||0,leg.last_work||0)-leg.last_input;
    current.tail_ms=Math.max(current.tail_ms,leg.tail_ms);
    current.legs.push(leg);leg=undefined;
   }
  };
  const resize=async(dx,sash=document.querySelector('#typora-sidebar-resizer'))=>{
   const r=sash.getBoundingClientRect();
   await drag(r.left+r.width/2,Math.max(140,r.top+60),dx,0,100);
  };
  const activity_pair=async()=>{
   const buttons=()=>[...ribbon.querySelectorAll(':scope > .group.top > .workspace-activity-item[data-id]')];
   const order=()=>buttons().map(item=>item.dataset.id);
   const active=()=>buttons().find(item=>item.dataset.activityActive==='true')?.dataset.id;
   const expected=order(),panel=active();
   assert(expected.length>=2&&panel,'visible activity panel before drag');
   for(const [name,from,to]of [['activity_down',0,1],['activity_up',1,0]]){
    const source=buttons()[from],a=source.getBoundingClientRect(),b=buttons()[to].getBoundingClientRect();
    const x=a.left+a.width/2,y=a.top+a.height/2,dy=(to?b.bottom-9:b.top+9)-y;
    assert(source.contains(document.elementFromPoint(x,y)),name+': original icon hit');
    begin(name,true);
    await drag(x,y,0,dy,60);
    const row=finish(),path_sample=row.legs[0];
    assert(path_sample.positions.length>1&&(path_sample.positions.at(-1)-path_sample.positions[0])*Math.sign(dy)>0&&path_sample.markers.length>0,name+': moving preview and insertion line');
    assert(path_sample.cleared&&!document.querySelector('[data-workspace-drag-preview],[data-workspace-drag-source],[data-activity-dragging]')&&!document.querySelector('[data-workspace-drop-marker][style*="display: block"]'),name+': released preview and marker');
    [expected[0],expected[1]]=[expected[1],expected[0]];
    assert(JSON.stringify(order())===JSON.stringify(expected)&&localStorage.getItem('linux-note:workspace:activity-order:v1')===JSON.stringify(expected),name+': saved order');
    assert(active()===panel,name+': panel unchanged');
   }
  };
  const short='# Resize fixture\n\nA short paragraph.\n';
  const cases=[['short',short],['paragraphs',short+'A wrapping paragraph with many words and a stable reading anchor. '.repeat(40).concat('\n\n').repeat(100)],...[20,100,1000].map(count=>['fences_'+count,short+Array.from({length:count},(_,i)=>'## Section '+i+'\n\n```c\nint value_'+i+' = '+i+';\n```\n\nParagraph after the fence.\n\n').join('')])];
  const repro=path.join(base,'workspace/repro.md');if(fs.existsSync(repro))cases.push(['reported',fs.readFileSync(repro,'utf8')]);
  for(const [name,text]of cases){
   const file=path.join(base,'workspace/resize_'+name+'.md');fs.writeFileSync(file,text,'utf8');await files.open_file(file);await pause(1600);dismiss();
   const owner=document.querySelector('content');owner.scrollTop=owner.scrollHeight*.7;await pause(700);
   const before=File.editor.getMarkdown(),width=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'));
   begin(name);
   await resize(220);const wide=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'));await resize(-220);
   finish();
   assert(wide>=width+200,name+': trusted drag resizes the sidebar');
   assert(File.editor.getMarkdown()===before,name+': document unchanged');
   assert(Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'))-width)<3,name+': returning drag restores width');
   if(name==='fences_1000'){
    const leaf=core.app.workspace.activeLeaf,destination=core.split_workspace_group(leaf,'right');
    await pause(750);
    const initial=owner.getBoundingClientRect().width;
    begin('split_1000');
    await resize(100,destination.resizeHandleEl);const expanded=owner.getBoundingClientRect().width;
    await resize(-100,destination.resizeHandleEl);finish();
    assert(expanded>initial+80&&Math.abs(owner.getBoundingClientRect().width-initial)<3,'reading split grows and returns to the initial width');
    destination.detach();await pause(750);
    await activity_pair();
    assert(File.editor.getMarkdown()===before,'split and activity movement preserve the thousand-block document');
   }
   write();
  }
  // Native source remains a container-owned editor after removing synthetic window resize.
  const owner=document.querySelector('content'),original=File.editor.getMarkdown();
  File.toggleSourceMode();await pause(300);
  const cm=File.editor.sourceView.cm,selection=JSON.stringify(cm.listSelections());
  const source_scrolls=[],original_scroll=cm.scrollTo;
  cm.scrollTo=function(...args){if(source_scrolls.length<400)source_scrolls.push({time:performance.now(),args,stack:new Error().stack});return original_scroll.apply(this,args);};cleanup.push(()=>{cm.scrollTo=original_scroll;});
  const anchor=()=>{const info=cm.getScrollInfo();return cm.coordsChar({left:info.left,top:info.top+80},'local').line;};
  for(const theme of ['vscode_default_dark.css','vscode_default_light.css']){
   ClientCommand.setTheme(theme,theme);await pause(500);
   const line=anchor(),before=cm.getScrollInfo();await resize(160);await resize(-160);
   const after_line=anchor(),info=cm.getScrollInfo(),point=cm.coordsChar({left:info.left,top:info.top},'local'),coord=cm.charCoords(point,'local');samples.push({name:'source_position',theme,line,after_line,before,after:info,point,coord,roundtrip:cm.coordsChar({left:coord.left,top:coord.top},'local'),font:getComputedStyle(cm.getWrapperElement()).fontSize,source_scrolls:[...source_scrolls]});source_scrolls.length=0;
   assert(Math.abs(after_line-line)<=2,theme+': source keeps its visible logical line');
   assert(JSON.stringify(cm.listSelections())===selection,theme+': source cursor is unchanged');
   const a=owner.getBoundingClientRect(),b=document.querySelector('#typora-source').getBoundingClientRect();
   assert(['top','left','width','height'].every(key=>Math.abs(a[key]-b[key])<1),theme+': source shares the native group rectangle');
   assert(Math.abs(cm.display.lastWrapWidth-cm.getWrapperElement().clientWidth)<2,theme+': source scroll geometry refreshed');
  }
  const leaf=core.app.workspace.activeLeaf,group=leaf.parent,destination=core.split_workspace_group(leaf,'right');await pause(300);
  await resize(120);await resize(-120);
  const a=owner.getBoundingClientRect(),b=leaf.parent.tabContentEl.getBoundingClientRect();
  samples.push({name:'split_geometry',actual:a.toJSON(),expected:b.toJSON(),style:owner.getAttribute('style'),classes:owner.className,group:leaf.parent.containerEl.className});
  assert(['top','left','width','height'].every(key=>Math.abs(a[key]-b[key])<1),'native frame follows the resized split group');
  await resize(100,destination.resizeHandleEl);const expanded=owner.getBoundingClientRect().width;await resize(-100,destination.resizeHandleEl);
  assert(expanded>a.width+80&&Math.abs(owner.getBoundingClientRect().width-a.width)<3,'trusted editor split dragging updates the same native frame');
  destination.detach();await pause(250);File.toggleSourceMode();await pause(250);
  assert(File.editor.getMarkdown()===original,'source resizing and split movement preserve document content');
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack||error),checks,samples,current},null,2));}
 finally{for(const restore of cleanup.reverse())restore();}
})();
