import assert from 'node:assert/strict'

export async function verifyNoteEvidence({base,send,js,until,db,screenshot}){
 const owner='browser-fixture'
 for(const width of [390,1280]){
  const id='stanza-'+width
  const name='引文对照 '+width
  const selected='𠮷月、月。'
  await db.prepare('INSERT INTO entries(user_id,id,title,content,status,updated_at) VALUES(?,?,?,?,?,?)').bind(owner,id,name,selected,'在读',new Date().toISOString()).run()
  const project=await db.prepare("SELECT id FROM research_projects WHERE owner_id=? AND json_extract(payload,'$.title')=?").bind(owner,'季节对读 '+width).first()
  await send('Emulation.setDeviceMetricsOverride',{width,height:860,deviceScaleFactor:1,mobile:width===390})
  const target=base+'/index.html?checkNote='+width+'#projects/'+project.id
  await send('Page.navigate',{url:target})
  await until("!!document.querySelector('[data-bench=bench-evidence]')")
  await js(`(()=>{
   const f=document.querySelector('[data-bench=bench-evidence]')
   for(let node=f;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true
   const kind=f.querySelector('[data-kind]')
   kind.value='note'
   kind.dispatchEvent(new Event('change'))
   f.querySelector('[data-term]').value='${name}'
   f.querySelector('[data-search]').click()
  })()`)
  await until(`!!document.querySelector('[data-bench=bench-evidence] [data-source-id] option[value="${id}"]')`)
  await js(`(()=>{
    const f=document.querySelector('[data-bench=bench-evidence]')
    f.querySelector('[data-source-id]').value='${id}'
    f.elements.quote.value='月'
    f.elements.reason.value='记录第二处的上下文'
    f.elements.side.value='background'
    f.querySelector('[data-check-quote]').click()
  })()`)
  await until("document.querySelectorAll('[data-choices] input').length===2")
  await js("document.querySelector('[data-bench=bench-evidence]').requestSubmit()")
  await until("document.querySelector('[data-bench-status]')?.textContent.includes('请选定')")
  await js("document.querySelectorAll('[data-choices] input')[1].click();document.querySelector('[data-bench=bench-evidence]').requestSubmit()")
  const link='[data-evidence-open][href*="noteRevision"]'
  await until(`!!document.querySelector('${link}')`)
  const href=await js(`document.querySelector('${link}').href`)
  assert.equal(new URL(href).searchParams.get('from'),'4')
  await js(`document.querySelector('${link}').click()`)
  await until("document.querySelector('[data-note-quote]')?.textContent==='月'")
  await js("document.querySelector('[aria-label=项目引文] button').click()")
  assert.deepEqual(await js("(()=>{const n=document.querySelector('#note-body');return [n.selectionStart,n.selectionEnd]})()"),[4,5])
  await screenshot('note-proof-'+width)
  await db.prepare("UPDATE entries SET content=?,revision=revision+1 WHERE user_id=? AND id=?").bind('新月。',owner,id).run()
  await send('Page.reload')
  await until("!!document.querySelector('[data-note-stale]')")
  assert.equal(await js("!!document.querySelector('[data-note-quote]')"),false)
  await send('Page.navigate',{url:target})
  await until("document.querySelector('[data-project-workbench]')?.textContent.includes('一处候选')")
  assert.equal(await js(`!!document.querySelector('${link}')`),false)
  console.log('PASS: ambiguous note, explicit choice, UTF-16 location, background and forced manual recheck at width '+width)
 }
}
