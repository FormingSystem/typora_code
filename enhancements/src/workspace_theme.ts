/** Reading surfaces, terminals, and color panels share actual background compositing and theme events without relying on theme names. */
export function workspace_surface_background(element:Element):number[]{
  const canvas=document.createElement("canvas");canvas.width=canvas.height=1;const context=canvas.getContext("2d");if(!context)return [255,255,255];
  const chain:Element[]=[];for(let node:Element|null=element;node;node=node.parentElement)chain.unshift(node);
  context.fillStyle="#ffffff";context.fillRect(0,0,1,1);
  for(const node of chain){context.fillStyle=getComputedStyle(node).backgroundColor;context.fillRect(0,0,1,1);}
  return Array.from(context.getImageData(0,0,1,1).data).slice(0,3);
}
const theme_group=()=>({listeners:new Set<()=>void>(),pending:new Set<()=>void>()});
const palette=theme_group(),consumers=theme_group();
let observer:MutationObserver|undefined,frame=0,theme_changed=false;
/** The host background determines the theme; terminals and icons must not infer it from each other. */
export function workspace_theme_mode():"light"|"dark" {
  const rgb=workspace_surface_background(document.body);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722<128?"dark":"light";
}
const scheme=typeof matchMedia==="function"?matchMedia("(prefers-color-scheme: dark)"):undefined;
const geometry_properties=new Set(['--sidebar-width','--typ-editor-top','--typ-editor-left','--typ-editor-width','--typ-editor-height']);
const theme_style=(element:HTMLElement)=>Array.from(element.style).filter(name=>!geometry_properties.has(name)).sort().map(name=>`${name}:${element.style.getPropertyValue(name)}:${element.style.getPropertyPriority(name)}`).join(';');
const schedule=()=>{
  if(frame)return;
  frame=requestAnimationFrame(()=>{
    frame=0;
    // Opening a preview initializes only that preview. Snapshot both groups
    // before delivery so registrations inside callbacks wait for their frame.
    const batches=[palette,consumers].map(group=>{
      const callbacks=[...(theme_changed?group.listeners:group.pending)];
      group.pending.clear();
      return {group,callbacks};
    });
    theme_changed=false;
    for(const {group,callbacks} of batches)for(const listener of callbacks){
      if(group.listeners.has(listener)&&!group.pending.has(listener))listener();
    }
  });
};
const update=()=>{theme_changed=true;schedule();};
export function observe_workspace_theme(listener:()=>void,role:"consumer"|"palette"="consumer"):()=>void{
  const owners=role==="palette"?palette:consumers;
  owners.listeners.add(listener);
  owners.pending.add(listener);
  if(!observer){
    const classes=new Map([document.documentElement,document.body].map(element=>[element,element.className]));
    const styles=new Map([document.documentElement,document.body].map(element=>[element,theme_style(element)]));
    observer=new MutationObserver(records=>{
      let changed=false;
      for(const record of records){
        // Typora writes an unchanged body class on code focus. It must not
        // cause every document, editor and terminal to reload theme metrics.
        if(record.attributeName==='class' && classes.has(record.target as HTMLElement)){
          const element=record.target as HTMLElement;
          if(classes.get(element)!==element.className){classes.set(element,element.className);changed=true;}
        }else if(record.type==='attributes'&&record.attributeName==='style'&&styles.has(record.target as HTMLElement)){
          const element=record.target as HTMLElement,signature=theme_style(element);
          if(styles.get(element)!==signature){styles.set(element,signature);changed=true;}
        }else changed=true;
      }
      if(changed)update();
    });
    observer.observe(document.documentElement,{attributes:true,attributeFilter:["class","style","data-theme"]});observer.observe(document.body,{attributes:true,attributeFilter:["class","style"]});observer.observe(document.head,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["href","media","disabled"]});document.head.addEventListener("load",update,true);scheme?.addEventListener("change",update);
  }
  schedule();
  return ()=>{
    owners.listeners.delete(listener);owners.pending.delete(listener);
    if(!consumers.listeners.size&&!palette.listeners.size){
      observer?.disconnect();observer=undefined;cancelAnimationFrame(frame);frame=0;theme_changed=false;
      document.head.removeEventListener("load",update,true);scheme?.removeEventListener("change",update);
    }
  };
}
