# 质量门槛与复核

基准取自 PR #147 合并版本。以下检查已纳入仓库 CI。只用本地隔离数据和模拟外部服务。

- `node scripts/check-quality.mjs` 检查应用、组件、业务库、数据库、Worker 的 TS 和 TSX，以及顶层浏览器脚本与测试脚本。TS 使用项目的推荐规则，JS 使用脚本中列明的核心规则。按路径和规则分别限制历史问题数量，新增模块默认零额度。减少旧问题后执行 `node scripts/check-quality.mjs --tighten` 随修复提交。新增问题会先失败。复核时拒绝手工增加旧额度。
- 同一命令检查本地静态运行时导入的环，禁止业务库反向引用 API 路由，禁止组件及文学、数字人文界面直接导入数据库、Worker 或 API 路由。类型引用、动态加载和脚本全局对象不在这项依赖分析中。
- `node scripts/check-study-coverage.mjs` 使用 V8 核对日程、导航、核分三个 TS 模块的函数是否全部执行，覆盖数据只保留在临时目录。此指标不代表全仓行覆盖率或分支覆盖率。完整框架规则另用 `pnpm lint` 查看。
- 完成 `pnpm run build` 后，使用 `CHROME_BIN=/path/to/chrome node scripts/verify_admissions_browser.mjs --release-only` 复核桌面与移动入口。浏览器记录 Resource Timing 中的子资源解码字节数、请求量、脚本数、首屏绘制与页面就绪时间。字节预算按路由阻断回归，时间只做观察。检查主区域中的重复 ID、图像替代文本和 ARIA 关联，并验证键盘操作、可访问名称和布局。
- 合并前以 PR 当前提交对应的完整 CI 为准。完整构建、类型检查、隔离回归、题库核验和 Chromium 用户流程均需通过。局部命令仅用于定位问题。
