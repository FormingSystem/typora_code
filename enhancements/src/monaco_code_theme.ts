import {workspace_text} from "./workspace_i18n";
import "monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens";
import {SEMANTIC_TYPES,SEMANTIC_MODIFIERS,source_semantics,observe_source_semantics,convert_semantic_tokens} from "./source_semantic_tokens";
import * as monaco from 'monaco-editor/editor/editor.api';
import {INITIAL,type StateStack} from 'vscode-textmate';
import {load_code_themes,workspace_code_theme,code_languages} from './reading_code_theme';
import {code_editor_colors} from './reading_code_editor_colors';
import {observe_workspace_theme} from './workspace_theme';

let loading:Promise<void>|undefined,current='';

let theme_users=0,release_theme:(()=>void)|undefined;
/** Keep the shared subscription only while an editor owns the theme. */
export function acquire_monaco_code_theme(){
 if(theme_users++===0)release_theme=observe_workspace_theme(sync_monaco_code_theme);
 void initialize_monaco_code_theme().then(()=>{if(theme_users)sync_monaco_code_theme();});
 let disposed=false;
 return()=>{if(disposed)return;disposed=true;if(--theme_users===0){release_theme?.();release_theme=undefined;}};
}
class grammar_state implements monaco.languages.IState {
 constructor(readonly mode:string,readonly stack:StateStack=INITIAL){}
 clone(){return this;}
 equals(other:monaco.languages.IState){return other instanceof grammar_state&&this.mode===other.mode&&this.stack.equals(other.stack);}
}

// Monaco exposes these on its bundled model, but omits them from the standalone API types.
type token_model = monaco.editor.ITextModel & {
 tokenization?: {tokenizeIfCheap(line:number):void;hasAccurateTokensForLine(line:number):boolean};
};

function highlight_visible_code(){
 for(const editor of monaco.editor.getEditors()){
  const model=editor.getModel() as token_model|null;
  if(!model?.tokenization||!Object.hasOwn(code_languages,model.getLanguageId()))continue;
  for(const range of editor.getVisibleRanges()){
   for(let line=range.startLineNumber;line<=range.endLineNumber;line++){
    if(!model.tokenization.hasAccurateTokensForLine(line))model.tokenization.tokenizeIfCheap(line);
   }
  }
 }
}

/** Monaco invalidates all registered languages when it installs a new color map. */
export function sync_monaco_code_theme(){
 if(!current)return;
 const mode=workspace_code_theme();
 if(current===mode)return;
 current=mode;
 monaco.editor.setTheme('typora-code-'+mode.replace('_','-'));
 highlight_visible_code();
}

type code_data=Awaited<ReturnType<typeof load_code_themes>>;
function grammar_provider(data:code_data,language:string):monaco.languages.EncodedTokensProvider {
 const language_id=monaco.languages.getEncodedLanguageId(language);
 return {
  getInitialState:()=>new grammar_state(current),
  tokenizeEncoded(line,state){
   const previous=state as grammar_state;
   const grammar=data.profiles[current].grammars[language];
   const result=grammar.tokenizeLine2(line,previous.mode===current?previous.stack:INITIAL);
   const tokens=result.tokens;
   for(let index=1;index<tokens.length;index+=2)tokens[index]=(tokens[index]&~255)|language_id;
   return {tokens,endState:new grammar_state(current,result.ruleStack)};
  }
 };
}

function register_grammars(loading_data:Promise<code_data>){
 const languages=new Map(monaco.languages.getLanguages().map(item=>[item.id,item]));
 const direct:string[]=[];
 for(const language of Object.keys(code_languages)){
  const existing=languages.get(language);
  if(!existing)monaco.languages.register({id:language});
  // Claim the lazy language before the first model requests its tokenizer.
  if(existing?.loader){
   monaco.languages.registerTokensProviderFactory(language,{
    create:()=>loading_data.then(data=>grammar_provider(data,language))
   });
  }else direct.push(language);
 }
 return (data:code_data)=>{
  for(const id of direct)monaco.languages.setTokensProvider(id,grammar_provider(data,id));
 };
}

export function initialize_monaco_code_theme(){
 return loading??=(async()=>{
  // The first frame uses the same official surface color; syntax and WASM async readiness are completed before supplementing token rules.
  for(const mode of ['light','dark','light_2026','dark_2026'] as const)monaco.editor.defineTheme('typora-code-'+mode.replace('_','-'),{base:mode.startsWith('dark')?'vs-dark':'vs',inherit:true,colors:code_editor_colors(mode),rules:[]});
  monaco.editor.setTheme('typora-code-'+workspace_code_theme().replace('_','-'));
  const loading_data=load_code_themes();
  const register_direct=register_grammars(loading_data);
  const data=await loading_data;
  monaco.languages.registerDocumentSemanticTokensProvider('*',{
   getLegend:()=>({tokenTypes:SEMANTIC_TYPES,tokenModifiers:SEMANTIC_MODIFIERS}),
   onDidChange:observe_source_semantics,
   provideDocumentSemanticTokens(model){const value=source_semantics(model);return value?{data:convert_semantic_tokens(value)}:null;},
   releaseDocumentSemanticTokens(){}
  });
  for(const mode of ['light','dark','light_2026','dark_2026'] as const){
   const profile=data.profiles[mode];
   monaco.editor.defineTheme('typora-code-'+mode.replace('_','-'),{base:mode.startsWith('dark')?'vs-dark':'vs',inherit:true,colors:code_editor_colors(mode),rules:profile.rules,encodedTokensColors:profile.colors.slice(1)});
  }
  current=workspace_code_theme();
  register_direct(data);
  monaco.editor.setTheme('typora-code-'+current.replace('_','-'));
  highlight_visible_code();
 })().catch(error=>{loading=undefined;console.error(workspace_text("monaco_code_theme_code_theme_loading_failed_retaining_basic_coloring"),error);});
}
