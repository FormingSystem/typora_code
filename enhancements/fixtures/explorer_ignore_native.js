// Exercise the real Explorer and Git index on the private desktop.
(async()=>{
  const fs=reqnode('fs'),path=reqnode('path'),cp=reqnode('child_process');
  const base=__CASE_ROOT__,root=path.join(base,'workspace'),checks=[],samples=[];
  const full=name=>path.join(root,name);
  const git=(...args)=>cp.execFileSync('git',['-c','core.hooksPath=.git/unused',...args],{cwd:root,windowsHide:true});
  const write=(name,body)=>fs.writeFileSync(full(name),body,'utf8');
  const rows=()=>[...document.querySelectorAll('.workspace-explorer-row')];
  const row=name=>rows().find(item=>item.dataset.path===full(name));
  const label=name=>row(name)?.querySelector('.workspace-explorer-name');
  const color=name=>label(name)&&getComputedStyle(label(name)).color;
  const ignored=name=>label(name)?.classList.contains('is-git-ignored');
  const wait=async(name,test)=>{
    for(let n=0;n<180;n++){
      if(test()){checks.push(name);return;}
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    throw Error(name);
  };
  const save=result=>fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({...result,checks,samples},null,2));
  try {
    await wait('host ready',()=>fs.existsSync(path.join(base,'window_bounds_ready.json')));
    git('init','-q');
    write('.git/fixture-excludes','/excluded-by-config\n');
    git('config','--local','core.excludesFile',full('.git/fixture-excludes'));
    write('excluded-by-config','global pattern');
    fs.mkdirSync(full('.cache'),{recursive:true});
    write('.cache/result.txt','output');
    write('.config','not ignored');
    const rules='/.cache/\n*.tmp\n!keep.tmp\n';
    write('.gitignore',rules);
    for(const name of ['01 生成.tmp','keep.tmp','tracked.tmp'])write(name,name);
    git('add','-f','--','tracked.tmp');
    window[Symbol.for('typora-code:workspace')].app.commands.run('linux_note:file_explorer');
    await wait('ignored file and directory',()=>ignored('.cache')&&ignored('01 生成.tmp'));
    await wait('normal tracked, dot and negated names',()=>['.config','keep.tmp','tracked.tmp'].every(name=>ignored(name)===false));
    for(const [theme,expected] of [['vscode_2026_default_light.css','rgb(142, 142, 144)'],['vscode_2026_default_dark.css','rgb(140, 140, 140)']]){
      ClientCommand.setTheme(theme,theme);
      await wait(theme,()=>color('.cache')===expected&&color('01 生成.tmp')===expected&&color('keep.tmp')!==expected);
      samples.push({theme,folder:color('.cache'),file:color('01 生成.tmp'),normal:color('keep.tmp')});
    }
    row('.cache').click();
    await wait('expand and decorate ignored child',()=>ignored('.cache/result.txt')&&row('.cache').getAttribute('aria-expanded')==='true');
    const tree=row('.cache').closest('.workspace-explorer-tree');
    tree.focus();
    await wait('selected label follows tree focus',()=>row('.cache').getAttribute('aria-selected')==='true'&&
      color('.cache')===(tree.matches(':focus')?getComputedStyle(row('.cache')).color:color('01 生成.tmp')));
    tree.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',code:'ArrowDown',bubbles:true}));
    await wait('keyboard can select ignored child',()=>row('.cache/result.txt')?.getAttribute('aria-selected')==='true');
    write('.gitignore','/.config\n');
    await wait('configured excludes stay active',()=>ignored('excluded-by-config'));
    await wait('refresh existing labels after rule edit',()=>ignored('.config')&&!ignored('.cache')&&!ignored('.cache/result.txt')&&!ignored('01 生成.tmp'));
    write('.gitignore',rules);
    await wait('restore rules',()=>ignored('01 生成.tmp')&&ignored('.cache/result.txt'));
    git('add','-f','--','01 生成.tmp');
    await wait('refresh tracked file after index change',()=>ignored('01 生成.tmp')===false&&ignored('.cache'));
    save({status:'PASS'});
  } catch(error) {
    save({status:'ERROR',error:String(error.stack),active:document.activeElement?.className,focused:document.hasFocus(),folder:row('.cache')?.className,selection:row('.cache')?.getAttribute('aria-selected'),labelColor:color('.cache'),rowColor:row('.cache')&&getComputedStyle(row('.cache')).color,rows:rows().map(item=>[path.relative(root,item.dataset.path),item.querySelector('.workspace-explorer-name')?.className])});
  }
})();
