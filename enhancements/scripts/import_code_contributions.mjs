// Regenerate offline contributions from a local VS Code checkout. Never activate extensions.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import ts from 'typescript';

const vendor=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../vendor');
const themes=path.join(vendor,'vscode_themes');
const languages=path.join(vendor,'vscode_languages');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const slots={light:'Light Modern',dark:'Dark Modern',dark_2026:'Dark 2026',light_2026:'Light 2026'};

export function resolve_theme(file,stack=new Set()){
 const name=path.basename(file);
 if(stack.has(name))throw Error('Circular theme include '+name);
 const raw=ts.parseConfigFileTextToJson(name,fs.readFileSync(path.join(themes,name),'utf8'));
 if(raw.error)throw Error('Invalid theme '+name);
 const theme=raw.config;
 const parent=theme.include?resolve_theme(theme.include,new Set([...stack,name])):{colors:{},tokenColors:[]};
 return {colors:{...parent.colors,...theme.colors},tokenColors:[...parent.tokenColors,...(theme.tokenColors??[])]};
}

function generate(root){
 const bundle=read(path.join(languages,'grammars.json'));
 const scopes={c:'source.c',cpp:'source.cpp',...bundle.languages};
 const available=new Set([...Object.keys(bundle.grammars),...Object.values(scopes)]);
 const packages=new Set(['cpp','theme-defaults']);
 const manifest=read(path.join(languages,'SOURCE.json'));
 for(const entry of manifest.files){
  if(entry.path.startsWith('extensions/'))packages.add(entry.path.split('/')[1]);
 }
 const hints={},extensions={},injections={},definitions=new Map();
 const declarations=[];
 for(const entry of manifest.additional_sources){
  if(scopes[entry.language]!==entry.scope)throw Error('Missing grammar '+entry.language);
  if(entry.package)packages.add(entry.package);
  else declarations.push(entry.contributes);
 }
 for(const id of packages)declarations.push(read(path.join(root,'extensions',id,'package.json')).contributes);
 for(const data of declarations){
  for(const theme of data.themes??[])definitions.set(theme.id,theme.path);
  for(const language of data.languages??[]){
   if(!Object.hasOwn(scopes,language.id))continue;
   const names=hints[language.id]??=new Set();
   const suffixes=extensions[language.id]??=new Set();
   for(const suffix of language.extensions??[])suffixes.add(suffix.toLowerCase());
   for(const value of [...language.aliases??[],...language.mimetypes??[]]){
    if(value.toLowerCase()!==language.id)names.add(value.toLowerCase());
   }
  }
  for(const grammar of data.grammars??[]){
   if(!available.has(grammar.scopeName))continue;
   if(grammar.language&&scopes[grammar.language]!==grammar.scopeName)throw Error('Scope mismatch '+grammar.scopeName);
   for(const target of grammar.injectTo??[]){
    if(available.has(target))(injections[target]??=[]).push(grammar.scopeName);
   }
  }
 }
 const sorted=groups=>Object.fromEntries(Object.entries(groups).map(([id,names])=>[id,[...names].sort()]));
 for(const [name,hash] of Object.entries(read(path.join(themes,'SOURCE.json')).files)){
  if(createHash('sha256').update(fs.readFileSync(path.join(themes,name))).digest('hex')!==hash)throw Error('Theme source mismatch '+name);
 }
 const resolved=Object.fromEntries(Object.entries(slots).map(([mode,id])=>[mode,resolve_theme(definitions.get(id))]));
 for(const [file,value] of [[path.join(themes,'resolved.json'),resolved],[path.join(languages,'contributions.json'),{aliases:sorted(hints),extensions:sorted(extensions),injections}]]){
  fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n','utf8');
 }
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(!process.argv[2])throw Error('Expected the VS Code source root');
 generate(process.argv[2]);
}
