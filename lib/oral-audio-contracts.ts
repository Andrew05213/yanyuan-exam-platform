import {AccessError} from './user-access';
export const AUDIO_MAX_BYTES=10*1024*1024;
export function wavMetrics(bytes:Uint8Array){
 const bad=()=>new AccessError('原音分析需要1—300秒、10 MB以内的16位PCM WAV；其他格式仍可保存播放。',415);
 if(bytes.length<44||bytes.length>AUDIO_MAX_BYTES)throw bad();const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),str=(p:number,n:number)=>String.fromCharCode(...bytes.slice(p,p+n));
 if(str(0,4)!=='RIFF'||str(8,4)!=='WAVE'||v.getUint32(4,true)+8!==bytes.length)throw bad();
 let channels=0,rate=0,align=0,dataStart=-1,dataLength=0,fmt=false,p=12;
 for(;p+8<=bytes.length;){const tag=str(p,4),n=v.getUint32(p+4,true),start=p+8;if(start+n>bytes.length)throw bad();
  if(tag==='fmt '){if(fmt||n<16||v.getUint16(start,true)!==1||v.getUint16(start+14,true)!==16)throw bad();fmt=true;channels=v.getUint16(start+2,true);rate=v.getUint32(start+4,true);align=v.getUint16(start+12,true);if(![1,2].includes(channels)||rate<8000||rate>48000||align!==channels*2||v.getUint32(start+8,true)!==rate*align)throw bad();}
  if(tag==='data'){if(dataStart!==-1)throw bad();dataStart=start;dataLength=n;}p=start+n+n%2;if(p>bytes.length)throw bad();
 }
 if(p!==bytes.length||!fmt||dataStart<0||!dataLength||dataLength%align)throw bad();const frames=dataLength/align,duration=frames/rate;if(duration<1||duration>300)throw bad();
 const window=Math.round(rate*.02);let silent=0,run=0,pauses=0,longest=0,peak=0;const finish=()=>{if(run/rate>=.3){pauses++;longest=Math.max(longest,run/rate);}run=0;};
 for(let i=0;i<frames;i+=window){let sum=0;const count=Math.min(window,frames-i);for(let j=0;j<count;j++){let sample=0;for(let c=0;c<channels;c++){const s=v.getInt16(dataStart+(i+j)*align+c*2,true)/32768;sample+=s;peak=Math.max(peak,Math.abs(s));}sum+=(sample/channels)**2;}if(Math.sqrt(sum/count)<.015){silent+=count;run+=count;}else finish();}finish();
 return {durationSeconds:Math.round(duration*100)/100,estimatedSilentSeconds:Math.round(silent/rate*100)/100,estimatedPauseCount:pauses,longestEstimatedPauseSeconds:Math.round(longest*100)/100,nearSilent:peak<.02,scope:'静音与停顿是能量阈值估计，包含首尾静音，不是精确人声检测。'};
}
export function audioRate(transcript:string,duration:number,language='English'){
 if(language!=='English'||!transcript.trim()||/[^\u0000-\u024f\u2000-\u206f]/u.test(transcript))return {wordCount:null,wordsPerMinute:null};const wordCount=(transcript.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)||[]).length;return {wordCount,wordsPerMinute:wordCount?Math.round(wordCount*60/duration):null};
}
export const SPEECH_DIMENSIONS={
 pronunciation:'Pronunciation · 元音与辅音',stress:'Stress · 单词与句子重音',
 intonation:'Intonation · 语调',connectedSpeech:'Connected Speech · 连读与弱读',
 fluency:'Fluency · 流利度、停顿与节奏',
} as const;

export function validateAudioFeedback(input:unknown,duration:number){
 const bad=()=>new AccessError('音频模型反馈格式无效，未生成语音评分。',502);
 const text=(value:unknown,limit:number):value is string=>typeof value==='string'&&value.trim().length>0&&value.length<=limit;
 if(!input||typeof input!=='object'||Array.isArray(input))throw bad();
 const r=input as Record<string,unknown>;
 if(typeof r.assessable!=='boolean'||typeof r.transcript!=='string'||r.transcript.length>16000||
    !text(r.summary,2000)||!['low','medium','high'].includes(String(r.confidence))||
    !Array.isArray(r.dimensions)||r.dimensions.length!==5||!Array.isArray(r.practice)||
    r.practice.length>10||r.practice.some(value=>!text(value,600)))throw bad();
 if(!r.assessable&&r.transcript!=='')throw bad();
 const dimensions=Object.entries(SPEECH_DIMENSIONS).map(([id,name])=>{
  const matches=r.dimensions as unknown[];
  const entries=matches.filter((value):value is Record<string,unknown>=>!!value&&typeof value==='object'&&(value as Record<string,unknown>).id===id);
  if(entries.length!==1)throw bad();
  const item=entries[0],{score,reason,evidence}=item;
  if(!text(reason,1000)||!Array.isArray(evidence)||evidence.length>3)throw bad();
  if(score===null){if(evidence.length)throw bad();}
  else if(!r.assessable||r.confidence==='low'||typeof score!=='number'||!Number.isInteger(score)||score<0||score>20||!evidence.length)throw bad();
  const observations=evidence.map(value=>{
   if(!value||typeof value!=='object')throw bad();
   const {words,observation,advice,startSeconds,endSeconds}=value;
   if(!text(words,160)||!text(observation,600)||!text(advice,600))throw bad();
   if(startSeconds!==null||endSeconds!==null){
    if(typeof startSeconds!=='number'||typeof endSeconds!=='number'||!Number.isFinite(startSeconds)||!Number.isFinite(endSeconds)||
       startSeconds<0||endSeconds<=startSeconds||endSeconds>duration)throw bad();
   }
   return {words,observation,advice,startSeconds,endSeconds};
  });
  return {id,name,max:20,score:score as number|null,reason,evidence:observations};
 });
 const score=dimensions.every(item=>item.score!==null)?dimensions.reduce((sum,item)=>sum+(item.score??0),0):null;
 return {assessable:r.assessable,transcript:r.transcript,summary:r.summary,confidence:String(r.confidence),dimensions,score,practice:r.practice as string[]};
}

export type TranscriptReview={status:"unavailable"|"manual-review"|"provisional";message:string;silentRatio:number};
export function transcriptReview(feedback:{assessable:boolean;confidence:string},metrics:{durationSeconds:number;estimatedSilentSeconds:number}):TranscriptReview{
 const silentRatio=metrics.durationSeconds>0?Math.min(1,Math.max(0,metrics.estimatedSilentSeconds/metrics.durationSeconds)):1;
 if(!feedback.assessable)return {status:"unavailable",message:"模型无法可靠识别这段录音；请对照原音手动补充转写，不要把空白结果当作已完成。",silentRatio};
 if(feedback.confidence==="low")return {status:"manual-review",message:"模型置信度较低；请逐句核对转写后再用于练习。",silentRatio};
 if(silentRatio>=0.35)return {status:"manual-review",message:"录音中的静音或停顿比例较高；转写可能不完整，请逐句核对。",silentRatio};
 return {status:"provisional",message:"这是模型生成的临时转写，不是正式成绩；请对照原录音核对后再使用。",silentRatio};
}
