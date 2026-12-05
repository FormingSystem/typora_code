import type {graph_core} from './git_graph_host';
import {local_image_link} from './reading_image_mime';
import {workspace_markdown_images, type markdown_image_reader} from './reading_markdown_images';
import type {workspace_file_host} from './workspace_files';

const plain_link = 'a[href]:not(:has(img,.md-image)):not(:is(pre,code,svg,.md-image,.md-htmlblock) *)';
const native_content = 'content.typ-workspace-binding:not(.typ-deactive)';

type image_source = {
  links:Set<HTMLAnchorElement>;
  controller?:AbortController;
  url?:string;
  decoder?:HTMLImageElement;
  rule?:CSSRule;
};

/** Generated content stays outside Typora's editable tree, including its selection and serializer. */
function bind_document_links(root:HTMLElement, read:markdown_image_reader, current:()=>boolean) {
  const sheet = new CSSStyleSheet({media:'screen'});
  const sources = new Map<string,image_source>();
  const anchors = new Map<HTMLAnchorElement,string>();
  document.adoptedStyleSheets.push(sheet);

  function release(source:image_source) {
    source.controller?.abort();
    source.decoder?.removeAttribute('src');
    if(source.rule) sheet.deleteRule(Array.from(sheet.cssRules).indexOf(source.rule));
    if(source.url) URL.revokeObjectURL(source.url);
    source.url=undefined;
    source.rule=undefined;
  }

  async function load(href:string, source:image_source) {
    if(source.controller || !current())return;
    const controller=source.controller=new AbortController();
    try {
      const blob=await read(href,controller.signal);
      if(controller.signal.aborted || !current())return;
      const image=source.decoder=new Image();
      image.src=source.url=URL.createObjectURL(blob);
      await image.decode();
      if(controller.signal.aborted || !current())return;
      const selector=`body:not(.typora-sourceview-on) ${native_content} > #write ${plain_link}[href="${CSS.escape(href)}"]::after`;
      const index=sheet.insertRule(`${selector} {content:"";display:block;pointer-events:none;width:min(100%,${image.naturalWidth}px);aspect-ratio:${image.naturalWidth}/${image.naturalHeight};background:url("${source.url}") left top / contain no-repeat;}`);
      source.rule=sheet.cssRules[index];
    } catch {
      // A missing or undecodable file leaves the author's ordinary, navigable link intact.
      if(!controller.signal.aborted)release(source);
    } finally {source.decoder=undefined;}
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
      const parent=(record.target as Element).closest<HTMLAnchorElement>('a');
      if(parent)links.add(parent);
      for(const node of record.removedNodes)collect(node,links);
      for(const node of record.addedNodes)collect(node,links);
    }
    const previous_sources=new Set<string>();
    for(const link of links){
      const previous=anchors.get(link);
      if(previous)previous_sources.add(previous);
      update(link);
    }
    // Typora may replace an entire paragraph when the author edits just its label.
    for(const href of previous_sources){
      const source=sources.get(href)!;
      if(!source.links.size){release(source);sources.delete(href);}
    }
  });
  mutations.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['href']});
  for(const link of root.querySelectorAll<HTMLAnchorElement>('a[href]'))update(link);
  return ()=>{
    mutations.disconnect();visible.disconnect();
    for(const source of sources.values())release(source);
    sources.clear();anchors.clear();
    document.adoptedStyleSheets=document.adoptedStyleSheets.filter(value=>value!==sheet);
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
