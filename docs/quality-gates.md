# 质量门槛与复核

CI 与本机共用 ESLint 配置，覆盖应用、组件、业务库、浏览器源文件、辅助脚本、原型和配置文件。验证使用隔离数据和模拟外部服务。

- `pnpm lint` 与 `node scripts/check-quality.mjs` 都要求错误和警告为零。旧版按文件记录的额度和通用组件的单独豁免均已移除，禁止在源码中内联关闭规则。构建产物和下载的 OCR 资源不纳入统计。
- 旧式浏览器脚本共享同一页面的全局作用域。`scripts/browser-linkage.mjs` 从真实启动清单和按需加载清单收集未解析读取，只在另一个同页面脚本读取顶层声明时标记为已用。局部声明、同名遮蔽、只写和独立页面都不计入。`scripts/verify_browser_bindings.mjs` 验证正反例。
- `node scripts/check-quality.mjs` 检查本地静态运行时导入的环，禁止业务库反向引用 API 路由，禁止组件及文学、数字人文界面直接导入数据库、Worker 或 API 路由。类型引用、动态加载和脚本全局对象不在这项依赖分析中。
- `node scripts/check-study-coverage.mjs` 使用 Node 的 V8 覆盖率报告分别核对日程、导航、核分三个 TypeScript 源模块。每个模块的函数覆盖率须达到 100%，分支覆盖率至少 90%，行覆盖率至少 99%。缺失模块、空计数和测试失败都会阻断合并。覆盖率只代表这三个模块。
- 完成 `pnpm run build` 后，使用 `CHROME_BIN=/path/to/chrome node scripts/verify_admissions_browser.mjs --release-only` 复核桌面与移动入口。浏览器记录 Resource Timing 中的子资源解码字节数、请求量、脚本数、首屏绘制与页面就绪时间。字节预算按路由阻断回归，时间只做观察。检查主区域中的重复 ID、图像替代文本和 ARIA 关联，并验证键盘操作、可访问名称和布局。
- 合并前以 PR 当前提交对应的完整 CI 为准。完整构建、类型检查、隔离回归、题库核验和 Chromium 用户流程均需通过。局部命令仅用于定位问题。

## 学习入口与研究入口

组件分工、可信会话和路由生命周期详见[学习与研究界面](study-views.md)。

使用锁文件安装依赖，按仓库现有命令运行 `pnpm dev` 或 `pnpm run build`。这两个入口会生成浏览器资源，直接复制未经构建的 public 目录会缺少启动脚本。内网服务也需要先构建。生成文件不提交。

- `components/study-home.tsx` 负责今日学习。旧哈希入口在会话验证后按需加载，`public/today.js` 只协调挂载、离开和计划编辑器的数据更新。学习与研究共用 `lib/workspace-navigation.ts` 的导航定义。
- `scripts/prepare-study-entry.mjs` 列出兼容脚本的唯一顺序。六组按原有全局作用域压缩，另外保留考试标准和首页桥接脚本。独立入口与旧链接仍可使用原文件。新页面优先放在组件与类型模块中。按需功能在 `public/study-features.js` 登记，并经路由和会话检查进入。
- 修改导航或学习逻辑时，先更新对应的 `prepare-study-*.mjs` 生成文件，之后依次执行以下命令。

```sh
node scripts/prepare-today.mjs --write
node scripts/prepare-study-views.mjs --write
node scripts/check-study-assets.mjs --write
node scripts/prepare-study-entry.mjs --write
node scripts/check-study-assets.mjs
```

发布验证要求今日学习脚本请求不超过 10 次。390 和 1280 像素宽度下，今日学习、文学目录、版本选择和对读编辑的子资源解码总量分别不得超过 800,000、1,120,000、1,200,000、900,000 字节。研究资料进入项目时，只有需要核验星图实体的路径才加载关系数据。数字人文对读的来源和版本信息可独立使用。

## 大项目、恢复与回退

- 隔离回归使用 `node --experimental-strip-types scripts/verify_research_load.mjs`。临时 SQLite 包含两位合成所有者、100 个项目和 1,000 份归档。验证分批回填、目录可见性、已过期的写入、他人写入、正文与归档保留，以及备份后删除测试源库内一位所有者的数据时，独立还原库仍能恢复所有记录。以脚本输出为准。
- `RESEARCH_STRESS` 对比同一项目从 SQLite 返回的序列化结果和绑定参数的字节数。目录值对应其中一位所有者的列表。数值反映应用进程与数据库之间的数据量，不能推算物理读写、服务端解析成本、线上延迟或资费。SQLite 仍会改写项目 JSON 原件。
- 完整构建后运行 `node --experimental-strip-types scripts/verify_worker_rollback.mjs`。脚本仅使用临时 Miniflare D1 和 R2，停掉本地 Worker 后复制两种绑定，在独立目录用另一份实例还原并写入，核对笔记、附件原文、试卷草稿、版本、对读回执、归档及项目目录。最后重新打开未参与写入的原目录，对八张原始表逐行计算摘要并核对二进制附件的内容。CI 使用当前构建读取旧结构。
- 跨版本演练可在命令末尾追加已核验的旧构建的 `dist/server` 目录。升级前的 Worker 在新结构上读写还原副本，再由新版本检查相同内容和目录。此流程不会撤销迁移，也不会连接远程绑定。部署前仍应按实际托管环境独立验证备份、权限与恢复。
