import {Registry,INITIAL,parseRawGrammar,type StateStack,type IRawTheme,type IGrammar} from 'vscode-textmate';
import {loadWASM,OnigScanner,OnigString} from 'vscode-oniguruma';
import wasm from 'vscode-oniguruma/release/onig.wasm';
import c from '../vendor/vscode_cpp/syntaxes/c.tmLanguage.json';
import cpp from '../vendor/vscode_cpp/syntaxes/cpp.tmLanguage.json';
import macro from '../vendor/vscode_cpp/syntaxes/cpp.embedded.macro.tmLanguage.json';
import platform from '../vendor/vscode_cpp/syntaxes/platform.tmLanguage.json';
import themes from '../vendor/vscode_themes/resolved.json';
import language_catalog from '../vendor/vscode_languages/grammars.json';
import {language_for_hint,grammar_injections} from './code_contributions';
import {code_editor_state_css} from './reading_code_editor_colors';
import {observe_workspace_theme,workspace_theme_mode} from './workspace_theme';

export const code_languages:Record<string,string>={c:'source.c',cpp:'source.cpp',...language_catalog.languages,shell:language_catalog.languages.shellscript};
export function normalize_code_language(value:string):string|undefined{
 return language_for_hint(value,code_languages);
}

const modes=['light','dark','dark_2026','light_2026'] as const;
export type code_stack=[StateStack,StateStack,StateStack,StateStack];
export const initial_code_stack=():code_stack=>[INITIAL,INITIAL,INITIAL,INITIAL];
/** Base theme explicit selection configuration; other themes continue to use the original light/dark code configuration. */
export function workspace_code_theme(doc:Document=document):typeof modes[number]{
 const declared=doc.defaultView?.getComputedStyle(doc.documentElement).getPropertyValue('--workspace-code-theme').trim();
 if(declared==='dark'||declared==='light'||declared==='dark_2026'||declared==='light_2026')return declared;
 const mode=doc.documentElement.dataset.workspaceColors||(doc===document?workspace_theme_mode():'light');
 return mode==='dark'?'dark':'light';
}
type code_token={startIndex:number;endIndex:number;style:string};
export type themed_grammar={tokenizeLine(line:string,stack:code_stack):{tokens:code_token[];ruleStack:code_stack}};
type code_profile={grammars:Record<string,IGrammar>;colors:string[];rules:{token:string;foreground:string;fontStyle:string}[]};
let loading:Promise<{grammars:Record<string,themed_grammar>;c:themed_grammar;cpp:themed_grammar;css:string;profiles:Record<string,code_profile>}>|undefined;
const fallback_scopes:Record<string,string>={comment:'comment',string:'string',number:'constant.numeric',keyword:'keyword',def:'entity.name.function',type:'entity.name.type',variable:'variable',property:'variable.other.property',operator:'keyword.operator',atom:'constant.language',meta:'meta.preprocessor',builtin:'support.function',tag:'entity.name.tag',attribute:'entity.other.attribute-name',regexp:'string.regexp'};
// Fix the semantic category of VS Code tokenClassificationRegistry in the fallback scope.
export const semantic_scopes:Record<string,string>={namespace:'entity.name.namespace',type:'entity.name.type',class:'entity.name.type.class',enum:'entity.name.type.enum',interface:'entity.name.type.interface',struct:'entity.name.type.struct',typeParameter:'entity.name.type.parameter',parameter:'variable.parameter',variable:'variable.other.readwrite',property:'variable.other.property',enumMember:'variable.other.enummember',function:'entity.name.function',method:'entity.name.function.member',macro:'entity.name.function.preprocessor',event:'variable.other.event',decorator:'entity.name.decorator','variable.readonly':'variable.other.constant','property.readonly':'variable.other.constant.property','type.defaultLibrary':'support.type','class.defaultLibrary':'support.class','function.defaultLibrary':'support.function','variable.defaultLibrary':'support.variable',keyword:'keyword.control'};
function metadata_class(mode:string,metadata:number){return `vsc-${mode}-fg-${(metadata>>>15)&511} vsc-${mode}-bg-${(metadata>>>24)&255} vsc-${mode}-style-${(metadata>>>11)&15}`;}
// Monaco interns RGB colors. Give equivalent opaque TextMate colors one ID before encoding.
function token_theme(mode:typeof modes[number]):IRawTheme {
 const {colors,tokenColors}=themes[mode];
 const rules:IRawTheme['settings']=[
  {settings:{foreground:colors['editor.foreground'],background:colors['editor.background']}},
  ...tokenColors.filter(rule=>rule.scope)
 ];
 return {settings:rules.map(({scope,settings})=>({
  scope,settings:{
   ...settings,
   foreground:settings.foreground?.replace(/^(#[a-f0-9]{6})ff$/iu,'$1'),
   background:settings.background?.replace(/^(#[a-f0-9]{6})ff$/iu,'$1')
  }
 }))};
}
/** Each configuration has independent token metadata; switching only affects CSS, and does not reuse other configurations' ruleStack/colorMap. */
export function load_code_themes(){return loading ||= (async()=>{
 await loadWASM(wasm.buffer);
 const sources=new Map([['source.c',c],['source.cpp',cpp],['source.cpp.embedded.macro',macro],['source.c.platform',platform]].map(([scope,value])=>[scope as string,parseRawGrammar(JSON.stringify(value),'grammar.json')]));
 for(const [scope,grammar]of Object.entries(language_catalog.grammars))sources.set(scope,parseRawGrammar(JSON.stringify(grammar),'grammar.json'));
 const fallback={scopeName:'source.code-fallback',patterns:Object.entries(fallback_scopes).map(([key,name])=>({match:`\\b${key}\\b`,name}))};
 sources.set(fallback.scopeName,parseRawGrammar(JSON.stringify(fallback),'fallback.json'));
 const semantic={scopeName:'source.semantic-fallback',patterns:Object.entries(semantic_scopes).sort((a,b)=>b[0].length-a[0].length).map(([key,name])=>({match:`\\b${key.replaceAll(".","\\.")}\\b`,name}))};
 sources.set(semantic.scopeName,parseRawGrammar(JSON.stringify(semantic),'semantic.json'));
 const registries=modes.map(mode=>new Registry({theme:token_theme(mode),onigLib:Promise.resolve({createOnigScanner:patterns=>new OnigScanner(patterns),createOnigString:text=>new OnigString(text)}),getInjections:grammar_injections,loadGrammar:async scope=>sources.get(scope)||null}));
 const grammars=await Promise.all(registries.map(async registry=>({grammars:Object.fromEntries(await Promise.all(Object.entries(code_languages).map(async([id,scope])=>[id,(await registry.loadGrammarWithConfiguration(scope,0,{balancedBracketSelectors:['*'],unbalancedBracketSelectors:[]}))!]))),fallback:(await registry.loadGrammar(fallback.scopeName))!,semantic:(await registry.loadGrammar(semantic.scopeName))!})));
 const css:string[]=[];
 modes.forEach((mode,index)=>{
  const prefix=`:root[data-workspace-code-theme=${mode}] #write`,colors=themes[mode].colors;
  // Let highlight inheritance carry the color through inline tokens without styling every node.
  css.push(`:root[data-workspace-code-theme=${mode}] [data-typora-selection-matches]::highlight(typora-selection-match){background-color:${colors['editor.selectionHighlightBackground']}}`);
  css.push(`${prefix} :is(.md-fences:not(.md-diagram),.CodeMirror,pre:not(.md-diagram),pre code){color:${colors['editor.foreground']}!important;background-color:${colors['editor.background']}!important}`,`${prefix} .CodeMirror-linenumber{color:${colors['editorLineNumber.foreground']}!important}`);
  // Markdown surfaces follow the reader theme; tokens and standalone source editors keep their palette.
  css.push(`${prefix} :is(.md-fences:not(.md-diagram),pre:not(.md-diagram,.CodeMirror-line,.CodeMirror-line-like)){background-color:var(--theme-code,${colors['editor.background']})!important}`,`${prefix} :is(.md-fences:not(.md-diagram) .CodeMirror,pre:not(.md-diagram) code){background-color:transparent!important}`);
  css.push(`${prefix} :where(.CodeMirror-line span,pre code span){color:${colors['editor.foreground']}!important}`);
  // Map the host fallback token first; the precise metadata rules of real TextMate are arranged after that.
  for(const key of Object.keys(fallback_scopes)){
   const aliases:Record<string,string[]>={variable:['variable-2'],type:['variable-3','qualifier'],string:['string-2'],meta:['metatag'],def:['function']};
   const metadata=grammars[index].fallback.tokenizeLine2(key,INITIAL).tokens[1],color=registries[index].getColorMap()[(metadata>>>15)&511];
   css.push(`${prefix} :is(.cm-${key},.lookup-code-${key}${(aliases[key]||[]).map(alias=>',.cm-'+alias+',.lookup-code-'+alias).join('')}){color:${color}!important}`);
  }
  registries[index].getColorMap().forEach((color,id)=>{if(color)css.push(`${prefix} :is(.cm-vsc-${mode}-fg-${id},.vsc-${mode}-fg-${id}){color:${color}!important}`,`${prefix} :is(.cm-vsc-${mode}-bg-${id},.vsc-${mode}-bg-${id}){background-color:${color.toLowerCase()===colors['editor.background'].toLowerCase()?'transparent':color}!important}`);});
  for(let style=0;style<16;style++)css.push(`${prefix} :is(.cm-vsc-${mode}-style-${style},.vsc-${mode}-style-${style}){font-style:${style&1?'italic':'normal'}!important;font-weight:${style&2?'bold':'normal'}!important;text-decoration:${[style&4?'underline':'',style&8?'line-through':''].filter(Boolean).join(' ')||'none'}!important}`);
  css.push(code_editor_state_css(mode));
 });
 const pair=(language:string):themed_grammar=>({tokenizeLine(line,stack){
  const results=grammars.map((grammar,index)=>grammar.grammars[language].tokenizeLine2(line,stack[index]));
  const boundaries=[...new Set([0,line.length,...results.flatMap(result=>Array.from(result.tokens).filter((_,index)=>index%2===0))])].filter(n=>n<=line.length).sort((a,b)=>a-b),positions=modes.map(()=>0);
  return {ruleStack:results.map(result=>result.ruleStack) as code_stack,tokens:boundaries.slice(0,-1).map((start,index)=>({startIndex:start,endIndex:boundaries[index+1],style:results.map((result,side)=>{while(positions[side]+2<result.tokens.length&&result.tokens[positions[side]+2]<=start)positions[side]+=2;return metadata_class(modes[side],result.tokens[positions[side]+1]);}).join(' ')}))};
 }});
 const profiles=Object.fromEntries(modes.map((mode,index)=>{
  const registry=registries[index],grammar=grammars[index];
  const rule=(token:string,metadata:number)=>({token,foreground:registry.getColorMap()[(metadata>>>15)&511],fontStyle:[metadata&(1<<11)?'italic':'',metadata&(2<<11)?'bold':'',metadata&(4<<11)?'underline':'',metadata&(8<<11)?'strikethrough':''].filter(Boolean).join(' ')});
  const rules=[...Object.keys(fallback_scopes).map(key=>rule(key,grammar.fallback.tokenizeLine2(key,INITIAL).tokens[1])),...Object.keys(semantic_scopes).map(key=>rule(key,grammar.semantic.tokenizeLine2(key,INITIAL).tokens[1]))];
  return [mode,{grammars:grammar.grammars,colors:registry.getColorMap(),rules}];
 }));
 const paired=Object.fromEntries(Object.keys(code_languages).map(language=>[language,pair(language)]));return {grammars:paired,c:paired.c,cpp:paired.cpp,css:css.join('\n'),profiles};
})().catch(error=>{loading=undefined;throw error;});}

export async function bind_code_theme(){
 const data=await load_code_themes(),style=document.createElement('style');style.id='typora-code-official-code-theme';style.textContent=data.css;document.head.append(style);
 const root=document.documentElement,previous=root.getAttribute('data-workspace-code-theme');
 const refresh=()=>{const mode=workspace_code_theme();if(root.dataset.workspaceCodeTheme!==mode)root.dataset.workspaceCodeTheme=mode;};
 refresh();const release=observe_workspace_theme(refresh);
 return ()=>{release();style.remove();if(previous===null)root.removeAttribute('data-workspace-code-theme');else root.setAttribute('data-workspace-code-theme',previous);};
}
