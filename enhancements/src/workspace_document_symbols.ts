import {create_cmake_navigation,resolve_cmake_definition} from './cmake_navigation';
import {workspace_text} from "./workspace_i18n";
import {set_source_inactive_regions} from "./source_inactive_regions";
import type {language_navigation_kind,language_position,language_location,language_diagnostic} from "./language_locations";
import {resolve_language_service_profile,observe_language_services} from "./language_service_settings";
import {create_language_file_watcher} from './language_file_watchers';
import {workspace_resource_fs} from './remote_workspace_files';
import {set_source_semantics} from "./source_semantic_tokens";
import {marked} from "marked";
import {create_source_symbol_service} from "./source_symbol_service";
import {create_language_analysis_service} from "./language_analysis_service";
import {read_source_outline_settings} from "./source_outline_settings";
import type {source_symbol} from "./source_symbols";

export type document_symbols={symbols:source_symbol[];version:number;language:string;loading:boolean;error:string;incomplete:boolean;provider:string;notice:string;diagnostics?:language_diagnostic[];diagnostics_version?:number};
type navigation_query=(kind:language_navigation_kind,position:language_position,signal:AbortSignal)=>Promise<language_location[]>;
type subscription={state:document_symbols;navigate:navigation_query;refresh():void;dispose():void};
const models=new WeakMap<object,Map<string,{state:document_symbols;navigate:navigation_query;listeners:Set<(value:document_symbols)=>void>;refresh():void;dispose():void}>>();

/** Preserve the lexer cursor even when definitions disappear from the token list. */
export function markdown_document_symbols(text:string):source_symbol[]{
  let normalized="";
  const offsets:number[]=[];
  const tokens=marked.lexer(text,{
    ...marked.getDefaults(),
    extensions:{renderers:{},childTokens:{},block:[function(remaining,list){
      // Only the outer stream maps to the editor. A skipped block leaves
      // list.length unchanged, so the next block replaces its offset.
      if(list===this.lexer.tokens){
        normalized ||= remaining;
        offsets[list.length]=normalized.length-remaining.length;
      }
      return undefined;
    }]}
  });
  // Marked normalizes newlines and expands leading tabs. Walk the two
  // streams by line once, preserving the model's original UTF-16 offsets.
  let next_break=normalized.indexOf("\n");
  const original_break=/\r\n?|\n/g;
  const roots:source_symbol[]=[],stack:{depth:number;symbol:source_symbol}[]=[];
  for(const [index,token] of tokens.entries()){
    if(token.type!=="heading")continue;
    while(next_break>=0&&next_break<offsets[index]){
      original_break.exec(text);
      next_break=normalized.indexOf("\n",next_break+1);
    }
    const start=original_break.lastIndex;
    const first_line=token.raw.trimEnd().split("\n",1)[0];
    while(stack.length&&stack.at(-1)!.depth>=token.depth)stack.pop()!.symbol.end=start;
    const symbol:source_symbol={name:token.text,kind:"string",detail:"#".repeat(token.depth)+" "+token.text,start,end:text.length,selection_start:start,selection_end:start+first_line.length,children:[]};
    (stack.at(-1)?.symbol.children||roots).push(symbol);stack.push({depth:token.depth,symbol});
  }
  return roots;
}

// Each parse publishes a new tree. Check sibling ordering only once per
// visited array; overlapping language-server ranges keep last-match priority.
const ordered_ranges=new WeakMap<source_symbol[],boolean>();
function enclosing_symbol(symbols:source_symbol[],offset:number):source_symbol|undefined{
  if(!symbols.length)return;
  let ordered=ordered_ranges.get(symbols);
  if(ordered===undefined){
    ordered=symbols.every((item,index)=>item.start<=item.end&&(!index||symbols[index-1].end<=item.start));
    ordered_ranges.set(symbols,ordered);
  }
  if(!ordered){
    for(let i=symbols.length-1;i>=0;i--){
      const item=symbols[i];
      if(item.start<=offset&&offset<=item.end)return item;
    }
    return;
  }
  let low=0,high=symbols.length;
  while(low<high){
    const mid=Math.floor((low+high)/2);
    if(symbols[mid].start<=offset)low=mid+1;
    else high=mid;
  }
  const item=symbols[low-1];
  return item&&offset<=item.end?item:undefined;
}

export function document_symbol_chain(symbols:source_symbol[],offset:number):source_symbol[]{
  const path:source_symbol[]=[];
  while(symbols.length){
    const item=enclosing_symbol(symbols,offset);
    if(!item)break;
    path.push(item);
    symbols=item.children;
  }
  return path;
}

/** Only one request is retained for the same model and parsing environment; the outline and breadcrumbs share version, cancellation, and service life. */
export function subscribe_document_symbols(model:any,file_path:string,workspace_root:string,listener:(state:document_symbols)=>void):subscription{
  let entries=models.get(model);if(!entries)models.set(model,entries=new Map());const key=file_path+"\0"+workspace_root;
  let owner=entries.get(key);
  if(!owner){
    const state:document_symbols={symbols:[],version:-1,language:"",loading:true,error:"",incomplete:false,provider:"",notice:""},listeners=new Set<(s:document_symbols)=>void>();
    let analysis_running=false,semantic_refresh_pending=false,navigation_preparing=false,navigation:AbortController|undefined;
    let cmake_navigation:ReturnType<typeof create_cmake_navigation>|undefined;
    let disposed=false,timer=0,request:AbortController|undefined,worker:ReturnType<typeof create_source_symbol_service>|undefined,clangd:ReturnType<typeof create_language_analysis_service>|undefined;
    const notify=()=>{for(const callback of listeners)callback(state);};
    const parse=async()=>{
      timer=0;if(disposed||model.isDisposed())return;if(navigation){semantic_refresh_pending=true;return;}analysis_running=true;const controller=request=new AbortController(),version=model.getVersionId(),language=model.getLanguageId();
      Object.assign(state,{loading:true,symbols:[],error:"",notice:"",language,version:-1});notify();
      try{
        const profile=await resolve_language_service_profile(workspace_root,language,controller.signal);
        const compiled=language==="c"||language==="cpp",settings=compiled?read_source_outline_settings(workspace_root):undefined;
        const use_lsp=profile.provider==="lsp"||(compiled&&profile.provider==="default");
        if(!use_lsp&&clangd){await clangd.dispose();clangd=undefined;}
        const result=profile.provider==="disabled"?{symbols:[],incomplete:false}:language==="markdown"?{symbols:markdown_document_symbols(model.getValue()),incomplete:false}:use_lsp?await (clangd??=create_language_analysis_service(undefined,semantic_refresh,receive_diagnostics,create_language_file_watcher(workspace_resource_fs((window as any).reqnode("fs")),(window as any).reqnode("path")))).parse({file_path,workspace_root,language,text:model.getValue(),server:profile,executable:settings?.clangd_path,compile_commands_dir:settings?.compile_commands_dir,fallback_flags:settings?.fallback_flags,background_index:settings?.background_index},controller.signal):await(worker??=create_source_symbol_service()).parse(language,model.getValue(),controller.signal);
        if(disposed||controller.signal.aborted||model.isDisposed()||version!==model.getVersionId())return;
        set_source_inactive_regions(model,"inactive_regions" in result?result.inactive_regions:[]);
        set_source_semantics(model,"semantic_tokens" in result?result.semantic_tokens:undefined);
        const notice="provider" in result?[result.notice,result.diagnostics.errors?workspace_text("document_symbols_report_item_diagnosis_please_check_the_parsing_settings", {value_0: String(result.provider), value_1: String(result.diagnostics.errors)}):result.provider==="clangd"&&!result.compile_commands_dir?workspace_text("document_symbols_no_compilation_database_found_using_fallback_parameters"):""].filter(Boolean).join(" "):profile.provider==="disabled"?workspace_text("document_symbols_this_language_analysis_has_been_closed"):result.incomplete?workspace_text("document_symbols_syntax_is_not_complete_display_recognizable_symbols"):"";
        Object.assign(state,{symbols:result.symbols,version,loading:false,incomplete:result.incomplete,provider:"provider" in result?result.provider:profile.provider==="disabled"?"disabled":language==="markdown"?"markdown":"tree-sitter",notice});notify();
      }catch(error){if(!disposed&&!controller.signal.aborted){set_source_inactive_regions(model,[]);Object.assign(state,{symbols:[],loading:false,error:String(error instanceof Error?error.message:error),version});notify();}}
      finally{analysis_running=false;if(semantic_refresh_pending){semantic_refresh_pending=false;semantic_refresh();}}
    };
    // Merge refresh after the service completes the engineering/standard library loading; do not interrupt the current response, and do not clear existing colors.
    const semantic_refresh=()=>{if(disposed||model.isDisposed())return;if(analysis_running){semantic_refresh_pending=true;return;}clearTimeout(timer);timer=window.setTimeout(parse,150);};
    const receive_diagnostics=(text:string,items:language_diagnostic[])=>{
      if(disposed||model.isDisposed()||model.getValue()!==text)return;
      state.diagnostics=items;state.diagnostics_version=model.getVersionId();notify();
    };
    const navigate:navigation_query=async(kind,position,signal)=>{
      if(disposed||model.isDisposed()||signal.aborted)throw new DOMException(workspace_text("document_symbols_navigation_has_been_canceled"),"AbortError");
      const language=model.getLanguageId(),compiled=language==="c"||language==="cpp";
      request?.abort();navigation?.abort();clearTimeout(timer);
      const controller=navigation=new AbortController(),version=model.getVersionId(),abort=()=>controller.abort();signal.addEventListener("abort",abort,{once:true});
      const settings=compiled?read_source_outline_settings(workspace_root):undefined;
      try{
        navigation_preparing=true;
        const profile=await resolve_language_service_profile(workspace_root,language,controller.signal);navigation_preparing=false;
        if(disposed||controller.signal.aborted||model.isDisposed()||version!==model.getVersionId())throw new DOMException('Navigation cancelled','AbortError');
        if(profile.provider!=="lsp"&&!(compiled&&profile.provider==="default"))throw Error(workspace_text("document_symbols_the_navigation_service_for_this_language_is_not_configured_p"));
        const query=(clangd??=create_language_analysis_service(undefined,semantic_refresh,receive_diagnostics,create_language_file_watcher(workspace_resource_fs((window as any).reqnode("fs")),(window as any).reqnode("path")))).navigate({file_path,workspace_root,language,text:model.getValue(),server:profile,executable:settings?.clangd_path,compile_commands_dir:settings?.compile_commands_dir,fallback_flags:settings?.fallback_flags,background_index:settings?.background_index},kind,position,controller.signal);
        const result=language==='cmake'&&kind==='definition'?await resolve_cmake_definition(query,()=>{
          const runtime=window as any;cmake_navigation??=create_cmake_navigation(workspace_resource_fs(runtime.reqnode('fs')),runtime.reqnode('path'),(text,signal)=>(worker??=create_source_symbol_service()).parse('cmake',text,signal));
          return cmake_navigation.definition(workspace_root||runtime.reqnode('path').dirname(file_path),file_path,model.getValue(),position,controller.signal);
        },controller.signal):await query;
        if(disposed||controller.signal.aborted||model.isDisposed()||version!==model.getVersionId())throw new DOMException(workspace_text("document_symbols_navigation_has_been_canceled"),"AbortError");return result;
      }finally{signal.removeEventListener("abort",abort);if(navigation===controller){navigation=undefined;navigation_preparing=false;semantic_refresh();}}
    };
    const refresh=()=>{navigation?.abort();request?.abort();state.diagnostics=[];state.diagnostics_version=-1;set_source_semantics(model);set_source_inactive_regions(model,[]);clearTimeout(timer);Object.assign(state,{symbols:[],loading:true,version:-1,error:""});notify();timer=window.setTimeout(parse,150);};
    const settings_release=observe_language_services(()=>{if(navigation&&navigation_preparing){semantic_refresh_pending=true;return;}refresh();});
    const content=model.onDidChangeContent(refresh),language=model.onDidChangeLanguage(refresh);
    owner={state,listeners,navigate,refresh,dispose(){if(disposed)return;disposed=true;navigation?.abort();settings_release();set_source_semantics(model);set_source_inactive_regions(model,[]);clearTimeout(timer);request?.abort();content.dispose();language.dispose();cmake_navigation?.dispose();worker?.dispose();void clangd?.dispose();listeners.clear();}};entries.set(key,owner);refresh();
  }
  const target=owner;target.listeners.add(listener);listener(target.state);let released=false;
  return{get state(){return target.state;},navigate:target.navigate,refresh:target.refresh,dispose(){if(released)return;released=true;target.listeners.delete(listener);if(!target.listeners.size){target.dispose();entries!.delete(key);if(!entries!.size)models.delete(model);}}};
}
