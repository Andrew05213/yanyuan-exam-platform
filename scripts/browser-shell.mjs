import assert from 'node:assert/strict';

export async function checkShell({send, base, until, js}) {
 // Shell viewport, navigation and preferences regression. Existing workflow tests still run below.
 for(const width of [320,375,390,430,768,1024,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<=430});
  await send('Page.navigate',{url:base+'/index.html#today'});
  await until("!!document.querySelector('.shell-home-actions') && !document.querySelector('.topbar').inert");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+2"),true,'home page width '+width);
  const metrics=await js("(()=>{const n=performance.getEntriesByType('navigation')[0];return {readyMs:Math.round(performance.now()),domContentLoadedMs:n?.domContentLoadedEventEnd||null,fcpMs:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,lcpSoFarMs:window.__qaVitals?.lcp??null,layoutShiftSum:window.__qaVitals?.cls??null};})()");
  assert.ok(Number.isFinite(metrics.readyMs)&&metrics.readyMs>=0);for(const v of Object.values(metrics))assert.ok(v===null||Number.isFinite(v)&&v>=0);console.log('LAB_METRICS '+JSON.stringify({width,...metrics}));
  assert.equal(await js("document.querySelector('#today-continue').getAttribute('href')"),'#saved');
  assert.equal(await js("document.querySelectorAll('[data-global-search-open]').length"),1,'one global search, shared with the rest of the site');
  assert.equal(await js("!!document.querySelector('.learn-hero') && !!document.querySelector('.learn-research a[href=\"#knowledge-graph\"]') && document.querySelectorAll('.learn-routes > article').length===3"),true);
  await until("!!document.querySelector('#learn-day [data-learn-jump]')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+2"),true,'populated home width '+width);
  if(width===390||width===1440){
   await js("document.querySelector('[data-global-search-open]').click()");
   await until("document.querySelector('#global-search-dialog')?.open && document.activeElement.name==='q'");
   await js("document.activeElement.value='语法';document.activeElement.dispatchEvent(new Event('input',{bubbles:true}))");
   await until("!!document.querySelector('.gs-quick-hit')");
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
   await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await until("!document.querySelector('#global-search-dialog').open && document.activeElement.matches('[data-global-search-open]')");
  }
  if(width<=900){
   assert.equal(await js("document.querySelector('[data-dock=today]').getAttribute('aria-current')"),'page');
   await js("document.querySelector('#dock-menu').click()");
   await until("document.querySelector('#primary-nav').classList.contains('is-open') && document.querySelector('.workspace').inert");
   await js("document.querySelector('#nav-close').click()");
   assert.equal(await js("document.querySelector('.workspace').inert"),false);
   assert.equal(await js("document.querySelector('.topbar').getBoundingClientRect().height<80 && Array.from(document.querySelectorAll('.topbar .wachi-utility button')).every(el=>el.getBoundingClientRect().right<=innerWidth)"),true,'mobile action bar fits '+width);
   await js("document.querySelector('[data-dock=practice]').click()");
   await until("!!document.querySelector('#tier-form')");
   assert.equal(await js("document.querySelector('[data-dock=practice]').getAttribute('aria-current')"),'page');
   assert.equal(await js("document.querySelector('#workspace-section [aria-current=page]').dataset.sectionView"),'studio');
   await js("window.__workspaceHeader=document.querySelector('#workspace-section'); document.querySelector('[data-section-view=exam-imports]').click()");
   await until("document.querySelector('#workspace-section [aria-current=page]')?.dataset.sectionView==='exam-imports' && document.querySelector('#screen').textContent.includes('试卷导入')");
   assert.equal(await js("window.__workspaceHeader===document.querySelector('#workspace-section') && window.__workspaceHeader.dataset.art==='ejiri'"),true);
   await send('Page.navigate',{url:base+'/#studio'});
   await until("!!document.querySelector('#tier-form')");

  }else{
   assert.equal(await js("document.querySelector('.sidebar').scrollWidth<=document.querySelector('.sidebar').clientWidth+1"),true);
   await js("if(!document.body.classList.contains('shell-nav-collapsed'))document.querySelector('#desktop-nav-toggle').click()");
   assert.equal(await js("document.querySelector('#primary-nav').inert"),true);
   await js("document.querySelector('#desktop-nav-toggle').click()");
   assert.equal(await js("document.querySelector('#primary-nav').inert"),false);
   await js("document.querySelector('#context-toggle').click()");
   assert.equal(await js("document.querySelector('#context-panel').hidden"),false);
   assert.equal(await js("document.querySelector('#context-links a').getAttribute('href')"),'#studio');
   await js("document.querySelector('#context-close').click()");
   assert.equal(await js("document.querySelector('#context-panel').hidden"),true);
  }
 }
}
