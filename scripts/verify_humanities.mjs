import { blankText, textReducer } from '../app/humanities/text-state.ts'
import assert from 'node:assert/strict';
import {detectLanguage,statistics} from '../lib/humanities/statistics.ts';
for(const [text,lang,word,count] of [
 ['The moon and the moon.\nThe sea.','en','moon',2],
 ['月光洒落。\n月光明亮。','zh','月光',2],
 ['月が光る。\n月を見る。','ja','月',2]
]){
 assert.equal(detectLanguage(text),lang);
 const settings={exclude:true,custom:[]};
 const result=statistics(text,lang,settings);
 assert.deepEqual(result,statistics(text,lang,settings));
 const row=result.rows.find(r=>r.word===word);
 assert.equal(row.count,count);
 for(const hit of row.hits)assert.equal(text.slice(hit.start,hit.end),word);
 assert(!statistics(text,lang,{...settings,custom:[word]}).rows.some(r=>r.word===word));
 if(lang==='en'){assert(result.keywords.includes('moon'));assert(!result.rows.some(r=>r.word==='the'));}
}
assert.equal(detectLanguage('مرحبا'),'und');
console.log('PASS multilingual counts, evidence offsets, stopwords, ranking and replay');

// The editor owns a single source revision. Nothing private from the previous
// document should be offered as a citation, imported file or analysis.
{
  const run = { id: 'run-1', text_id: 'text-a', revision: 2, kind: 'statistics' }
  const document = {
    doc: { body: '合成段落', metadata: { title: '测试', noteIds: ['note_1'] }, digest: 'digest-a' },
    history: [run],
  }
  const open = { type: 'open', id: run.text_id, revision: 2, document, run, passage: 'p2' }
  const loaded = textReducer(blankText(), open)
  const selected = textReducer(loaded, { type: 'passage', value: 'p3' })
  assert.equal(selected.statistics, run)
  assert.equal(selected.sourceDigest, 'digest-a')
  for (const action of [
    { type: 'body', value: '更改原文' },
    { type: 'metadata', changes: { author: '匿名' } },
    {
      type: 'import',
      file: { name: 'synthetic.txt' },
      body: '导入',
      title: '替换',
      language: 'zh',
      format: 'txt',
    },
  ]) {
    const edited = textReducer(selected, action)
    assert.equal(edited.dirty, true)
    assert.equal(edited.revision, 2)
    assert.equal(edited.sourceDigest, '')
    assert.equal(edited.sourceFocus, '')
    assert.equal(edited.projectPassage, '')
    assert.equal(edited.statistics, null)
    assert.deepEqual(edited.history, [run])
  }
  const pending = textReducer(selected, { type: 'suggestions', value: { notes: [{ id: 'note_1' }] } })
  const fresh = textReducer(pending, { type: 'new', domainEntity: 'work:genji' })
  assert.deepEqual(fresh, { ...blankText(), meta: { ...blankText().meta, domainEntity: 'work:genji' } })
  const copy = textReducer(pending, {
    type: 'from-note',
    note: {
      id: 'note_2',
      textId: 'text-b',
      title: '摘录',
      content: '新正文',
      revision: 3,
      domainEntity: '',
    },
  })
  assert.equal(copy.dirty, true)
  assert.equal(copy.revision, 0)
  assert.equal(copy.body, '新正文')
  assert.equal(copy.suggestions, null)
  assert.equal(copy.meta.noteIds, undefined)
  assert.deepEqual(copy.history, [])
  const analysis = textReducer(copy, { ...open, run: { ...run, kind: 'literary-review' } })
  assert.equal(analysis.literary.kind, 'literary-review')
  assert.equal(analysis.statistics, null)
  assert.equal(textReducer(analysis, { ...open, run: { ...run, kind: 'comparison' } }).literary, null)
  console.log(
    'PASS: revision-bound evidence, analysis invalidation, note handoff and clean document reset.',
  )
}
