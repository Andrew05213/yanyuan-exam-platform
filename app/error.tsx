"use client";
import { WorkspaceLink } from "../components/workspace-links";

export default function PageError({reset}:{reset:()=>void}){
 return <main className="wachi-error">
  <h1>暂时无法打开此页面</h1>
  <p>可以重试，或返回学习中心继续其他工作。</p>
  <button type="button" onClick={reset}>重试</button>
  <WorkspaceLink to="today">返回学习中心</WorkspaceLink>
 </main>;
}
