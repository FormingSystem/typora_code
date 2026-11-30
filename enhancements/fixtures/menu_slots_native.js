// Original Typora isolated copy: semantic and textual geometry of actual top bar / public menu and core Menu.
(async()=>{
  const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],samples=[];
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  const escape=()=>{for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key:'Escape',bubbles:true,cancelable:true}));};
  try{
    const app=window[Symbol.for('typora-code:workspace')].app;
    const original=fs.readFileSync(path.join(base,'workspace/front.md'),'utf8');
    const deadline=Date.now()+10000;
    while(!fs.existsSync(path.join(base,'window_bounds_ready.json'))&&Date.now()<deadline)await pause(50);
    assert(fs.existsSync(path.join(base,'window_bounds_ready.json')),'独立宿主已完成启动窗口调整');
    const inspect=(menu,label_class,check_class,scope)=>{
      const rows=[...menu.querySelectorAll(':scope > button,:scope > li > a')];
      assert(rows.length>0,scope+' 有实际菜单项');
      const metrics=rows.map(row=>{
        const label=row.querySelector(label_class),slot=row.querySelector(check_class),style=getComputedStyle(row);
        const bounds=row.getBoundingClientRect(),label_bounds=label.getBoundingClientRect();const inset=label_bounds.left-bounds.left;assert(Math.abs(label_bounds.top+label_bounds.height/2-bounds.top-bounds.height/2)<1,scope+' 文字垂直居中 '+label.textContent);if(slot){const marker=slot.getBoundingClientRect();assert(Math.abs(marker.left-bounds.left)<1&&Math.abs(marker.width-26)<1,scope+' 标记列宽26px');}
        return {title:label.textContent,role:row.getAttribute('role'),checked:row.getAttribute('aria-checked'),slot:!!slot,inset,padding:parseFloat(style.paddingLeft),glyph:!!slot?.firstElementChild};
      });
      assert(metrics.every(row=>row.slot===(row.role==='menuitemcheckbox')),scope+' 仅勾选能力分配状态槽');
      assert(metrics.every(row=>Math.abs(row.inset-26)<1),scope+' 所有文字共用26px起点');
      assert(metrics.filter(row=>row.slot).every(row=>row.glyph===(row.checked==='true')),scope+' 未勾选保留槽且已勾选显示图标');
      const shortcuts=[...menu.querySelectorAll('.workspace-titlebar-shortcut,.git-menu-shortcut')].map(node=>node.getBoundingClientRect().right);assert(shortcuts.every(right=>Math.abs(right-shortcuts[0])<1),scope+' 快捷键右边缘对齐');assert(menu.scrollWidth<=menu.clientWidth,scope+' 无水平溢出');samples.push({scope,metrics});
    };
    for(const [theme,name] of [['github.css','Github'],['night.css','Night'],['vscode_default_light.css','Cpp Github Consolas']]){
      await JSBridge.invoke('setting.setCurTheme',theme,name);File.setTheme(theme);await pause(650);document.querySelector('#ty-suppress-mode-warning-close-btn')?.click();
      for(const zoom of [1,1.25]){
        reqnode('electron').webFrame.setZoomFactor(zoom);window.resizeTo(1280,850);await pause(200);
        for(const name of ['文件','编辑','段落','格式','视图','转到','主题','终端','帮助']){
          escape();const button=[...document.querySelectorAll('.workspace-titlebar-menu>button')].find(node=>node.textContent===name);assert(!!button,'实际顶栏 '+name);button.click();const deadline=Date.now()+10000;while(!document.querySelector('.workspace-titlebar-popup')&&Date.now()<deadline)await pause(50);
          const popup=document.querySelector('.workspace-titlebar-popup');assert(popup,'已打开实际菜单 '+name);inspect(popup,'.workspace-titlebar-label','.workspace-titlebar-check',theme+'/'+zoom+'/'+name);
          if(name==='格式'){fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage:('format_'+theme+'_'+zoom).replace(/[^a-z0-9_]/g,'_')}));await pause(400);}
          if(name==='编辑')assert(!popup.querySelector('.workspace-titlebar-check'),'真实编辑菜单全部普通命令无空状态列');
          if(name==='视图')assert(!!popup.querySelector('[role=menuitemcheckbox]')&&!!popup.querySelector('[role=menuitem]'),'真实视图菜单混合状态');
          escape();assert(!document.querySelector('.workspace-titlebar-popup'),'Esc正常关闭顶栏');
        }
        document.querySelector('.workspace-preferences-trigger').click();await pause(80);
        inspect(document.querySelector('.workspace-preferences-menu'),'.git-menu-label','.git-menu-check',theme+'/'+zoom+'/齿轮');escape();
        const menu=app.workspace.ribbon.ribbonView.dispalyMenu;
        menu.empty().addItem(item=>item.setTitle('普通')).addItem(item=>item.setTitle('未选').set_checked(false)).addItem(item=>item.setTitle('已选').set_checked(true));menu.showAtPosition({x:100,y:100});await pause(40);
        inspect(menu.containerEl,'.typ-menu-label','.typ-menu-icon',theme+'/'+zoom+'/核心');menu.close();
      }
    }
    assert(fs.readFileSync(path.join(base,'workspace/front.md'),'utf8')===original,'正文未改写');
    fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples,limits:'原始Typora1.14.10/Win11，renderer点击/键盘；未做Win10或物理键鼠现场验收。'},null,2));
  }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'FAIL',checks,samples,error:String(error),stack:error.stack},null,2));}
})();
