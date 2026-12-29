# 学习与研究界面

用户按原来的书签进入页面。会话由服务端确认，私有路由在进入资源加载器前检查身份。兼容入口保持原有哈希和离线缓存键。原始题目、作答记录、口试录音、归档报告的结构没有随展示层变化。

## 代码分工

| 入口 | 组件目录 | 继续由适配脚本处理的职责 |
| --- | --- | --- |
| 组卷、固定卷、生成卷、复盘 | `components/study/exams` | 出题引擎、计时、存档、交卷回执 |
| 口试、作文、翻译和核分 | `components/study/feedback` | 录音设备、图片、异步批改、草稿锁 |
| 错题、到期复习、档案、报告 | `components/study/progress` | 旧数据解码、训练队列、学习计划联动 |
| 跨模块搜索 | `components/study/search` | 快捷键、学习页本地题库速查 |
| 项目、引文、私人图谱 | `components/study/research` | 旧书签和历史记录、项目操作幂等键、来源及逐字定位 |

兼容页按 `lib/study-navigation.ts` 的路由清单加载功能。`public/study-features.js` 在首次需要时完成框架和面板的加载。加载失败可重试。标准 React 路由直接按需导入搜索组件。组件只从参数获得会话接口和数据，不自行构造当前用户。

`components/study/runtime.ts` 从今日学习的同一份 React 导出渲染器和用到的 hooks。`scripts/prepare-study-views.mjs` 把组件分别打包，检查没有复制依赖。同步挂载保留历史控制器初始化计时器、题卡和设备所需的顺序。同一宿主和组件复用根，改变 key 可切换作答上下文。离开页面、移除宿主和切换账户时清理根及副作用。

搜索、项目和图谱用 `lib/workspace-request.ts` 接受已有的会话请求函数，禁止缓存私有响应。切换页面和重新检索会取消旧读取。写请求按原接口核对版本、请求标识或回执，不自动重放。工作台仅对所有者挂载。图谱建议、人工关系和有出处的目录关系分开呈现。

## 复核

按以下顺序更新入口摘要和本地资源。开发和生产构建会生成全部忽略的产物。

```sh
node scripts/prepare-study-navigation.mjs --write
node scripts/prepare-today.mjs --write
node scripts/prepare-study-views.mjs --write
node scripts/check-study-assets.mjs --write
node scripts/prepare-study-entry.mjs --write
node scripts/check-study-assets.mjs
```

`scripts/verify_study_features_loader.mjs` 验证脚本顺序、去重、重试和权限。`scripts/verify_ui_*.mjs` 使用真实组件和合成数据，完整 CI 再从浏览器入口执行作答、批改、复习、跨模块搜索、对读及研究流程。
