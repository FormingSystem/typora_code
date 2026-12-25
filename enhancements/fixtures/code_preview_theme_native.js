// R068.12: compare production readers with actual native fence token colors.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],samples=[],initial_mode_count=Object.keys(window.CodeMirror.modes).length;
 const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host,renderer=core.app.features.markdownRenderer;
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const wait=async(test,label)=>{for(let i=0;i<400;i++){if(await test())return;await pause(25);}throw Error(label);};
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 const sources={bash:'#!/bin/bash\n# comment\nname="hello"\nif [ "$name" ]; then\n  echo "$name" 42\nfi',tex:'% comment\n\\begin{equation}\n  x = \\frac{42}{2}\n\\end{equation}',js:'/* multi\n\nline comment */\nfunction greet(name) {\n  const value = "hello";\n  return name + value + 42;\n}',c:'#define COUNT 42\nint main(void) {\n  const char *s = "hello"; // comment\n  return COUNT;\n}',cpp:'#include <vector>\nstd::vector<int> values;\nconst char *s = "hello"; // comment\nint count = 42;'};
 sources.cmake='# SPDX-License-Identifier: Apache-2.0\nexecute_process(COMMAND ${PYTHON_EXECUTABLE} OUTPUT_VARIABLE WORDSIZE)\nif(WORDSIZE STREQUAL "32")\nendif()';
 sources.python='def greet(name: str):\n    return "hello" # comment';
 sources.ts='const value: string = "hello"; // comment';
 sources.csharp='// comment\npublic class Sample { string name = "hello"; }';
 sources.java='// comment\nclass Sample { String name = "hello"; }';
 sources.html='<div class="sample">hello</div>';
 sources.css='/* comment */\n.sample { color: red; }';
 sources.makefile='# comment\nall: main\n    @echo hello';
 sources.ld='ENTRY(start) /* comment */';
 sources.arm='mov r0, #42 @ comment';
 sources.powershell='Write-Host "hello" # comment';
 sources.unknown_fixture='plain value <thing>\nsecond line 42';
 const themes=[['vscode_default_dark.css','dark'],['vscode_2026_default_dark.css','dark_2026'],['vscode_default_light.css','light'],['vscode_2026_default_light.css','light_2026']];
 const directory=path.join(base,'workspace');
 const characters=root=>{const out=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;while(node=walker.nextNode()){const color=getComputedStyle(node.parentElement).color;for(const value of node.nodeValue.replace(/\u00a0/g,' ').replace(/\u200b/g,''))out.push({value,color,bracket:node.parentElement.className.includes('bracket-highlighting-')});}return out;};
 try{
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'window ready');
  reqnode(path.join(_options.userDataPath,'typora_code/assets/update/workspace_update_service.cjs')).check_update=async()=>undefined;
  const text='# preview_palette_marker\n\n'+Object.entries(sources).map(([language,source])=>'```'+language+'\n'+source+'\n```\n').join('\n');
  const file=path.join(directory,'all.md'),reading_file=path.join(directory,'all_read.md');fs.writeFileSync(file,text,'utf8');fs.writeFileSync(reading_file,text,'utf8');
  await pause(400);
  window.dispatchEvent(new CustomEvent('linux-note-search-selection',{detail:{query:'preview_palette_marker'}}));
  const panel=()=>document.querySelector('.linux-note-workspace-search');
  await wait(()=>panel()?.dataset.state==='ready'&&panel().querySelectorAll('.workspace-search-match').length===2,'two search files');
  panel().querySelector('.workspace-search-file[data-path$="all_read.md"]>summary').click();
  await wait(()=>panel().querySelector('.workspace-lookup-markdown')?.shadowRoot.querySelector('code.language-bash span'),'search before native fences');
  const shadow=panel().querySelector('.workspace-lookup-markdown').shadowRoot;
  assert(!!shadow.querySelector('[class*=vsc-]'),'shared TextMate tokens available for initial search');
  await files.open_file(file);await wait(()=>File.bundle.filePath===file&&!File.isFileLoading(),'open corpus');
  const holder=document.createElement('div'),reader=document.createElement('div');holder.style.cssText='position:fixed;right:20px;top:160px;width:360px;height:500px;overflow:auto;z-index:9000';document.body.append(holder);holder.append(reader);
  renderer.renderTo(text,reader,file);
  for(const [language,source] of Object.entries(sources)){
   const fence=()=>document.querySelector('#write .md-fences[lang="'+language+'"] .CodeMirror');
   document.querySelector('#write .md-fences[lang="'+language+'"]').scrollIntoView({block:'center'});
   await wait(()=>fence()?.CodeMirror,'native '+language);const cm=fence().CodeMirror;
   if(['c','cpp','arm','powershell','ld','bash'].includes(language))await wait(()=>cm.getOption('mode')==='linux-note-vscode-textmate-'+({ld:'linkerscript',bash:'shell'}[language]||language),'TextMate '+language);
   const reveal_code=async root=>{
    const node=root.querySelector('code.language-'+language);
    const view=node.closest('.visual-code-view');
    (view||node).scrollIntoView({block:'center'});
    if(view&&node.closest('pre').hidden){
     // The media toolbar is mounted outside both the reader and its shadow root.
     view.dispatchEvent(new PointerEvent('pointerleave'));
     const previous=new Set(document.querySelectorAll('.reading-media-entry.is-revealed'));
     view.dispatchEvent(new PointerEvent('pointerenter'));
     const toolbar=[...document.querySelectorAll('.reading-media-entry.is-revealed')].find(item=>!previous.has(item));
     toolbar.querySelector('.reading-image-more').click();
     toolbar.querySelector('.reading-image-control-row button').click();
     view.dispatchEvent(new PointerEvent('pointerleave'));
     await wait(()=>node.getClientRects().length,'visible preview source '+language);
    }
   };
   await reveal_code(reader);
   if(language!=='unknown_fixture')await wait(()=>reader.querySelector('code.language-'+language+' span'),'split tokens '+language);else await pause(150);
   await reveal_code(shadow);
   for(const [theme,identity] of themes){
    ClientCommand.setTheme(theme,theme);await wait(()=>document.documentElement.dataset.workspaceCodeTheme===identity,'theme '+identity);await pause(250);
    const visual=fence().closest('.visual-code-native');
    if(visual){
     // Hidden CodeMirror lines retain the old mode. Sample the first visible frame without forcing a refresh.
     if(!fence().offsetWidth){
      await wait(()=>visual.querySelector('.visual-code-view'),'native visual '+language);
      const view=visual.querySelector('.visual-code-view');
      view.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0}));
      await new Promise(resolve=>requestAnimationFrame(resolve));
     }
    }else{cm.refresh();await pause(80);}
    assert(fence().offsetWidth>0,'visible native source '+language+' '+identity);
    const heading_color=identity.startsWith('dark')?'rgb(206, 145, 120)':'rgb(0, 102, 204)';
    assert(getComputedStyle(document.querySelector('#write h1')).color===heading_color,'preserve colored native heading '+language+' '+identity);
    assert(getComputedStyle(shadow.querySelector('h1')).color===heading_color,'preserve colored preview heading '+language+' '+identity);
    if(language==='cmake'){fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage:'four_themes_'+identity}));await pause(500);}
    assert([...fence().querySelectorAll('pre.CodeMirror-line')].every(line=>getComputedStyle(line).marginBottom==='0px'),'native line boxes exclude Markdown paragraph spacing '+language+' '+identity);
    const native=[...fence().querySelectorAll('.CodeMirror-code .CodeMirror-line')].flatMap((line,index)=>[...(index?[{value:'\n',color:null}]:[]),...characters(line)]);
    assert(native.map(item=>item.value).join('')===source,'native source '+language+' '+identity+' '+JSON.stringify(native.map(item=>item.value).join('')));
    if(language==='html'&&identity==='dark'){
     // VS Code 68070681 dark_vs.json assigns distinct scopes to tag delimiters and names.
     const delimiters=native.filter(item=>'<>/'.includes(item.value)),tag=native.slice(1,4);
     fs.writeFileSync(path.join(base,'html_first_frame.json'),JSON.stringify({width:fence().offsetWidth,mode:cm.getOption('mode'),delimiters,tag}));
     assert(delimiters.length===5&&delimiters.every(item=>item.color==='rgb(128, 128, 128)'),'HTML punctuation.definition.tag');
     assert(tag.every(item=>item.color==='rgb(86, 156, 214)'),'HTML entity.name.tag');
    }
    assert(getComputedStyle(fence()).backgroundColor==='rgba(0, 0, 0, 0)','transparent editor on the Markdown fence '+language+' '+identity);
    const results=[];
    for(const [kind,code] of [['split',reader.querySelector('code.language-'+language)],['search',shadow.querySelector('code.language-'+language)]]){
     if(visual)assert(code.getClientRects().length,kind+' visible source '+language+' '+identity);
     const actual=characters(code);if(actual.at(-1)?.value==='\n')actual.pop();
     assert(actual.map(item=>item.value).join('')===source,kind+' source '+language+' '+identity);
     const differences=actual.flatMap((item,index)=>item.value!=='\n'&&item.color!==native[index]?.color?[{index,value:item.value,actual:item.color,expected:native[index]?.color}]:[]);
     results.push({kind,differences,background:getComputedStyle(code.closest('pre')).backgroundColor,tokens:[...code.querySelectorAll('span')].map(span=>({text:span.textContent,cls:span.className,color:getComputedStyle(span).color}))});
     samples.push({language,identity,kind,differences,mode:cm.getOption('mode'),native_bg:getComputedStyle(fence().closest('.md-fences')).backgroundColor,preview_bg:getComputedStyle(code.closest('pre')).backgroundColor});
     assert(!differences.length,kind+' colors '+language+' '+identity+' '+JSON.stringify(differences.slice(0,8)));
     assert(getComputedStyle(code.closest('pre')).backgroundColor===getComputedStyle(fence().closest('.md-fences')).backgroundColor,kind+' background '+language+' '+identity);
    }
    assert(!reader.querySelector('.CodeMirror')&&!shadow.querySelector('.CodeMirror'),'readers have no editors '+language+' '+identity);
    assert(File.editor.getMarkdown().trim()===text.trim(),'main document retained '+language+' '+identity);
    fs.writeFileSync(path.join(base,'sample_'+language+'_'+identity+'.json'),JSON.stringify(results,null,2));
   }

  }
  const files_by_language={python:'py',java:'java',csharp:'cs',css:'css',js:'js',ts:'ts'};
  for(const [language,extension] of Object.entries(files_by_language)){
   const target=path.join(directory,'palette.'+extension),source=sources[language];
   fs.writeFileSync(target,source,'utf8');
   await files.open_file(target,{source:true});
   const active=()=>core.app.workspace.activeLeaf.view;
   await wait(()=>active().file_path===target&&active().editor?.focused_editor()?.getModel(),'source '+language);
   const editor=active().editor.focused_editor(),model=editor.getModel();
   const code=reader.querySelector('code.language-'+language);
   for(const [theme,identity] of themes){
    ClientCommand.setTheme(theme,theme);
    await wait(()=>document.documentElement.dataset.workspaceCodeTheme===identity,'source theme '+identity);
    await wait(()=>model.tokenization.hasAccurateTokensForLine(model.getLineCount()),'visible tokens '+language+' '+identity);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const expected=characters(code).filter(item=>item.value.trim());
    const actual=[...editor.getDomNode().querySelectorAll('.view-lines .view-line')].flatMap(characters).filter(item=>item.value.trim());
    const differences=expected.flatMap((item,index)=>(item.color===actual[index]?.color||actual[index]?.bracket&&'(){}[]'.includes(item.value))&&item.value===actual[index]?.value?[]:[{index,item,actual:actual[index]}]);
    samples.push({language,identity,kind:'source',differences});
    assert(expected.length>0&&new Set(expected.map(item=>item.color)).size>=3,'distinct roles '+language+' '+identity);
    assert(model===editor.getModel()&&model.getValue()===source,'retain model '+language+' '+identity);
    assert(actual.length===expected.length&&!differences.length,'source colors '+language+' '+identity+' '+JSON.stringify(differences.slice(0,3)));
   }
  }
  renderer.release(reader);holder.remove();assert(document.querySelectorAll('#typora-code-official-code-theme').length===1,'one shared theme owner after all theme switches');
  assert(fs.readFileSync(file,'utf8')===text&&fs.readFileSync(reading_file,'utf8')===text,'source file bytes retained');
  fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage:'code_preview_colors'}));await pause(500);
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples,initial_mode_count},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack||error),checks,samples,diagnostic:{markdown:File.editor.getMarkdown(),path:File.bundle.filePath,cm:typeof window.CodeMirror,resolver:typeof window.getCodeMirrorMode,modes:Object.keys(window.CodeMirror?.modes||{}),native:document.querySelector('#write .CodeMirror')?.CodeMirror?.getOption('mode')}},null,2));}
})();
