import assert from 'node:assert/strict';

export async function checkExamImport({send, base, until, js, socket, readFileSync, db, mf}, width) {
  await send('Page.navigate',{url:base+'/index.html#exam-imports'});
  await until("!!document.querySelector('[data-ei-upload]')");
  await js("(()=>{const f=document.querySelector('[data-ei-upload]');const dt=new DataTransfer();dt.items.add(new File(['1. Synthetic question?\\nA. One B. Two C. Three D. Four\\n答案：B'],'browser.txt',{type:'text/plain'}));f.querySelector('[name=file]').files=dt.files;f.querySelector('[name=source]').value='Synthetic source 2026';f.querySelector('[name=confirm]').checked=true;f.querySelector('button').click()})()");
  await until("document.querySelector('[data-ei-text]')?.value.includes('Synthetic question')");
  await js("document.querySelector('[data-ei-meta] [name=confirm]').click();document.querySelector('[data-ei-add]').click()")
  assert.equal(await js("document.querySelector('[data-ei-meta] [name=confirm]').checked"),false)
  await js("document.querySelector('[data-ei-meta] [name=confirm]').click()")
  await js("(()=>{const select=document.querySelector('[data-ei-group]');select.value='0';select.dispatchEvent(new Event('change'))})()")
  assert.match(await js("document.querySelector('[data-ei-text]').value"),/Synthetic question/)
  await js("(()=>{const previous=window.confirm;window.confirm=()=>true;document.querySelector('[data-ei-group]').value='1';document.querySelector('[data-ei-group]').dispatchEvent(new Event('change'));document.querySelector('[data-ei-remove]').click();window.confirm=previous})()")
  await js("document.querySelector('[data-ei-parse]').click()")
  await js("(()=>{const field=document.querySelector('[data-ei-json]');field.value='[]';field.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-ei-save]').click()})()")
  await until("document.querySelector('[data-ei-msg]').textContent.includes('未应用')")
  assert.equal(await js("document.querySelector('[data-ei-addq]').disabled"),true)
  await js("document.querySelector('[data-ei-undo]').click()")
  assert.equal(await js("document.querySelector('[data-ei-addq]').disabled"),false)
  await js("document.querySelector('[data-ei-group-form] [name=locator]').value='page 1';document.querySelector('[data-ei-group-form] [name=locator]').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-ei-confirm]').checked=true;document.querySelector('[data-ei-approve]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已确认入私人题库')");
  assert.equal(await js("TierStudio.data.items.some(x=>x.importId&&x.source.includes('Synthetic source 2026')&&x.questions[0].answer==='B')"),true);
  // The importer does not need the school list. Enter the actual studio before assembling.
  await js("document.querySelector('.ei-workspace a[href=\"#studio\"]').click()");
  await until("!!document.querySelector('#tier-form') && !!Hub.data?.schools && TierStudio.data.items.some(x=>x.importId)");
  const trace=await js(`(()=>{
    const u=TierStudio.data.items.find(x=>x.importId);
    const c={schema:'tiers-v1',schoolId:'pku',subject:'英语',minutes:20,name:'Import provenance fixture',topics:[],fullReadingSets:false,excludeAttempted:false,excludeGenerated:false,excludeMaterials:false,rows:[{section:'mc',tier:u.tier,count:1}]};
    const p=DifficultyEngine.makePacket({...TierStudio.data,items:[u]},c,Hub.data,{},()=>0.5);
    const b=p.blocks[0],host=document.createElement('div'),md=StudyFlow.packetMarkdown(p);
    host.hidden=true;
    document.body.append(host);
    try {
      StudyHome.show(host,StudyExams.MixedBlock,{block:b,index:1,review:false});
      return {q:b.questions[0].originalNumber,html:host.textContent.includes('Synthetic source 2026')&&host.textContent.includes('原题1')&&!!host.querySelector('[data-import-source]'),markdown:md.includes('Synthetic source 2026')&&md.includes('原题1')};
    } finally {
      StudyHome.clear(host);
      host.remove();
    }
  })()`);
  assert.deepEqual(trace,{q:1,html:true,markdown:true});
  assert.equal(await js("ExamImportParser.parse('1. Question?\\nA. One B. Two C. Three D. Four\\n答案：B\\n参考答案：1.C').questions[0].answer"),'');
  await js("document.querySelector('#screen .page-heading a[href=\"#exam-imports\"]').click()");
  await until("location.hash==='#exam-imports' && !!document.querySelector('[data-ei-file]')");
  await js("window.__eiReload=true");await send('Page.reload');await until("!window.__eiReload");await until("!!document.querySelector('[data-ei-file]')");
  await js("document.querySelector('[data-ei-file]').click()");
  await until("document.querySelector('[data-ei-meta] [name=source]')?.value==='Synthetic source 2026' && document.querySelector('[data-ei-group-form] [name=locator]')?.value==='page 1' && document.querySelector('[data-ei-questions] [data-q=answer]')?.value==='B'");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-ei-delete]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已删除') && !document.querySelector('[data-ei-file]')");
  // Exercise the bundled compatibility worker even when CI runs a current Chromium.
  if(width===390)await js("window.examPdfVariant=()=>'.legacy'")
  const fixture=readFileSync('scripts/fixtures/exam-mixed.pdf.b64','utf8').trim();
  await js(`(()=>{const f=document.querySelector('[data-ei-upload]'),dt=new DataTransfer();
   dt.items.add(new File([Uint8Array.from(atob('${fixture}'),c=>c.charCodeAt(0))],'mixed.pdf',{type:'application/pdf'}));
   f.elements.file.files=dt.files;f.elements.source.value='Synthetic PDF';f.elements.confirm.checked=true;f.requestSubmit();})()`);
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已自动保存待审核')",1200);
  await until("!!document.querySelector('[data-ei-original-text]') && !!document.querySelector('[data-ei-revised-text]')");
  if(width===390)assert.ok(await js("performance.getEntriesByType('resource').some(x=>x.name.endsWith('/ocr/pdf/pdf.legacy.js'))"))
  await js("document.querySelector('[data-ei-preview]').click()");
  await until("document.querySelector('[data-ei-original-canvas]')?.hidden===false");
  assert.ok(await js("document.querySelector('[data-ei-original-canvas]').width>0"));
  await js("document.querySelector('[data-crop=left]').value='99';document.querySelector('[data-ei-crop-ocr]').click()");
  assert.match(await js("document.querySelector('[data-ei-review-status]').textContent"),/裁剪范围无效/);
  await js("document.querySelector('[data-crop=left]').value='0';document.querySelector('[data-ei-rotate]').click()");
  await until("document.querySelector('[data-ei-rotate]')?.disabled===false");
  await js("document.querySelector('[data-ei-use-page]').click()");
  assert.equal(await js("document.querySelector('[data-ei-text]').dataset.sourcePage"),'1');
  await js("document.querySelector('[data-ei-revised-text]').value+='\\nQA revised';document.querySelector('[data-ei-revised-text]').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-ei-save]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已保存待审核') && document.querySelector('[data-ei-revised-text]')?.value.includes('QA revised')");
  assert.equal(await js("document.querySelector('[data-ei-original-text]').value.includes('QA revised')"),false);
  await js("window.__pdfReload=true");await send('Page.reload');await until("!window.__pdfReload");
  await until("!!document.querySelector('[data-ei-file]')");
  await js("document.querySelector('[data-ei-file]').click()");
  await until("ExamImports.record?.groups?.[0]?.questions?.length===2");
  assert.deepEqual(await js("ExamImports.record.groups[0].questions.map(q=>[q.sourceNumber,q.sourcePage,q.answer])"),[[1,1,'A'],[2,3,'B']]);
  assert.deepEqual(await js("ExamImports.record.groups[0].questions[0].options"),['Blue','Red','Green','Yellow']);
  assert.match(await js("ExamImports.record.groups[0].pdfPages[1]"),/Practice English Examination/);
  assert.equal(await js("ExamImports.record.approved"),false);
  await js("document.querySelector('[data-ei-confirm]').checked=true;document.querySelector('[data-ei-approve]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已确认入私人题库')");
  assert.equal(await js("ExamImports.record.groups[0].questions[1].sourcePage"),3);
  const importId=JSON.stringify(await js("ExamImports.record.id"));
  const importedStock=`TierStudio.data.items.filter(item=>item.importId===${importId}).length`;
  assert.equal(await js(importedStock),2);
  await js("location.hash='#studio'");
  await until("!!document.querySelector('[data-tier-stock]')");
  await js("window.__pdfApprovedStock = [...document.querySelectorAll('[data-tier-stock]')].map(node=>Number(node.textContent))");
  await js("location.hash='#exam-imports'");
  await until("!!document.querySelector('[data-ei-file]')");
  await js("document.querySelector('[data-ei-file]').click()");
  await until("ExamImports.record?.approved===true && !!document.querySelector('[data-ei-extract]')");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-ei-extract]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已自动保存待审核')",1200);
  assert.equal(await js("ExamImports.record.approved"),false);
  assert.equal(await js(importedStock),0);
  await js("location.hash='#studio'");
  await until("!!document.querySelector('[data-tier-stock]')");
  assert.ok(await js("[...document.querySelectorAll('[data-tier-stock]')].some((node,i)=>Number(node.textContent)<window.__pdfApprovedStock[i])"),'draft questions must disappear from visible stock before preview');
  await js("location.hash='#exam-imports'");
  await until("!!document.querySelector('[data-ei-file]')");
  await js("document.querySelector('[data-ei-file]').click()");
  await until("!!document.querySelector('[data-ei-delete]')");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-ei-delete]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已删除') && !document.querySelector('[data-ei-file]')");
  await js("(()=>{const f=document.querySelector('[data-ei-upload]'),dt=new DataTransfer();dt.items.add(new File(['Queue fixture A'],'queue-a.txt'));dt.items.add(new File(['Queue fixture B'],'queue-b.txt'));dt.items.add(new File(['Queue fixture A'],'queue-duplicate.txt'));f.elements.file.files=dt.files;f.elements.source.value='Synthetic queue';f.elements.confirm.checked=true;f.requestSubmit();})()");
  await until("document.querySelector('[data-ei-msg]')?.textContent.includes('2/3 已保存原件')");
  assert.equal(await js("document.querySelectorAll('[data-ei-file]').length"),2);
  assert.equal(await js("!!document.querySelector('[data-ei-edit]')"),false);
  for(const item of (await db.prepare("SELECT id,object_key FROM private_exam_imports WHERE owner_id=?").bind('browser-fixture').all()).results){
   const response=await mf.dispatchFetch('https://study.test/api/exam-imports',{method:'POST',headers:{'oai-authenticated-user-id':'browser-fixture','oai-authenticated-user-email':'browser-fixture@qa.invalid','Content-Type':'application/json'},body:JSON.stringify({action:'delete',id:item.id,revision:1})});
   assert.equal(response.status,200,await response.text());
  }
  console.log('PASS: cross-page PDF text, real scan OCR, preview, crop validation and upload queue at width '+width);
}
