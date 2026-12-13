// Exercise cold source activation without warming up Markdown readers.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],samples=[];
 const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const wait=async(test,label)=>{for(let i=0;i<400;i++){if(await test())return;await pause(25);}throw Error(label);};
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 const palettes=[
  ['vscode_default_dark.css','dark','rgb(86, 156, 214)','rgb(106, 153, 85)'],
  ['vscode_2026_default_dark.css','dark_2026','rgb(255, 123, 114)','rgb(139, 148, 158)'],
  ['vscode_default_light.css','light','rgb(0, 0, 255)','rgb(0, 128, 0)'],
  ['vscode_2026_default_light.css','light_2026','rgb(207, 34, 46)','rgb(110, 119, 129)']
 ];
 const cases=[
  ['c','c','int answer(void) { return 42; } // note','int'],
  ['cpp','cpp','namespace demo { int answer() { return 42; } } // note','int'],
  ['ld','linkerscript','ENTRY(start) /* note */','ENTRY'],
  ['sh','shell','echo "hello" # note','echo'],
  ['ps1','powershell','Write-Host "hello" # note','Write-Host'],
  ['s','arm','mov r0, #42 @ note','mov'],
  ['S','arm','.syntax unified\nmov r0, #42 @ note','mov'],
  ['py','python','def greet(name): return "hello" # note','def'],
  ['java','java','public class Demo { String text = "hello"; } // note','class'],
  ['cs','csharp','public class Demo { string text = "hello"; } // note','class'],
  ['css','css','.card { color: red; } /* note */','color'],
  ['js','javascript','const label = "hello"; // note','const'],
  ['ts','typescript','const label: string = "hello"; // note','const']
 ];
 try{
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'window ready');
  for(const [extension,language,source,keyword] of cases){
   const target=path.join(base,'workspace',extension==='S'?'startup.S':'palette.'+extension);
   fs.writeFileSync(target,source,'utf8');
   await files.open_file(target);
   const active=()=>core.app.workspace.activeLeaf.view;
   await wait(()=>active().file_path===target&&active().editor?.focused_editor()?.getModel(),'source '+language);
   const editor=active().editor.focused_editor(),model=editor.getModel();
   assert(model.getLanguageId()===language,'model '+language);
   const tokens=()=>[...editor.getDomNode().querySelectorAll('.view-line span span')];
   await wait(()=>tokens().some(node=>node.textContent.trim()===keyword),'keyword '+language);
   const painted=tokens().map(node=>({text:node.textContent,color:getComputedStyle(node).color}));
   const marker=painted.find(token=>token.text.trim()===keyword);
   const comment=painted.find(token=>token.text.includes('note'));
   assert(comment&&marker.color!==comment.color,'comment and language role '+language);
   assert(model.getValue()===source&&fs.readFileSync(target,'utf8')===source,'source retained '+language);
   samples.push({language,marker,comment});
   const function_role=['arm','linkerscript','powershell','shell'].includes(language);
   if(!function_role&&language!=='c'&&language!=='cpp')continue;
   editor.setPosition({lineNumber:1,column:5});
   for(const [theme,mode,type_color,comment_color] of palettes){
    ClientCommand.setTheme(theme,theme);
    await wait(()=>document.documentElement.dataset.workspaceCodeTheme===mode,'theme '+mode);
    await wait(()=>model.tokenization.hasAccurateTokensForLine(model.getLineCount()),'tokens '+language+' '+mode);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const type_node=tokens().find(node=>node.textContent.trim()===keyword);
    const note=tokens().find(node=>node.textContent.includes('note'));
    const type=type_node&&getComputedStyle(type_node).color;
    const annotation=note&&getComputedStyle(note).color;
    samples.push({language,mode,type,annotation});
    const function_color=mode.startsWith('light')?'rgb(121, 94, 38)':'rgb(220, 220, 170)';
    assert(type===(function_role?function_color:type_color)&&annotation===comment_color,'palette '+language+' '+mode+' '+type+' '+annotation);
    assert(editor.getModel()===model&&editor.getPosition().column===5,'model and cursor '+language+' '+mode);
    assert(model.getValue()===source&&fs.readFileSync(target,'utf8')===source,'text '+language+' '+mode);
   }
  }
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack||error),checks,samples},null,2));}
})();
