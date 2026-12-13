type restore_bounds={x:number;y:number;width:number;height:number;client_width:number;client_height:number;display:string};

function window_bounds(factor:number):restore_bounds{
  const monitor=screen as Screen & {availLeft?:number;availTop?:number};
  return {
    x:window.screenX,y:window.screenY,width:window.outerWidth,height:window.outerHeight,
    client_width:Math.round(window.innerWidth*factor),client_height:Math.round(window.innerHeight*factor),
    display:[monitor.availLeft,monitor.availTop,monitor.availWidth,monitor.availHeight,window.devicePixelRatio/factor].join("/")
  };
}

/** Track a single native maximize/restore pair in this renderer only. */
export function bind_window_restore(traffic:HTMLElement,zoom:()=>number,signal:AbortSignal){
  const maximized=()=>document.body.classList.contains("typora-maxmized");
  let saved:restore_bounds|undefined;
  let pending:AbortController|undefined;
  const cancel=()=>{pending?.abort();pending=undefined;};
  const restore=(target:restore_bounds)=>{
    cancel();
    const task=pending=new AbortController();
    const options={signal:task.signal};
    let frame=0;
    let adjustment:{x:number;y:number;width:number;height:number}|undefined;
    const reconcile=()=>{
      const current=window_bounds(zoom());
      if(maximized()||current.display!==target.display){cancel();return;}
      const dx=target.x-current.x,dy=target.y-current.y;
      const dw=target.width-current.width,dh=target.height-current.height;
      if(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dw),Math.abs(dh))<=1){cancel();return;}
      // Chromium uses client dimensions. Account for non-client rounding at fractional DPI
      // with at most one measured correction, never a persistent resize constraint.
      if(adjustment){
        const previous=adjustment;
        cancel();
        if(dw||dh)window.resizeTo(previous.width+dw,previous.height+dh);
        if(dx||dy)window.moveTo(previous.x+dx,previous.y+dy);
        return;
      }
      adjustment={x:target.x+Math.round((target.width-target.client_width)/2),y:target.y,
        width:target.client_width,height:target.client_height};
      if(dw||dh)window.resizeTo(adjustment.width,adjustment.height);
      if(dx||dy)window.moveTo(adjustment.x,adjustment.y);
      schedule();
    };
    function schedule(){
      cancelAnimationFrame(frame);
      if(!maximized())frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(reconcile);});
    }
    const observer=new MutationObserver(schedule);
    observer.observe(document.body,{attributes:true,attributeFilter:["class"]});
    window.addEventListener("resize",schedule,options);
    window.addEventListener("pointerdown",cancel,{...options,capture:true});
    window.addEventListener("keydown",cancel,{...options,capture:true});
    const timeout=window.setTimeout(cancel,1500);
    task.signal.addEventListener("abort",()=>{
      observer.disconnect();clearTimeout(timeout);cancelAnimationFrame(frame);
    },{once:true});
  };
  const state=new MutationObserver(()=>{if(!maximized()){saved=undefined;state.disconnect();}});
  traffic.querySelector<HTMLElement>("#w-max")?.addEventListener("mouseup",event=>{
    if(event.button!==0||maximized())return;
    saved=window_bounds(zoom());
    state.observe(document.body,{attributes:true,attributeFilter:["class"]});
  },{capture:true,signal});
  traffic.querySelector("#w-restore")?.addEventListener("click",()=>{
    const target=saved;saved=undefined;state.disconnect();
    if(target&&maximized()&&!document.body.classList.contains("typora-fullscreen"))restore(target);
  },{capture:true,signal});
  signal.addEventListener("abort",()=>{state.disconnect();cancel();},{once:true});
}
