import assert from 'node:assert/strict';

export async function checkLiteratureTrails({send, base, until, js}, width) {
  await send('Page.navigate',{url:base+'/literature#relations'});
  await until("document.querySelector('[data-domain] details a')?.href.includes('Gitanjali')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await send('Page.navigate',{url:base+'/literature#transmission'});
  await until("document.querySelector('.domain-transmission ol')?.textContent.includes('长恨歌')");
  await until("document.querySelector('.domain-transmission [aria-label=跨文化对照]')?.textContent.includes('学术图录支持')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("(()=>{const s=document.querySelector('.domain-transmission select');s.value='zen-literature';s.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.querySelector('.domain-transmission ol')?.textContent.includes('暧昧的日本与我')");
  await js("Array.from(document.querySelectorAll('.domain-transmission ol a')).find(a=>a.textContent==='暧昧的日本与我').click()");
  await until("document.querySelector('[data-domain] h3')?.textContent==='暧昧的日本与我'");
  console.log('PASS sourced literary transmission, comparison and entity navigation at width '+width);
  await send('Page.navigate',{url:base+'/literature?work=research_12#reader'});
  await until("document.querySelector('.reader-work a')?.textContent.includes('查看作品')");
  await js("document.querySelector('.reader-work a').click()");
  await until("document.querySelector('[data-domain] h3')?.textContent==='我是猫'");
  await js("Array.from(document.querySelectorAll('[data-domain] a')).find(a=>a.textContent==='在私人图谱中查看和建立关联').click()");
  await until("Array.from(document.querySelectorAll('.kg-panel h2')).some(x=>x.textContent==='我是猫')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS shared catalog to relation network and personal graph at width '+width);
  // Stage 4.1: real map markers, language filters, timeline events and evidence links.
  await send('Page.navigate',{url:base+'/literature#atlas'});
  await until("document.querySelector('.literary-atlas h2')?.textContent.includes('文学地图与作家时间轴')");
  await until("document.querySelectorAll('.atlas-map-marker').length>=20");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("document.querySelector('.atlas-map-marker[aria-label^=\"绍兴\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  await until("document.querySelector('.atlas-detail-panel')?.innerText.includes('鲁迅')");
  await js("document.querySelector('.atlas-view-switch button:nth-child(2)').click()");
  await until("document.querySelector('.atlas-event')?.innerText.includes('出生于')");
  await js("(()=>{const x=document.querySelector('.atlas-filters select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(x,'ja');x.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.querySelector('.atlas-timeline')?.innerText.includes('夏目漱石')");
  assert.equal(await js("document.querySelector('.atlas-timeline a[href*=\"ndl.go.jp\"]')!==null"),true);
  await js("(()=>{const x=document.querySelector('.atlas-filters input[type=number]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(x,'1900');x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.querySelector('.atlas-timeline')?.innerText.includes('夏目漱石')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS stage 4.1 literary map, source-backed place details, language/year filters and timeline at width '+width);
  await send('Page.navigate',{url:base+'/literature#atlas'});
  await until("!!document.querySelector('.atlas-map-tools select')");
  await js("(()=>{const x=document.querySelector('.atlas-map-tools select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(x,'哥伦比亚');x.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.querySelectorAll('.atlas-map-marker').length===1");
  await js("document.querySelector('.atlas-place-list button').click()");
  await until("document.querySelector('.atlas-detail-panel')?.innerText.includes('生卒 1927–2014')");
  await js("document.querySelector('.atlas-detail-panel .atlas-author-chip').click()");
  await until("Array.from(document.querySelectorAll('.atlas-reading-links a')).some(a=>a.textContent.includes('百年孤独'))");
  await js("Array.from(document.querySelectorAll('.atlas-reading-links a')).find(a=>a.textContent.includes('百年孤独')).click()");
  await until("!!document.querySelector('article[aria-label=百年孤独正文]')");
  await js("history.back()");
  await until("document.querySelector('.atlas-map-tools select')?.value==='哥伦比亚' && document.querySelector('.atlas-detail-panel h3')?.textContent==='加夫列尔·加西亚·马尔克斯'");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS literary map geographic filter, sourced life dates, star prose and restored selection at width '+width);

  // Stage 6: unified personal archive and private-source handoff to training.
  await send('Page.navigate',{url:base+'/literature#integration'});
  await until("document.querySelector('.cross-track-integration h2')?.textContent.includes('两条主线联动')");
  await until("document.querySelector('.cti-source[data-kind=private][data-id=research-fixture] .cti-source-action')!==null");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("document.querySelector('.cti-source[data-kind=private] .cti-source-action').click()");
  await until("document.querySelector('[aria-label=资料驱动出题]')?.textContent.includes('已选用明确版本')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await send('Page.navigate',{url:base+'/literature#integration'});
  await until("document.querySelectorAll('.cti-archive-columns h4').length>=6");
  assert.equal(await js("['阅读历史','文本分析成果','学术文献收藏','学习计划'].every(title=>Array.from(document.querySelectorAll('.cti-archive-columns h4')).some(node=>node.textContent===title))"),true);
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS stage 6 cross-track hub, personal archive categories, note handoff and mobile/desktop layout at width '+width);
  await until("window.__hezhiSearchReady===true");
  await js("document.querySelector('[data-global-search-open]').click()");
  await until("document.querySelector('#global-search-dialog')?.open===true");
  await js("document.querySelector('#gs-form input[name=q]').value='Hamlet';document.querySelector('#gs-form select[name=category]').value='literature';document.querySelector('#gs-form').requestSubmit()");
  await until("!!document.querySelector('#gs-results a[href*=world_en-hamlet]')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("document.querySelector('#global-search-dialog').close()");
  await send('Page.navigate',{url:base+'/index.html#today'});
  await until("!!document.querySelector('[data-global-search-open]') && !document.querySelector('.topbar').inert");
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}))");
  await until("document.querySelector('#global-search-dialog')?.open===true");
  await js("document.querySelector('#gs-form input[name=q]').value='fixture 物哀';document.querySelector('#gs-form select[name=category]').value='notes';document.querySelector('#gs-form').requestSubmit()");
  await until("!!document.querySelector('#gs-results a[href*=research-fixture]')");
  await js("document.querySelector('#global-search-dialog').close()");
  await until("!document.querySelector('#gs-results').textContent");
  console.log('PASS: global search from real literature and learning workspace at width '+width);
  await send('Page.navigate',{url:base+'/#library-center'});
  await until("document.querySelector('#library-query')");
  await js("(()=>{const select=document.querySelector('#library-query select');select.value='notes';select.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("Array.from(document.querySelectorAll('[data-library-center] li a')).some(a=>a.textContent==='Research fixture'&&a.getAttribute('href').endsWith('/reading-notes#note/research-fixture'))");
  await js("document.querySelector('#library-query input').value='nothing-matches-library'");
  await js("document.querySelector('#library-query button').click()");
  await until("document.querySelector('[data-library-center] [role=status]').textContent.includes('暂无符合')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);

  const docWidth=width===390?390:1440;
  await send('Page.navigate',{url:base+'/?taskDocument=dh-'+docWidth+'#task-center'});
  await until("document.querySelector('#task-target')?.value==='dh-"+docWidth+"'");
  const taskReady="!document.querySelector('#task-settings fieldset').disabled";
  await until(taskReady);
  const taskKind=width===390?'study':'review';
  await js("(()=>{const select=document.querySelector('#task-kind');select.value='"+taskKind+"';select.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until(taskReady+" && !document.querySelector('#task-target') && document.querySelector('[data-task-state]')?.textContent==='尚未启用'");
  await js("document.querySelector('[data-task-actions] button').click()");
  await until(taskReady+" && document.querySelector('[data-task-state]')?.textContent.includes('已启用')");
  await js("Array.from(document.querySelectorAll('[data-task-actions] button')).find(b=>b.textContent==='立即执行').click()");
  await until(taskReady+" && document.querySelector('[data-task-log]').textContent.includes('成功')");
  await js("Array.from(document.querySelectorAll('[data-task-actions] button')).find(b=>b.textContent==='暂停任务').click()");
  await until("document.querySelector('[data-task-state]')?.textContent==='已暂停'");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS private library search, source links and task setup, run, pause at width '+width);
  await js("document.querySelector('[data-view=today]').click()");

  await until("document.querySelector('#today-continue')?.getAttribute('href').startsWith('#packet/')");
  const latestPacketLink=await js("document.querySelector('#today-continue').getAttribute('href')");
  await js("document.querySelector('#today-continue').click()");
  await until("!!document.querySelector('.exam-mode-tools') && !Hub.busy");
  assert.equal(await js("location.hash"),latestPacketLink);



}
