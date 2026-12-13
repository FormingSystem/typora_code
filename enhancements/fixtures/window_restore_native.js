(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,samples=[],events=[],checks=[];
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const wait=async(fn,label)=>{for(let i=0;i<120;i++){const value=fn();if(value)return value;await pause(50);}throw Error(label);};
 let sequence=0,hwnd;
 const input=async(kind,x=1,y=1)=>{
  const id='caption_'+(++sequence);
  fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id,kind,hwnd,x,y,width:innerWidth,height:innerHeight}));
  const result=await wait(()=>{try{const r=JSON.parse(fs.readFileSync(path.join(base,'native_input_result.json'),'utf8').replace(/^\uFEFF/,''));return r.id===id&&r.delivered&&r;}catch{}},kind);
  return result.window;
 };
 const box=node=>{const {x,y,width,height}=node.getBoundingClientRect();return [x,y,width,height];};
 const bar=()=>document.querySelector('#top-titlebar[data-workspace-titlebar=ready]');
 const sample=async()=>{
  await pause(450);
  const bounds=await input('inspect_window');
  const controls=['w-min','w-max','w-restore','w-close'].map(id=>{
   const button=document.getElementById(id),icon=button.querySelector('svg');
   return {id,box:box(button),glyph:icon&&box(icon),path:icon&&box(icon.querySelector('path')),display:getComputedStyle(button).display};
  });
  const x=innerWidth-69,y=17;
  const state={bounds,outer:[screenX,screenY,outerWidth,outerHeight],client:[innerWidth,innerHeight],max:document.body.classList.contains('typora-maxmized'),hit:document.elementFromPoint(x,y)?.closest('.toolbar-icon')?.id,controls};
  samples.push(state);return state;
 };
 try{
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json'))&&bar(),'titlebar ready');
  for(const type of ['mousedown','mouseup','click'])bar().addEventListener(type,event=>events.push([type,event.target.closest('.toolbar-icon')?.id,event.isTrusted]),true);
  hwnd=(await input('inspect_window')).hwnd;
  await input('move_window');
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const click=async id=>{
   await wait(()=>document.elementFromPoint(innerWidth-69,17)?.closest('.toolbar-icon')?.id===id,'hit '+id);
   await input('click',innerWidth-69,17);
   await wait(()=>document.body.classList.contains('typora-maxmized')===(id==='w-max'),'state after '+id);
  };
  for(const mode of ['ordinary','shifted']){
   if(mode==='shifted')await input('move_window');
   const before=await sample();
   const group=document.getElementById('w-max-group');
   group.classList.add('w-show-more');
   const expanded=['w-min','w-max','w-close','w-full','w-pin'].map(id=>box(document.getElementById(id)));
   group.classList.remove('w-show-more');
   const close=(a,b)=>Math.abs(a-b)<0.1;
   check(expanded.every(rect=>close(rect[2],46)&&close(rect[3],35))&&
    [0,1,3].every((slot,i)=>close(expanded[i][0],before.controls[slot].box[0]))&&
    [3,4].every(i=>close(expanded[i][0],expanded[1][0])&&close(expanded[i][1],(i-2)*35)),'long press geometry '+mode);
   await click('w-max');
   const large=await sample();
   check(large.bounds.width>before.bounds.width&&large.controls[2].box[2]>0,'maximize '+mode);
   if(mode==='shifted')await input('shift_restore_bounds');
   await click('w-restore');
   const restored=await sample();
   for(const state of [before,large,restored]){
    const slot=state.controls[state.max?2:1],other=state.controls[state.max?1:2];
    check(close(slot.box[2],46)&&close(slot.box[3],35)&&!other.box[2]&&
     close(slot.glyph[0]+8,slot.box[0]+23)&&close(slot.glyph[1]+8,slot.box[1]+17.5)&&
     close(slot.path[0]+slot.path[2]/2,slot.glyph[0]+8)&&close(slot.path[1]+slot.path[3]/2,slot.glyph[1]+8),'centered '+slot.id+' '+mode);
   }
   check(before.bounds.screen===restored.bounds.screen&&['x','y','width','height'].every(k=>Math.abs(before.bounds[k]-restored.bounds[k])<=(mode==='ordinary'?0:3)),'native outer bounds '+mode);
  }
  check(events.filter(([type,id,trusted])=>type==='mouseup'&&trusted&&id==='w-max').length===2,'trusted maximize');
  check(events.filter(([type,id,trusted])=>type==='click'&&trusted&&id==='w-restore').length===2,'trusted restore');
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples,events}));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',checks,samples,events,error:String(error.stack)}));}
})();
