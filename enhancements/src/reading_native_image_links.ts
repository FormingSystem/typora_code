import type {graph_core} from './git_graph_host';
import {local_image_link} from './reading_image_mime';
import {workspace_markdown_images, type markdown_image_reader} from './reading_markdown_images';
import {observe_reading_image_settings,read_reading_image_settings} from './reading_image_settings';
import {reading_image_decoration} from './reading_image_decoration';
import {reading_image_screen_density} from './reading_image_dimensions';
import {observe_workspace_theme,workspace_theme_mode} from './workspace_theme';
import type {workspace_file_host} from './workspace_files';

const plain_link = 'a[href]:not(:has(img,.md-image)):not(:is(pre,code,svg,.md-image,.md-htmlblock) *)';
const native_content = 'content.typ-workspace-binding:not(.typ-deactive)';
const image_change = 'typora-native-link-images-change';

type image_source = {
  links:Set<HTMLAnchorElement>;
  controller?:AbortController;
  url?:string;
  decoder?:HTMLImageElement;
  vector?:boolean;
  rule?:CSSStyleRule;
};

type document_images = {
  decoded:Set<image_source>;
  anchors:Map<HTMLAnchorElement,string>;
  sources:Map<string,image_source>;
  settings:ReturnType<typeof read_reading_image_settings>;
  density:number;
};
const documents = new WeakMap<HTMLElement,document_images>();

function natural_width(source:image_source, state:document_images) {
  return source.decoder!.naturalWidth/(source.vector?1:state.density);
}

/** Only the document owner reads the file. Other views can draw the same decoded frame. */
export function* native_link_images(root:HTMLElement) {
  const state=documents.get(root);
  if(!state)return;
  for(const source of state.decoded) {
    for(const link of source.links) {
      const item=native_link_image(root,link);
      if(item)yield item;
    }
  }
}

export function observe_native_link_images(root:HTMLElement, on_change:()=>void) {
  root.addEventListener(image_change,on_change);
  return ()=>root.removeEventListener(image_change,on_change);
}

export function native_link_image(root:HTMLElement, anchor:HTMLAnchorElement) {
  const state=documents.get(root);
  if(!state || !root.contains(anchor))return;
  const href=state.anchors.get(anchor),source=href && state.sources.get(href);
  if(!source || !source.rule || !source.decoder)return;
  const owner=anchor.closest<HTMLElement>('.md-link') || anchor;
  // A block ::after splits the inline into text fragments, the block, and its trailing inline.
  const boxes=owner.getClientRects(), block=boxes[boxes.length-2];
  if(!block || !block.height || !block.width)return;
  const style=getComputedStyle(owner,'::after');
  if(style.visibility!=='visible' || style.content==='none')return;
  const pad_y=parseFloat(style.paddingTop),height=pad_y+parseFloat(style.paddingBottom);
  if(!height)return;
  const zoom=block.height/height,frame_width=Math.min(block.width,parseFloat(style.width)*zoom);
  const align={left:0,center:.5,right:1}[state.settings.alignment];
  const frame_bounds=new DOMRectReadOnly(block.left+(block.width-frame_width)*align,block.top,frame_width,block.height);
  const image=source.decoder,pad_x=parseFloat(style.paddingLeft)*zoom;
  const image_height=Math.max(0,block.height-2*pad_y*zoom);
  const width=Math.min(Math.max(0,frame_width-2*pad_x),image_height*image.naturalWidth/image.naturalHeight);
  if(!width || !image_height)return;
  const bounds=new DOMRectReadOnly(frame_bounds.left+pad_x+(frame_width-2*pad_x-width)*align,
    block.top+pad_y*zoom,width,image_height);
  return {anchor,image,bounds,frame_bounds,natural_width:natural_width(source,state),column_width:block.width/zoom};
}

function image_selector(href:string) {
  const root=`body:not(.typora-sourceview-on) ${native_content} > #write`;
  const href_selector=`[href="${CSS.escape(href)}"]`;
  const wrapper=`.md-link:has(> a${href_selector}):not(:has(img,.md-image)):not(:is(pre,code,svg,.md-image,.md-htmlblock) *)`;
  const bare=`${plain_link}${href_selector}:not(.md-link *)`;
  return `${root} :is(${wrapper},${bare})::after`;
}

function apply_image_style(source:image_source, state:document_images, dark:boolean) {
  const {settings}=state,image=source.decoder!;
  const {alignment,padding_x,padding_y}=settings;
  const scale=settings.scale/100,available=`max(0px,100% - ${2*padding_x}px)`;
  const width=settings.size_mode==='fit_width'?available:
    `min(${natural_width(source,state)*scale}px,calc(${available} * ${Math.min(1,scale)}))`;
  const column=settings.frame_width==='column';
  const position=alignment==='center'?'center':`${alignment} ${padding_x}px`;
  // Percentage padding resolves against the containing column width, even for two links in one paragraph.
  const bottom=`calc(${width} * ${image.naturalHeight/image.naturalWidth} + ${padding_y}px)`;
  source.rule!.style.cssText=`content:"";display:block;pointer-events:none;${reading_image_decoration(settings,dark)}`+
    `margin:0 ${alignment==='right'?'0':'auto'} 0 ${alignment==='left'?'0':'auto'};`+
    `width:${column?'100%':`calc(${width} + ${2*padding_x}px)`};height:0;padding-bottom:${bottom};`+
    `background-image:url("${source.url}");background-repeat:no-repeat;background-origin:border-box;`+
    `background-position:${position} top ${padding_y}px;background-size:${column?width:available} auto;`;
}

/** Generated content stays outside Typora's editable tree, including its selection and serializer. */
function bind_document_links(root:HTMLElement, read:markdown_image_reader, current:()=>boolean) {
  const sheet = new CSSStyleSheet({media:'screen'});
  const sources = new Map<string,image_source>();
  const anchors = new Map<HTMLAnchorElement,string>();
  const decoded = new Set<image_source>();
  const state={sources,anchors,decoded,settings:read_reading_image_settings(),density:reading_image_screen_density()};
  documents.set(root,state);
  let dark:boolean|undefined;
  const dark_theme=()=>dark??=(workspace_theme_mode()==='dark');
  const notify = ()=>root.dispatchEvent(new Event(image_change,{bubbles:true}));
  document.adoptedStyleSheets.push(sheet);
  function refresh() {
    if(!decoded.size)return;
    for(const source of decoded)apply_image_style(source,state,dark_theme());
    notify();
  }
  const stop_settings=observe_reading_image_settings(()=>{state.settings=read_reading_image_settings();refresh();});
  const stop_theme=observe_workspace_theme(()=>{
    if(!decoded.size){dark=undefined;return;}
    const next=workspace_theme_mode()==='dark';
    if(dark!==next){dark=next;refresh();}
  });
  const resolution=()=>window.matchMedia(`(resolution: ${state.density}dppx)`);
  let media=resolution();
  function density_changed() {
    if(state.density===reading_image_screen_density())return;
    media.removeEventListener('change',density_changed);
    state.density=reading_image_screen_density();
    media=resolution();
    media.addEventListener('change',density_changed);
    refresh();
  }
  media.addEventListener('change',density_changed);
  window.addEventListener('resize',density_changed);

  function release(source:image_source) {
    decoded.delete(source);
    source.controller?.abort();
    source.decoder?.removeAttribute('src');
    if(source.rule) sheet.deleteRule(Array.from(sheet.cssRules).indexOf(source.rule));
    if(source.url) URL.revokeObjectURL(source.url);
    source.url=undefined;
    source.rule=undefined;
    source.decoder=undefined;
  }

  async function load(href:string, source:image_source) {
    if(source.controller || !current())return;
    const controller=source.controller=new AbortController();
    try {
      const blob=await read(href,controller.signal);
      if(controller.signal.aborted || !current())return;
      const image=source.decoder=new Image();
      source.vector=blob.type==='image/svg+xml';
      image.src=source.url=URL.createObjectURL(blob);
      await image.decode();
      if(controller.signal.aborted || !current())return;
      const index=sheet.insertRule(`${image_selector(href)} {}`);
      source.rule=sheet.cssRules[index] as CSSStyleRule;
      apply_image_style(source,state,dark_theme());
      decoded.add(source);
      notify();
    } catch {
      // A missing or undecodable file leaves the author's ordinary, navigable link intact.
      if(!controller.signal.aborted)release(source);
    }
  }

  const visible=new IntersectionObserver(entries=>{
    for(const entry of entries) {
      if(!entry.isIntersecting)continue;
      const href=anchors.get(entry.target as HTMLAnchorElement),source=href && sources.get(href);
      if(href && source)void load(href,source);
    }
  });

  function update(anchor:HTMLAnchorElement) {
    const previous=anchors.get(anchor);
    const raw=anchor.getAttribute('href')||'';
    const href=local_image_link(raw) && root.contains(anchor) && anchor.matches(plain_link) ? raw : '';
    if(previous===href)return;
    if(previous){
      visible.unobserve(anchor);
      anchors.delete(anchor);
      const source=sources.get(previous)!;
      source.links.delete(anchor);
    }
    if(!href)return;
    const source=sources.get(href) || {links:new Set<HTMLAnchorElement>()};
    source.links.add(anchor);
    sources.set(href,source);
    anchors.set(anchor,href);
    visible.observe(anchor);
  }

  function collect(node:Node, links:Set<HTMLAnchorElement>) {
    if(!(node instanceof Element))return;
    if(node instanceof HTMLAnchorElement)links.add(node);
    if(node.firstElementChild)for(const link of node.querySelectorAll<HTMLAnchorElement>('a[href]'))links.add(link);
  }
  const mutations=new MutationObserver(records=>{
    const links=new Set<HTMLAnchorElement>();
    for(const record of records){
      if(record.attributeName==='class'){
        const target=record.target as Element;
        const link=target.matches('.md-link')?target.querySelector<HTMLAnchorElement>(':scope > a[href]'):null;
        if(link)links.add(link);
        continue;
      }
      const parent=(record.target as Element).closest<HTMLAnchorElement>('a');
      if(parent)links.add(parent);
      for(const node of record.removedNodes)collect(node,links);
      for(const node of record.addedNodes)collect(node,links);
    }
    const previous_sources=new Set<string>();
    let changed=false;
    for(const link of links){
      const previous=anchors.get(link);
      if(previous)previous_sources.add(previous);
      if(previous && sources.get(previous)?.rule)changed=true;
      update(link);
      const next=anchors.get(link);
      if(next && sources.get(next)?.rule)changed=true;
    }
    // Typora may replace an entire paragraph when the author edits just its label.
    for(const href of previous_sources){
      const source=sources.get(href)!;
      if(!source.links.size){release(source);sources.delete(href);}
    }
    if(changed)notify();
  });
  mutations.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['href','class']});
  for(const link of root.querySelectorAll<HTMLAnchorElement>('a[href]'))update(link);
  return ()=>{
    mutations.disconnect();visible.disconnect();
    const had_images=decoded.size>0;
    documents.delete(root);
    stop_settings();stop_theme();window.removeEventListener('resize',density_changed);
    media.removeEventListener('change',density_changed);
    for(const source of sources.values())release(source);
    sources.clear();anchors.clear();
    document.adoptedStyleSheets=document.adoptedStyleSheets.filter(value=>value!==sheet);
    if(had_images)notify();
  };
}

export function bind_native_image_links(workspace:Pick<graph_core['app']['workspace'],'on'>, files:workspace_file_host) {
  const file=()=> (window as unknown as {File?:{bundle?:{filePath?:string}}}).File?.bundle?.filePath || '';
  let owner='',write:HTMLElement|null=null,content:HTMLElement|null=null,clear:(()=>void)|undefined;
  let source_mode=document.body.classList.contains('typora-sourceview-on');
  const owner_changes=new MutationObserver(synchronize);
  function synchronize() {
    const host=document.querySelector<HTMLElement>('content > #write'), parent=host?.parentElement||null;
    if(parent!==content){
      owner_changes.disconnect();content=parent;
      if(content)owner_changes.observe(content,{attributes:true,attributeFilter:['class']});
    }
    // The host retains #write and File.bundle after its final Markdown tab closes.
    const path=!source_mode && content?.matches(native_content)?file():'';
    const root=path?host:null;
    if(path===owner && root===write)return;
    clear?.();clear=undefined;owner=path;write=root;
    if(root)clear=bind_document_links(root,workspace_markdown_images(files,path),()=>root.isConnected && !!content?.matches(native_content) && file()===path && !source_mode);
  }
  const mode_changes=new MutationObserver(()=>{
    const mode=document.body.classList.contains('typora-sourceview-on');
    if(mode!==source_mode){source_mode=mode;synchronize();}
  });
  mode_changes.observe(document.body,{attributes:true,attributeFilter:['class']});
  const stop_open=workspace.on('file:open',synchronize);
  const stop_active=workspace.on('active-leaf:change',synchronize);
  synchronize();
  return ()=>{stop_open();stop_active();mode_changes.disconnect();owner_changes.disconnect();clear?.();};
}
