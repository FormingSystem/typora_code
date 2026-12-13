import contributions from '../vendor/vscode_languages/contributions.json';

// Host spellings supplement the identifiers and aliases contributed by extensions.
const hints = new Map<string,string>([
  ['clike','c'], ['csrc','c'], ['c++src','cpp'], ['c-sharp','csharp'],
  ['ldscript','linkerscript'], ['armasm','arm'], ['arm-asm','arm'],
  ['python3','python'], ['make','makefile'], ['shellscript','shell'],
]);
const extensions:Record<string,string[]>=contributions.extensions;
export function contributed_suffixes(language:string):readonly string[]{
  return extensions[language==='shell'?'shellscript':language]??[];
}
for (const [id,names] of Object.entries(contributions.aliases)) {
  const language = id === 'shellscript' ? 'shell' : id;
  for (const name of [...names,...contributed_suffixes(language).map(value=>value.slice(1))]) {
    // Generic assembly fences do not identify the instruction set.
    if (language === 'arm' && (name === 'asm' || name === 's')) continue;
    if (!hints.has(name)) hints.set(name,language);
  }
}

export function language_for_hint(value:string, languages:Record<string,string>):string|undefined {
  const hint=value.trim().toLowerCase().replace(/^\./u,'');
  const name=hint.replace(/^(?:text|application)\/(?:x-)?/u,'');
  const language=hints.get(hint) ?? hints.get(name) ?? name;
  return Object.hasOwn(languages,language) ? language : undefined;
}

// Like TMGrammarFactory, match whole scope segments from general to specific.
export function grammar_injections(scope:string):string[] {
  const targets:Record<string,string[]>=contributions.injections;
  const parts=scope.split('.');
  const result=new Set<string>();
  for(let i=1;i<=parts.length;i++){
    for(const injection of targets[parts.slice(0,i).join('.')]??[])result.add(injection);
  }
  return [...result];
}
