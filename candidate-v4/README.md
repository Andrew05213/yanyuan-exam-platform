# 和知 AI 双空间候选版

这是可独立验收的第一批改动。运行中的应用继续使用原入口、账户、存储和 API。候选版在本目录独立构建，不注册生产路由，不写生产数据。共用代码的改动只有在 `scripts/verify-ci.mjs` 增加一项回归套件。

- [基线和技术债](docs/audit.md) 按用户路径列出需要保留的行为与风险。
- [目标架构和迁移验收](docs/architecture.md) 列出备考与研究两条路径、迁移顺序和退回条件。
- [可计算的基线](checks/reference.json) 与 [字段、路由和测试清单](checks/inventory.json) 固定于 [0f2e678](https://github.com/Andrew05213/yanyuan-exam-platform/commit/0f2e678366b4658c7603ebb119cfb3849bc5ae0a)。

## 在仓库根目录复现

使用仓库锁定的 pnpm 和 CI 所用的 Node.js 22.18.0。首次使用先运行 `pnpm install --frozen-lockfile`。

```sh
node --experimental-strip-types candidate-v4/checks/baseline.mjs
node --experimental-strip-types candidate-v4/checks/ci.mjs
pnpm exec tsc --noEmit
```

第二条命令运行状态测试和离线打包检查。单独打包可用 `node candidate-v4/build.mjs`。浏览器打开生成的 `outputs/v4-preview/dist/index.html`，无需账户、模型或数据库。输出目录被 Git 忽略。打包复用锁文件中 Wrangler 依赖的 esbuild，升级 Wrangler 时需复核解析路径。

基线核对适用于原始快照。后续增补书目或题库时，用 `--print` 或 `--inventory` 输出当前统计，先审阅差异并标注来源，再决定是否更新参照。它独立于常规 CI，避免冻结后续内容编辑。常规 CI 始终检查候选版的状态机、示范题形状、四个页面标题和离线打包约束。

## 从首页试用

| 入口 | 试用步骤 | 观察结果 |
| --- | --- | --- |
| 今日学习 `#study` | 选一篇材料，或先写口试提纲 | 跳到对应题组，进度只来自本标签页的作答 |
| 笔试工作台 `#paper` | 第 1 题选 C，标记，刷新，交卷，再另开一次 | 刷新后仍见选择和标记。只答对这一题得 4/40。交卷后显示解析并锁定，重做保留原记录 |
| 文学研究 `#research` | 打开《故乡》的版本来源或返回有批注的句子 | 每个版本有独立出处，研究问题与原文分开呈现 |
| 版本对读 `#reader` | 在任一栏点闰土回应，收藏并批注，返回研究首页 | 三栏选择同步，批注、收藏随对应句子恢复。窄屏按版本纵排 |

原型只示范语文模拟卷 A 第 1–10 题和一组口试追问。选段、选项、分值、答案及解析来自 `public/bank.json`。离线包内有答案，适合自练。计时可暂停，刷新和离开工作台后停止计时。口试只记录提纲。

记录保存在当前标签页的 `sessionStorage`，受浏览器策略限制。若存储被禁用、旧数据损坏或空间不足，会提示导出。关闭前可下载 JSON，自行保管其中的答案和批注。这里没有账户同步、历史导入、正式评分、网络请求或遥测。只有主动打开文献与图片出处才会访问外站。

### 对读示例的材料边界

重逢时的两句对白节录自 [鲁迅《故乡》简体显示](https://zh.wikisource.org/zh-hans/故鄉)、[井上红梅译《故郷》](https://www.aozora.gr.jp/cards/001124/files/42939_15330.html) 和 [佐藤春夫译《故郷》](https://www.aozora.gr.jp/cards/001124/files/59433_73194.html)。省去两句间的叙述，对齐和提问用于演示。示例未写入星图、书目或用户笔记。封面沿用仓库内的葛饰北斋图像和站点标识，作品出处见原型说明。
