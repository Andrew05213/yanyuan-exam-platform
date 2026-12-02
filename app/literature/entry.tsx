import {createRoot} from 'react-dom/client';
import Study from './study';
import './literature.css';

const notebook=location.pathname.replace(/\/$/,"")==="/reading-notes";
document.title=notebook?"研究与读书笔记 · 和知 AI":"全球文学研习 · 和知 AI";
const humanities=location.pathname.replace(/\/$/,"")==="/humanities";
const root=createRoot(document.getElementById('literature-root')!);
if(humanities){
  document.title="数字人文分析工作台 · 和知 AI";
  import("../humanities/workbench").then(({default:Workbench})=>root.render(<Workbench/>)).catch(()=>root.render(<p>分析工作台加载失败，请刷新。</p>));
}else root.render(<Study notebook={notebook}/>);
