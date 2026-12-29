# 研究项目目录、归档与增量写入

本次变更仅在隔离环境验证。没有部署正式站，没有连接或迁移生产数据库。提交代码、启动 Worker 和用户读取页面都不会自动执行数据库迁移或剩余批次的回填。明确执行 0037 后，触发器开始维护来源和报告索引。0038 增加项目目录，并按变化范围分别同步索引。

## 权威记录与读取边界

`research_projects.payload` 继续保存项目、假设、证据、引文和完整报告。迁移 0037 和 0038 不改动已有项目内容、修订号、时间戳、账户或附件。新增表均可通过原件重建。数据库里的 `research_reports` 仍属社区举报，两类数据互不混用。

| 表 | 用途 |
| --- | --- |
| `research_project_directory` | 轻量列表缓存，按项目记录所有者、修订号、标题和研究问题。列表中仅向所有者返回问题 |
| `research_index_state` | 按项目记录已投影的所有者和修订号，包括没有报告的项目 |
| `research_project_reports` | 报告编号、标题、归档时间、原始数组位置与来源数。无版本清单时来源数为 NULL |
| `research_project_dependencies` | 每份归档实际列出的来源及所固定的版本 |
| `research_project_sources` | 直接关联、综述和文学实体的来源指针 |
| `research_project_evidence` | 假设、证据用途、原文版本、段号、UTF-16 起止位置与对读记录指针 |

索引不存引文正文、上下文、研究结论、完整原文或成员列表。位置键允许历史数据中多次引用同一来源。报告和来源检索均以项目表的所有者为准，限定有效或已归档的项目。成员可见范围维持原有项目规则，工作台和报告仅本人可见。使用原文、下载或跨模块训练时仍从原件读取并运行相应的来源检查。缺少版本清单的旧档案保留历史提示，索引不会补造证据。

`research_project_catalog` 对已回填的项目使用归档表，只对尚未回填或版本不匹配的项目解析原件。报告读取按目录位置取回原件并再次核对报告编号。项目反查支持笔记、书目、实体和指定版本原文，只从当前用户可访问的目标开始。工作台、资料库、研究与学习联动、私人知识图谱共用目录。新 Worker 在尚无迁移 0037 的数据库上沿用旧 JSON 查询，其他数据库错误照常上报。

## 0038 的读写路径

列表分开查询本人项目和可能共享的项目。前者使用原所有者索引，后者使用原表部分索引 `research_projects_shared`，索引中只保留成员数组非空的活跃项目编号。筛选后仍查原件中的邀请或协作状态、双方社区资格和双向屏蔽。目录不提供授权。目录未回填或所有者、修订号不匹配时，同一查询从原件取字段。缺少目录表的旧库沿用 JSON 查询，其他错误向上返回。

所有者查看详情时，数据库只返回可编辑内容和报告摘要。摘要按原数组位置排序，在同一快照内核对索引所属项目、所有者、修订号及报告数量，必要时用原数组生成。协作者不接收工作台。项目元数据、里程碑、邀请和笔记读写均不需要旧工作台。工作台编辑只读取当前内容和归档数量。归档操作提交一份新报告，由数据库置于原数组开头，旧报告与未知字段留在原件中。

编辑通过服务端限定的 JSON 路径绑定变化值。单项追加和单项替换可以只传该项，批量删除等操作按字段提交。更新在同一 SQL 语句内核对所有者、状态、修订号与当前权限，同时维护回执。关联笔记时再次确认笔记仍归本人且可用。工作台写入对包含历史报告与本次回执的完整候选记录执行 850000 字节上限检查。每个项目仍最多保留 10 份报告。新 Worker 可在旧数据库上使用相同写法。

0037 已能跳过仅修改成员、草稿或元数据时的来源重建。0038 保留插入与回填的完整投影，将更新拆成来源组、证据组、报告与依赖组三部分。修改证据不会重写其他两组。报告前插会改变旧档案的位置键，故仍刷新报告与依赖组。所有者改变、索引修订不一致、首次填充时需要完整投影。无效或已删除记录移除投影。触发器在原写入事务内执行，子表写入失败会回滚原件。旧 Worker 仍可整份写入。

这种做法减少了数据库与 Worker 间传输的内容及无关子表的写入。SQLite 仍要解析和保存单个项目 JSON，物理写入量与项目大小有关。未将报告正文拆至另一份存储，因而旧版 Worker、原接口和备份可继续使用同一份原件。

## 增量升级

沿用现有迁移执行器与 `drizzle/meta/_journal.json` 顺序。每个 `--> statement-breakpoint` 之间包含一条完整语句，触发器内的分号属于触发器。D1 启用外键约束，隔离 SQLite 测试也必须启用外键。0037 和 0038 首批分别最多建立 10 个项目的投影和目录，旧项目下次更新也会自动补齐。0038 创建原表部分索引需要一次扫描，与分批回填分开评估耗时。先在隔离副本验证迁移时间及可用空间，正式库执行仍需单独批准。

在已获准的目标库中，按以下步骤检查和完成剩余回填。

1. 应用 0037、0038 前后对比项目数量、原始 payload、revision 与 updated_at。事先备份项目原件和附件引用，记录可恢复时间点与上一版 Worker 标识，在隔离副本验证能恢复并抽查所选原件。备份按原权限保管，不提交到仓库。
2. 0037 使用 `scripts/backfill-research-index.sql`，0038 另用 `scripts/backfill-research-directory.sql`。按各自的待填数量独立执行，每次最多处理 10 个项目。检查下一段查询中的 pending 和 directory_pending，按数据库负载分批重复到 0。中断后可直接重试。不要依赖包含触发器写入的总变更行数估算项目数量。
3. 确认没有外键异常。若发现历史 JSON 损坏或版本不匹配，保留原件并单独核实。正常回填不会覆盖存在的状态行，也不会修复损坏的原件。

```sql
SELECT count(*) AS pending
FROM research_projects p
WHERE p.status IN ('active','archived') AND json_valid(p.payload)
  AND NOT EXISTS (SELECT 1 FROM research_index_state i WHERE i.project_id=p.id);

-- 以下两条目录检查仅适用于已执行 0038 的数据库。
SELECT count(*) AS directory_pending
FROM research_projects p
WHERE p.status IN ('active','archived') AND json_valid(p.payload)
  AND NOT EXISTS (SELECT 1 FROM research_project_directory d WHERE d.project_id=p.id);

SELECT count(*) AS directory_mismatched
FROM research_project_directory d JOIN research_projects p ON p.id=d.project_id
WHERE p.owner_id<>d.owner_id OR p.revision<>d.revision OR p.status NOT IN ('active','archived')
   OR CASE WHEN json_valid(p.payload) THEN
        d.title IS NOT json_extract(p.payload,'$.title') OR d.question IS NOT json_extract(p.payload,'$.question')
      ELSE 1 END;

SELECT count(*) AS invalid_originals FROM research_projects WHERE NOT json_valid(payload);

SELECT count(*) AS mismatched
FROM research_index_state i JOIN research_projects p ON p.id=i.project_id
WHERE p.owner_id<>i.owner_id OR p.revision<>i.revision OR p.status NOT IN ('active','archived');

PRAGMA foreign_key_check;
```

## 回退与验证

回退应用时可保留新增表、视图和触发器，旧 Worker 能继续直接读写 JSON。出现数据库写入异常时先停止相关写入并检查触发器和外键。应用回退不会绕过数据库层错误。无需删除项目、改写源档或逆向执行迁移。

- `node --experimental-strip-types scripts/verify_research_index.mjs` 使用临时内存 SQLite，覆盖真实 SQL、升级中断、混合新旧读取、回填重试、权限、写入失败回滚、轻量更新、删除和查询计划。
- `node --experimental-strip-types scripts/verify_research_incremental.mjs` 在 0036、0037、0038 三种库状态下运行实际目录、详情和更新 SQL，检查权限撤回、传输内容、触发器实际触及的行、容量上限及回滚。
- `node scripts/verify_study_upgrade.mjs` 核对空库、旧库和完整迁移账本。
- 完成 Worker 构建后执行 `scripts/verify_research_projects_api.mjs`、`scripts/verify_cross_track_integration.mjs` 和 `scripts/verify_worker_rollback.mjs`。使用 Node 的 `--experimental-strip-types` 选项。回退脚本可传入旧版已构建的服务目录，以两个版本演练。未传目录时只核对当前代码与旧版数据库的兼容性。
