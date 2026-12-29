import assert from 'node:assert/strict';

export async function checkQuestionRecovery({send, state, fakeQuestion, base, until, js}) {
 // Keep recovery fixtures out of the earlier shared workspace/usage checks.
 for(const width of [390,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width===390});
  // Drop the submission response at the gateway, after the real worker has
  // stored the result. The browser must recover with GET and without retrying POST.
  const fromPosts=state.questionPostAttempts,fromCalls=state.questionCalls,fromDrops=state.interruptedQuestionResponses;
  const questionLabel='Verona stage fixture '+width;
  fakeQuestion({items:[{title:questionLabel,text:'',questions:[{
    stem:'Which Shakespeare play takes place in Verona and dramatizes a rivalry between two families?',
    options:['Hamlet','Romeo and Juliet','Macbeth','King Lear'],answer:'B',
    analysis:'The Montagues and Capulets are the rival families in the Verona setting of Romeo and Juliet.',tag:'Shakespeare',
  }]}]});
  fakeQuestion({reviews:[{n:1,ok:true,answer:'B',reason:'The Capulets and Montagues belong to Romeo and Juliet.'}]});
  state.dropNextQuestionResponse=true;
  await send('Page.navigate',{url:base+'/?aiStudio=1&testViewport='+width+'#studio'});
  await until("!!document.querySelector('#ai-generate') && !document.querySelector('#ai-generate').disabled && !document.querySelector('#ai-studio').hidden");
  await js(`(()=>{const type=document.querySelector('#ai-type');type.value='literary';type.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#ai-count').value='1';document.querySelector('#ai-topic').value='Shakespeare network fixture ${width}';document.querySelector('#ai-form').requestSubmit();})()`);
  await until("document.querySelector('#ai-status')?.textContent.includes('已取回 1 题') && document.querySelector('#ai-preview')?.textContent.includes("+JSON.stringify(questionLabel)+")");
  assert.deepEqual([state.questionPostAttempts-fromPosts,state.questionCalls-fromCalls,state.interruptedQuestionResponses-fromDrops],[1,2,1]);
  await js('window.__previousQuestionPage=true');
  await send('Page.reload',{ignoreCache:true});
  await until("!window.__previousQuestionPage && !!document.querySelector('[data-ai-action=recover]') && !document.querySelector('#ai-recovery').hidden && !document.querySelector('#ai-studio').hidden");
  await js("document.querySelector('[data-ai-action=recover]').click()");
  await until("document.querySelector('[data-ai-recovery-status]')?.textContent.includes('已恢复完成') && document.querySelector('#ai-preview')?.textContent.includes("+JSON.stringify(questionLabel)+")");
  assert.deepEqual([state.questionPostAttempts-fromPosts,state.questionCalls-fromCalls],[1,2]);
  console.log('PASS: Chromium topic generation automatically recovers a 504, and reload restores the same batch without another model call at width '+width);
 }
}
