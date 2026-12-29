# 质量门槛与复核

基准取自 PR #147 合并版本。以下检查已纳入仓库 CI。只用本地隔离数据和模拟外部服务。

- `node scripts/check-quality.mjs` 检查应用、组件、业务库、数据库、Worker 的 TS 和 TSX，以及顶层浏览器脚本与测试脚本。TS 使用项目的推荐规则，JS 使用脚本中列明的核心规则。按路径和规则分别限制历史问题数量，新增模块默认零额度。减少旧问题后执行 `node scripts/check-quality.mjs --tighten` 随修复提交。新增问题会先失败。复核时拒绝手工增加旧额度。
- 同一命令检查本地静态运行时导入的环，禁止业务库反向引用 API 路由，禁止组件及文学、数字人文界面直接导入数据库、Worker 或 API 路由。类型引用、动态加载和脚本全局对象不在这项依赖分析中。
- `node scripts/check-study-coverage.mjs` 使用 V8 核对日程、导航、核分三个 TS 模块的函数是否全部执行，覆盖数据只保留在临时目录。此指标不代表全仓行覆盖率或分支覆盖率。完整框架规则另用 `pnpm lint` 查看。
- 完成 `pnpm run build` 后，使用 `CHROME_BIN=/path/to/chrome node scripts/verify_admissions_browser.mjs --release-only` 复核桌面与移动入口。浏览器记录 Resource Timing 中的子资源解码字节数、请求量、脚本数、首屏绘制与页面就绪时间。字节预算按路由阻断回归，时间只做观察。检查主区域中的重复 ID、图像替代文本和 ARIA 关联，并验证键盘操作、可访问名称和布局。
- 合并前以 PR 当前提交对应的完整 CI 为准。完整构建、类型检查、隔离回归、题库核验和 Chromium 用户流程均需通过。局部命令仅用于定位问题。

## 学习入口与研究入口

使用锁文件安装依赖，按仓库现有命令运行 `pnpm dev` 或 `pnpm run build`。这两个入口会生成浏览器资源，直接复制未经构建的 public 目录会缺少启动脚本。内网服务也需要先构建。生成文件不提交。

- `components/study-home.tsx` 负责今日学习。旧哈希入口在会话验证后按需加载，`public/today.js` 只协调挂载、离开和计划编辑器的数据更新。学习与研究共用 `lib/workspace-navigation.ts` 的导航定义。
- `scripts/prepare-study-entry.mjs` 列出兼容脚本的唯一顺序。六组按原有全局作用域压缩，另外保留考试标准和首页桥接脚本。独立入口与旧链接仍可使用原文件。新页面优先放在组件与类型模块中。按需功能在 `public/study-features.js` 登记，并经路由和会话检查进入。
- 修改导航或学习逻辑时，先更新对应的 `prepare-study-*.mjs` 生成文件，之后依次执行以下命令。

```sh
node scripts/prepare-today.mjs --write
node scripts/check-study-assets.mjs --write
node scripts/prepare-study-entry.mjs --write
node scripts/check-study-assets.mjs
```

发布验证要求今日学习脚本请求不超过 10 次，版本对读和对读编辑页各自的子资源解码体积不超过 1,200,000 字节。研究资料进入项目时，只有需要核验星图实体的路径才加载关系数据。数字人文对读的来源和版本信息可独立使用。
