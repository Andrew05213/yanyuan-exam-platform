import assert from 'node:assert/strict';

export async function checkLegacyReading({send, mf, base, until, js, state}) {
 // Local lab observations, not production Core Web Vitals.
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.__qaVitals={lcp:null,cls:null};for(const type of ['largest-contentful-paint','layout-shift']){try{if(!PerformanceObserver.supportedEntryTypes.includes(type))continue;if(type==='layout-shift')window.__qaVitals.cls=0;new PerformanceObserver(list=>{for(const e of list.getEntries()){if(type==='largest-contentful-paint')window.__qaVitals.lcp=e.startTime;else if(!e.hadRecentInput)window.__qaVitals.cls+=e.value;}}).observe({type,buffered:true});}catch{}}`});
 for(const width of [390,1440]){
  const title='月光与海 '+width;
  const fixture={id:'dh-'+width,revision:0,action:'save',metadata:{title,author:'QA',source:'测试原文',tags:'',language:'zh',format:'paste'},body:'月光洒落。\n月光明亮。'};
  const saved=await mf.dispatchFetch('https://study.test/api/humanities',{method:'POST',headers:{'oai-authenticated-user-id':'browser-fixture'},body:JSON.stringify(fixture)});
  assert.equal(saved.status,200);
  const translationFixtures=[
    ['dh-en-a-'+width,'English translation A','Moonlight falls softly.\nThe traveler has not returned.'],
    ['dh-en-b-'+width,'English translation B','The moonlight gently falls.\nThe traveler did not return.']
  ];
  for(const [id,title,body] of translationFixtures){
    const response=await mf.dispatchFetch('https://study.test/api/humanities',{
      method:'POST',headers:{'oai-authenticated-user-id':'browser-fixture','Content-Type':'application/json','Origin':'https://study.test'},
      body:JSON.stringify({id,revision:0,action:'save',metadata:{title,author:'QA',source:'translation fixture',tags:'',language:'en',format:'paste'},body})
    });
    assert.equal(response.status,200,await response.text());
  }
  await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<500});
  await send('Page.navigate',{url:base+'/humanities'});
  await until('Array.from(document.querySelectorAll("button")).some(b=>b.textContent.includes('+JSON.stringify(title)+'))');
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes('+JSON.stringify(title)+')).click()');
  await until('document.querySelector("#dh-original-text")?.value.includes("月光")');
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="计算并保存").click()');
  await until('document.querySelector(".dh-work ol li button")?.textContent==="月光"');
  await js('document.querySelector(".dh-work ol li button").click()');
  await until('document.querySelectorAll("mark").length===2');
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+2'),true);
  for(const [name,bytes,reason] of [['empty.txt',[],'文件为空'],['bad.txt',[255,255],'编码无效'],['bad.docx',[80,75,0],'DOCX'],['long.txt',256001,'超过 256,000']]){
    await js(`(()=>{const input=document.querySelector('input[type=file]'),dt=new DataTransfer();dt.items.add(new File([new Uint8Array(${JSON.stringify(bytes)})${typeof bytes==='number'?'.fill(65)':''}],${JSON.stringify(name)}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await until('document.querySelector("[role=status]").textContent.includes('+JSON.stringify(reason)+')');
    assert.equal(await js('document.querySelector("#dh-original-text").value'),'月光洒落。\n月光明亮。');
  }
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="添加主题").click()');
  await until('!!document.querySelector(".dh-work article")');
  await js(`(()=>{const article=document.querySelector(".dh-work article");for(const [selector,value] of [["input","月色"],["textarea","反复描写月光。"],["label:nth-of-type(1) input","月色"]]){const n=article.querySelector(selector);Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n),"value").set.call(n,value);n.dispatchEvent(new Event("input",{bubbles:true}));}const n=article.querySelectorAll("textarea")[1];Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n),"value").set.call(n,"月光洒落");n.dispatchEvent(new Event("input",{bubbles:true}));})()`);
  // showRun publishes the saved revision before the archive refresh completes.
  // Hold one real response on mobile to exercise this intermediate render.
  const button = 'Array.from(document.querySelectorAll(".dh-work article button")).find(b=>b.textContent==="核对原文")'
  let resume
  if(width===390) state.pendingArchive=new Promise(resolve=>{resume=resolve})
  try {
    await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="保存个人分析版本").click()')
    await until('document.body.innerText.includes("个人修订版")')
    if(resume) assert.equal(await js(button+'?.matches(":disabled")'),true,'the archive refresh still owns the fieldset')
  } finally {
    resume?.()
    delete state.pendingArchive
  }
  // A parent fieldset can disable a button even when button.disabled is false.
  await until(button+'?.matches(":enabled")')
  await js(button+'.click()')
  await until('document.querySelector("#dh-evidence mark")?.textContent==="月光洒落"');
  await js('(()=>{const root=document.querySelector(".dh-compare"),select=root.querySelector("select"),set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set;set.call(select,"translation-versions");select.dispatchEvent(new Event("change",{bubbles:true}));})()');
  await until('document.querySelectorAll(".dh-compare select").length===3');
  await js('(()=>{const s=document.querySelectorAll(".dh-compare select"),set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set;set.call(s[1],'+JSON.stringify('dh-en-a-'+width)+');s[1].dispatchEvent(new Event("change",{bubbles:true}));set.call(s[2],'+JSON.stringify('dh-en-b-'+width)+');s[2].dispatchEvent(new Event("change",{bubbles:true}));})()');
  await js('Array.from(document.querySelectorAll(".dh-compare button")).find(b=>b.textContent==="读取文本并生成段落对应").click()');
  await until('document.querySelectorAll(".dh-compare-row").length>=2');
  await js('Array.from(document.querySelectorAll(".dh-compare button")).find(b=>b.textContent==="保存并生成报告").click()');
  await until('document.querySelector(".dh-compare")?.innerText.includes("比较报告")');
  assert.equal(await js('document.querySelectorAll(".dh-compare mark.dh-added,.dh-compare mark.dh-removed").length>0'),true);
  assert.equal(await js('!!Array.from(document.querySelectorAll(".dh-compare button")).find(b=>b.textContent==="导出 Markdown 报告")'),true);
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+2'),true);
  const graphHref=await js('document.querySelector(".dh-compare a[href*=kgFocus]")?.href');
  assert.ok(graphHref,'saved comparison should link to the private knowledge graph');
  await send('Page.navigate',{url:graphHref});
  await until('document.querySelector("[data-kg-detail] h2")?.innerText.includes('+JSON.stringify('月光与海 ')+')');
  assert.equal(await js('document.querySelector("[data-kg-detail]").innerText.includes("分析来源")'),true);
  const reportHref=await js('Array.from(document.querySelectorAll("[data-kg-detail] a")).find(a=>a.getAttribute("href")?.startsWith("/humanities?run="))?.href');
  assert.ok(reportHref,'graph analysis node should link back to its saved report');
  await send('Page.navigate',{url:reportHref});
  await until('!!Array.from(document.querySelectorAll(".dh-compare a")).some(a=>a.href.includes("passage=p2"))');
  await js('Array.from(document.querySelectorAll(".dh-compare a")).find(a=>a.href.includes("passage=p2")).click()');
  await until('!!document.querySelector("#dh-source-p2")');
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+2'),true);
  // A long, valid file stays intact until the owner expressly saves the volumes.
  await js(`(()=>{const input=document.querySelector('input[type=file]'),dt=new DataTransfer();dt.items.add(new File(['A'.repeat(32000)+'Z'],'boundary.txt'));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await until("document.querySelector('#dh-original-text')?.value==='A'.repeat(32000)+'Z'&&!!document.querySelector('[data-preview-volumes]')");
  assert.equal(await js("!!document.querySelector('[data-save-original]')"),false);
  console.log('PASS translation comparison, private graph, report and exact source passage navigation at width '+width);
 }
}
