import fs from "node:fs";
import path from "node:path";
import textmate from "vscode-textmate";
import oniguruma from "vscode-oniguruma";
import assert from "node:assert/strict";
import { transform } from "esbuild";

const { Registry, INITIAL, parseRawGrammar } = textmate;
const { loadWASM, OnigScanner, OnigString } = oniguruma;

const root = process.cwd();
const style_module = await transform(fs.readFileSync(path.join(root, "src/textmate_style.ts"), "utf8"), {
  loader: "ts", format: "esm",
});
const { scope_style } = await import(`data:text/javascript;base64,${Buffer.from(style_module.code).toString("base64")}`);
await loadWASM(fs.readFileSync(path.join(root, "node_modules/vscode-oniguruma/release/onig.wasm")).buffer);

const files = new Map([
  ["source.c", "c.tmLanguage.json"],
  ["source.cpp", "cpp.tmLanguage.json"],
  ["source.cpp.embedded.macro", "cpp.embedded.macro.tmLanguage.json"],
  ["source.c.platform", "platform.tmLanguage.json"],
]);
const registry = new Registry({
  onigLib: Promise.resolve({
    createOnigScanner: (sources) => new OnigScanner(sources),
    createOnigString: (value) => new OnigString(value),
  }),
  loadGrammar: async (scope_name) => {
    const filename = files.get(scope_name);
    if (!filename) return null;
    const grammar_path = path.join(root, "vendor/vscode_cpp/syntaxes", filename);
    return parseRawGrammar(fs.readFileSync(grammar_path, "utf8"), grammar_path);
  },
});

const grammar = await registry.loadGrammar("source.c");
if (!grammar) throw new Error("source.c grammar failed to load");
const line = "p = rcu_dereference(table[id]);";
const result = grammar.tokenizeLine(line, INITIAL);
const function_token = result.tokens.find((token) => line.slice(token.startIndex, token.endIndex) === "rcu_dereference");
if (!function_token?.scopes.some((scope) => scope.startsWith("entity.name.function"))) {
  throw new Error(`function call was not recognized: ${JSON.stringify(result.tokens)}`);
}
console.log(`recognized rcu_dereference as ${function_token.scopes.at(-1)}`);

// Preserve real multi-line macro ruleStack, verify that parsing results after production color mapping still retain each syntax role.
const macro_lines = [
  ["#define raw_local_irq_save(flags) \\", { define: "tm-preprocessor", raw_local_irq_save: "tm-preprocessor", flags: "tm-parameter" }],
  ["    do { \\", { do: "tm-control", "{": "tm-punctuation" }],
  ["        typecheck(unsigned long, flags); \\", { typecheck: "tm-function", unsigned: "tm-keyword", long: "tm-keyword" }],
  ["        flags = arch_local_irq_save(); \\", { "=": "tm-operator", arch_local_irq_save: "tm-function" }],
  ["        if (flags) trace_flags(\"flags\"); /* 保存状态 */ \\", { if: "tm-control", trace_flags: "tm-function" }],
  ["    } while (0)", { while: "tm-control", "0": "tm-number", ")": "tm-punctuation" }],
  ["static void after_macro(void) { return; }", { static: "tm-keyword", after_macro: "tm-function", return: "tm-control" }],
];
for (const language of ["source.c", "source.cpp"]) {
  const language_grammar = await registry.loadGrammar(language);
  assert.ok(language_grammar);
  let stack = INITIAL;
  const styles_seen = new Set();
  for (const [source, expected] of macro_lines) {
    const parsed = language_grammar.tokenizeLine(source, stack);
    stack = parsed.ruleStack;
    const actual = new Map(parsed.tokens.map((token) => {
      const style = scope_style(token.scopes);
      styles_seen.add(style);
      return [source.slice(token.startIndex, token.endIndex).trim(), style];
    }));
    for (const [word, style] of Object.entries(expected)) {
      assert.equal(actual.get(word), style, `${language}: ${word} in ${source}`);
    }
  }
  assert.ok(styles_seen.has("tm-comment"), `${language}: 宏中的注释`);
  assert.ok(styles_seen.has("tm-string"), `${language}: 宏中的字符串`);
  console.log(`${language}: multiline macro colors and following code passed`);
}

// Production color picker uses official tokenColors; the aforementioned assertion only verifies grammar's scope recognition.
const {build}=await import('esbuild');
const bundle=await build({entryPoints:['src/reading_code_theme.ts'],bundle:true,write:false,platform:'node',format:'esm',loader:{'.wasm':'binary'}});
const production=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const themed=await production.load_code_themes();
for(const language of ['c','cpp']){
 const parsed=themed[language].tokenizeLine(line,production.initial_code_stack());
 const token_color=(offset,mode)=>{const token=parsed.tokens.find(token=>token.startIndex<=offset&&token.endIndex>offset),id=token.style.match(new RegExp('vsc-'+mode+'-fg-(\\d+)'))[1];return themed.css.match(new RegExp('vsc-'+mode+'-fg-'+id+'\\)\\{color:([^!]+)'))[1];};
 assert.equal(token_color(0,'dark').toUpperCase(),language==='c'?'#CCCCCC':'#9CDCFE');assert.equal(token_color(0,'light').toUpperCase(),language==='c'?'#3B3B3B':'#001080');
 assert.equal(token_color(line.indexOf('rcu'),'dark').toUpperCase(),'#DCDCAA');assert.equal(token_color(line.indexOf('rcu'),'light').toUpperCase(),'#795E26');
 assert.equal(token_color(line.indexOf('rcu'),'dark_2026').toUpperCase(),'#D2A8FF');
 assert.equal(token_color(line.indexOf('rcu'),'light_2026').toUpperCase(),'#8250DF');
 let stack=production.initial_code_stack();const start=performance.now();
 for(let i=0;i<1000;i++){const source=macro_lines[i%macro_lines.length][0],result=themed[language].tokenizeLine(source,stack);stack=result.ruleStack;assert.equal(result.tokens.map(token=>source.slice(token.startIndex,token.endIndex)).join(''),source);assert(result.tokens.every(token=>['light','dark','dark_2026','light_2026'].every(mode=>token.style.includes('vsc-'+mode+'-'))));}
 console.log(JSON.stringify({language,checks:'production defaults/function/1000 multiline reconstruction with four independent theme stacks',ms:performance.now()-start}));
}

const {default:ts}=await import('typescript'),{createHash}=await import('node:crypto');
const upstream_root='vendor/vscode_themes/',manifest=JSON.parse(fs.readFileSync(upstream_root+'SOURCE.json','utf8'));
for(const [name,hash]of Object.entries(manifest.files))assert.equal(createHash('sha256').update(fs.readFileSync(upstream_root+name)).digest('hex'),hash,name+' upstream SHA256');
function resolve_theme(name){const raw=ts.parseConfigFileTextToJson(name,fs.readFileSync(upstream_root+name,'utf8')).config,parent=raw.include?resolve_theme(raw.include.replace('./','')):{colors:{},tokenColors:[]};return{colors:{...parent.colors,...raw.colors},tokenColors:[...parent.tokenColors,...(raw.tokenColors||[])]};}
assert.deepEqual(JSON.parse(fs.readFileSync(upstream_root+'resolved.json','utf8')),{light:resolve_theme('light_modern.json'),dark:resolve_theme('dark_modern.json'),dark_2026:resolve_theme('2026-dark.json'),light_2026:resolve_theme('2026-light.json')});
console.log('PASS official theme source SHA256 and complete JSONC include resolution');

const language_source=JSON.parse(fs.readFileSync('vendor/vscode_languages/SOURCE.json','utf8'));
assert.equal(createHash('sha256').update(fs.readFileSync('vendor/vscode_languages/grammars.json')).digest('hex'),language_source.bundle_sha256);
assert.equal(createHash('sha256').update(fs.readFileSync('vendor/vscode_languages/THIRD_PARTY_NOTICES.txt')).digest('hex'),language_source.notices_sha256);
const samples={cmake:'# SPDX-License-Identifier: Apache-2.0\nexecute_process(COMMAND ${PYTHON_EXECUTABLE} OUTPUT_VARIABLE WORDSIZE)\nif(WORDSIZE STREQUAL "32")\nendif()',csharp:'// comment\npublic class Sample { string name = "hello"; }',java:'// comment\nclass Sample { String name = "hello"; }',javascript:'/* comment */\nconst value = "hello";',typescript:'const value: string = "hello";',html:'<div class="sample">hello</div>',css:'/* comment */\n.sample { color: red; }',shell:'#!/bin/bash\n# comment\necho "$HOME"',makefile:'# comment\nall: main\n\t@echo hello'};
for(const [language,source]of Object.entries(samples)){
 let stack=production.initial_code_stack();const colors=new Set();
 for(const line of source.split('\n')){
  const result=themed.grammars[language].tokenizeLine(line,stack);stack=result.ruleStack;
  assert.equal(result.tokens.map(token=>line.slice(token.startIndex,token.endIndex)).join(''),line);
  result.tokens.forEach(token=>colors.add(token.style));
 }
 assert(colors.size>1,language+' uses lexical scopes');
}
for(const mode of ['light_2026','dark_2026']){
 const profile=themed.profiles[mode],grammar=profile.grammars.cmake;
 const comment=grammar.tokenizeLine('# SPDX-License-Identifier: Apache-2.0',production.initial_code_stack()[0]);
 assert(comment.tokens.every(token=>token.scopes.some(scope=>scope.startsWith('comment.'))));
 for(const [line,offset,scope]of [['execute_process(COMMAND ${PYTHON_EXECUTABLE})',0,'support.function.cmake'],['execute_process(COMMAND ${PYTHON_EXECUTABLE})',16,'support.function.commandProperty.cmake'],['message("text")',9,'string.']]){
  const parsed=grammar.tokenizeLine(line,production.initial_code_stack()[0]),token=parsed.tokens.find(token=>token.startIndex<=offset&&token.endIndex>offset);
  assert(token.scopes.some(value=>value.startsWith(scope)),JSON.stringify({line,offset,scopes:token.scopes}));
 }
}
const semantic_bundle=await build({entryPoints:['src/source_semantic_tokens.ts'],bundle:true,write:false,platform:'node',format:'esm'});
const semantics=await import('data:text/javascript;base64,'+Buffer.from(semantic_bundle.outputFiles[0].text).toString('base64'));
const encoded=data=>semantics.convert_semantic_tokens({data,token_types:['variable'],token_modifiers:[]});
assert.equal(encoded([0,0,6,0,0,0,2,2,0,0]).length,0,'overlapping tokens must retain lexical fallback');
assert.equal(encoded([0,0,2,0,0,0,2,2,0,0,1,0,3,0,0]).length,15,'adjacent and next-line tokens remain valid');
console.log('PASS common-language TextMate scopes and overlapping semantic-token fallback');

for(const [id,hints] of Object.entries({
 python:['py','pyi','python3','text/x-python'], java:['java','text/x-java'],
 csharp:['C#','cs','csx','text/x-csharp'],css:['CSS','text/css'],
 javascript:['js','mjs','application/javascript'],typescript:['ts','mts','text/typescript'],
 javascriptreact:['jsx'],typescriptreact:['TSX'],shell:['sh','bash','zsh'],
 powershell:['powershell','pwsh','ps1','psd1','psm1'],arm:['arm','armasm','arm-asm'],linkerscript:['ld','lds','ldscript'],cpp:['text/x-c++src'],
})){
 for(const hint of hints)assert.equal(production.normalize_code_language(hint),id,hint);
}
for(const hint of ['constructor','__proto__','not-a-language','','s','asm'])assert.equal(production.normalize_code_language(hint),undefined);
for(const [mode,profile] of Object.entries(themed.profiles)){
 for(const [id,source,roles] of [
  ['arm','mov r0, #42 @ note',{'mov':'support.function.mnemonic','r0':'storage.register','#42':'constant.numeric','note':'comment.'}],
  ['linkerscript','ENTRY(start) /* note */',{'ENTRY':'support.function.builtin','note':'comment.block'}],
  ['shell','echo "hello" # note',{'echo':'support.function.builtin','hello':'string.quoted','note':'comment.line'}],
  ['powershell','Write-Host "hello" # note',{'Write-Host':'support.function.powershell','hello':'string.quoted','note':'comment.line'}]
 ]){
  const {tokens}=profile.grammars[id].tokenizeLine(source,production.initial_code_stack()[0]);
  for(const [sample,scope] of Object.entries(roles)){
   const offset=source.indexOf(sample);
   const token=tokens.find(item=>item.startIndex<=offset&&item.endIndex>offset);
   assert(token?.scopes.some(value=>value.startsWith(scope)),mode+' '+id+' '+sample+' '+token?.scopes);
  }
 }
 const rgb=profile.colors.slice(1).map(color=>color.slice(0,7).toUpperCase());
 assert.equal(new Set(rgb).size,rgb.length,mode+' Monaco RGB IDs match TextMate IDs');
 if(mode.startsWith('light')){
  for(const id of ['javascript','typescript']){
   const result=profile.grammars[id].tokenizeLine2('const value = 1;',production.initial_code_stack()[0]);
   const offset=result.tokens.findIndex((value,index)=>index%2===0&&value===6);
   assert(offset>=0);
   assert.equal(rgb[((result.tokens[offset+1]>>>15)&511)-1],mode==='light'?'#0070C1':'#0550AE',mode+' '+id+' constant');
  }
 }
 for(const id of ['javascript','typescript','javascriptreact','typescriptreact']){
  const grammar=profile.grammars[id];
  const start=grammar.tokenizeLine('/**',production.initial_code_stack()[0]);
  const body=grammar.tokenizeLine(' * @param {string} name Description',start.ruleStack);
  assert(body.tokens.some(token=>token.scopes.includes('storage.type.class.jsdoc')),mode+' '+id+' injected tag');
  assert(body.tokens.some(token=>token.scopes.includes('entity.name.type.instance.jsdoc')),mode+' '+id+' injected type');
  const end=grammar.tokenizeLine(' */',body.ruleStack);
  assert(!grammar.tokenizeLine('const answer = 42;',end.ruleStack).tokens.some(token=>token.scopes.some(scope=>scope.startsWith('comment.'))));
 }
}
console.log('PASS shared VS Code aliases and injected documentation scopes in all four profiles');
