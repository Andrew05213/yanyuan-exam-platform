// Opt-in benchmark with consented test recordings. No production records are used.
import {readFile,stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';

const [path,authorization]=process.argv.slice(2);
if(!path||authorization!=='--send-test-audio'||!process.env.OPENAI_API_KEY){
 console.error('Usage: OPENAI_API_KEY=… node scripts/evaluate_oral_audio.mjs fixtures.json --send-test-audio');
 process.exit(2);
}
const manifest=resolve(path),samples=JSON.parse(await readFile(manifest,'utf8'));
const groups=new Set(['standard','mispronounced','slow','fast']);
if(!Array.isArray(samples)||samples.length>8||samples.some(s=>!s||typeof s.file!=='string'||
 typeof s.id!=='string'||!s.id||typeof s.prompt!=='string'||s.prompt.length>2000||!groups.has(s.group))||
 [...groups].some(group=>!samples.some(s=>s.group===group))||new Set(samples.map(s=>s.id)).size!==samples.length){
 throw Error('Use 4–8 uniquely named, consented WAV samples covering standard, mispronounced, slow and fast speech.');
}

const require=createRequire(import.meta.url);
const {build}=require(createRequire(require.resolve('wrangler')).resolve('esbuild'));
const compiled=await build({
 stdin:{resolveDir:resolve(import.meta.dirname,'..'),contents:`
  export {analyzeAudio} from './lib/oral-audio-upstream';
  export {wavMetrics} from './lib/oral-audio-contracts';
 `},
 bundle:true,write:false,platform:'node',format:'esm',
 plugins:[{name:'worker-env',setup(build){
  build.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'fixture'}));
  build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const env={};'}));
 }}],
});
const {analyzeAudio,wavMetrics}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));
const recordings=await Promise.all(samples.map(async sample=>{
 const file=resolve(dirname(manifest),sample.file);
 if((await stat(file)).size>10*1024*1024)throw Error('WAV exceeds 10 MB: '+sample.id);
 const audio=await readFile(file),{durationSeconds,nearSilent}=wavMetrics(audio);
 if(nearSilent||durationSeconds>90)throw Error('Benchmark clips must be audible and 1–90 seconds long: '+sample.id);
 return {...sample,audio,durationSeconds};
}));
const provider={baseUrl:'https://api.openai.com/v1',protocol:'openai-compatible',model:process.env.ORAL_AUDIO_MODEL||'gpt-audio-1.5',apiKey:process.env.OPENAI_API_KEY};
const summaries=[];
for(const sample of recordings){
 const runs=[];
 for(let i=0;i<3;i++){
  const run=await analyzeAudio(provider,sample.audio,sample.durationSeconds,sample.prompt,"",globalThis.fetch);
  runs.push({failure:run.failure,usage:run.counts,dimensions:run.result?.dimensions??null});
 }
 const scored=runs.filter(run=>run.dimensions!==null);
 const stability=(scored[0]?.dimensions??[]).map(({id},index)=>{
  const scores=scored.flatMap(run=>run.dimensions[index].score??[]);
  return {id,assessed:scores.length,spread:scores.length>1?Math.max(...scores)-Math.min(...scores):null};
 });
 summaries.push({id:sample.id,group:sample.group,durationSeconds:sample.durationSeconds,runs,stability});
}
console.log(JSON.stringify({model:provider.model,samples:summaries},null,2));
if(summaries.some(s=>s.runs.some(run=>run.failure)))process.exitCode=1;
