import {bind_reading_vector_size} from './reading_vector_size';
import {content_font_size,observe_content_zoom} from './workspace_content_zoom';
import {capture_reflow_anchor,change_reading_geometry,prepare_reading_anchor} from './reading_reflow';
import {observe_workspace_theme} from './workspace_theme';
const fonts=new WeakMap<HTMLElement,{font:number;line:string}>();
export function reading_base_font(root:HTMLElement){return fonts.get(root);}
/** Publish reader typography while preserving native editing and media ownership. */
export function bind_reading_font_zoom(scroller:HTMLElement,root:HTMLElement){
  const diagram='--reading-diagram-font-size';
  const snapshot=(name:string)=>({name,value:root.style.getPropertyValue(name),priority:root.style.getPropertyPriority(name)});
  const restore=({name,value,priority}:ReturnType<typeof snapshot>)=>{
    if(root.style.getPropertyValue(name)===value&&root.style.getPropertyPriority(name)===priority)return;
    if(value)root.style.setProperty(name,value,priority);else root.style.removeProperty(name);
  };
  const original_diagram=snapshot(diagram);
  const vectors=bind_reading_vector_size(root);
  let base=16,line='normal',disposed=false,retained:ReturnType<typeof prepare_reading_anchor>;
  let override:{original:ReturnType<typeof snapshot>[];size:number;line:string}|undefined;
  const write_font=(size:number,height:string)=>{
    root.style.setProperty('font-size',size+'px','important');
    root.style.setProperty('line-height',height,'important');
  };
  const apply=()=>{
    const size=content_font_size(base),adjust=Math.abs(size-base)>Number.EPSILON*base;
    const font_changed=adjust?!override||override.size!==size||override.line!==line:!!override;
    const diagram_size=(adjust?size:base)+'px';
    const diagram_changed=root.style.getPropertyValue(diagram)!==diagram_size;
    const update_diagram=()=>{if(diagram_changed)root.style.setProperty(diagram,diagram_size);};
    if(font_changed)change_reading_geometry(scroller,root,()=>{
      if(adjust){
        const original=override?.original??[snapshot('font-size'),snapshot('line-height')];
        override={original,size,line};write_font(size,line);
      }else{
        override?.original.forEach(restore);override=undefined;
      }
      update_diagram();
    },retained);
    else update_diagram();
    if(font_changed||diagram_changed)vectors.update();
    retained=undefined;
  };
  const refresh=()=>{
    if(disposed)return;
    // Keep native typography in the cascade at normal zoom. Even temporary
    // inherited style writes force the entire document to recalculate.
    override?.original.forEach(restore);
    const style=getComputedStyle(root),next_line=style.lineHeight||'normal';
    base=Number.parseFloat(style.fontSize)||16;
    const typed=(root as any).computedStyleMap?.().get('line-height');
    fonts.set(root,{font:base,line:typed?.unit==='number'?String(typed.value):next_line});
    line=next_line==='normal'?next_line:String(Number.parseFloat(next_line)/base);
    if(override)write_font(override.size,override.line);
    apply();
  };
  const stop=observe_content_zoom(apply,role=>{
    if(role==="terminal"){retained=undefined;return;}
    retained=role==="editor"?capture_reflow_anchor(scroller,root):prepare_reading_anchor(scroller,root,role==="host");
  }),theme=observe_workspace_theme(refresh);
  refresh();
  return {refresh,dispose(){disposed=true;vectors.dispose();stop();theme();fonts.delete(root);override?.original.forEach(restore);restore(original_diagram);}};
}
