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
