# 研究工作台的归档与来源索引

本次变更仅在隔离环境验证。没有部署正式站，没有连接或迁移生产数据库。提交代码、启动 Worker 和用户读取页面都不会自动执行数据库迁移或剩余批次的回填。只有明确执行 0037 后，数据库触发器才会随项目写入同步索引。

## 权威记录与读取边界

`research_projects.payload` 继续保存项目、假设、证据、引文和完整报告。迁移 0037 不改动已有项目内容、修订号、时间戳、账户或附件。新增表均可通过原件重建。数据库里的 `research_reports` 仍属社区举报，两类数据互不混用。

| 表 | 用途 |
| --- | --- |
| `research_index_state` | 按项目记录已投影的所有者和修订号，包括没有报告的项目 |
| `research_project_reports` | 报告编号、标题、归档时间、原始数组位置与来源数。无版本清单时来源数为 NULL |
| `research_project_dependencies` | 每份归档实际列出的来源及所固定的版本 |
| `research_project_sources` | 直接关联、综述和文学实体的来源指针 |
| `research_project_evidence` | 假设、证据用途、原文版本、段号、UTF-16 起止位置与对读记录指针 |

索引不存引文正文、上下文、研究结论、完整原文或成员列表。位置键允许历史数据中多次引用同一来源。报告和来源检索均以项目表的所有者为准，限定有效或已归档的项目。成员可见范围维持原有项目规则，工作台和报告仅本人可见。使用原文、下载或跨模块训练时仍从原件读取并运行相应的来源检查。缺少版本清单的旧档案保留历史提示，索引不会补造证据。

`research_project_catalog` 对已回填的项目使用归档表，只对尚未回填或版本不匹配的项目解析原件。报告读取按目录位置取回原件并再次核对报告编号。项目反查支持笔记、书目、实体和指定版本原文，只从当前用户可访问的目标开始。工作台、资料库、研究与学习联动、私人知识图谱共用目录。新 Worker 在尚无迁移 0037 的数据库上沿用旧 JSON 查询，其他数据库错误照常上报。

## 增量升级

沿用现有迁移执行器与 `drizzle/meta/_journal.json` 顺序。每个 `--> statement-breakpoint` 之间包含一条完整语句，触发器内的分号属于触发器。D1 启用外键约束，隔离 SQLite 测试也必须启用外键。为避免大量项目同时重建，迁移只对首批最多 10 个项目建立投影。旧项目下次更新时会自动建立索引。

在已获准的目标库中，按以下步骤检查和完成剩余回填。

1. 应用 0037 前后对比项目数量、原始 payload、revision 与 updated_at。事先备份项目原件和附件引用，记录可恢复时间点与上一版 Worker 标识，在隔离副本验证能恢复并抽查所选原件。备份按原权限保管，不提交到仓库。
2. 独立执行 `scripts/backfill-research-index.sql`，每次最多处理 10 个尚无索引的项目。检查下一段查询中的 pending，按数据库负载分批重复到 0。中断后可直接重试。不要依赖包含触发器写入的总变更行数估算项目数量。
3. 确认没有外键异常。若发现历史 JSON 损坏或版本不匹配，保留原件并单独核实。正常回填不会覆盖存在的状态行，也不会修复损坏的原件。

```sql
SELECT count(*) AS pending
FROM research_projects p
WHERE p.status IN ('active','archived') AND json_valid(p.payload)
  AND NOT EXISTS (SELECT 1 FROM research_index_state i WHERE i.project_id=p.id);

SELECT count(*) AS invalid_originals FROM research_projects WHERE NOT json_valid(payload);

SELECT count(*) AS mismatched
FROM research_index_state i JOIN research_projects p ON p.id=i.project_id
WHERE p.owner_id<>i.owner_id OR p.revision<>i.revision OR p.status NOT IN ('active','archived');

PRAGMA foreign_key_check;
```

新旧 Worker 都只写原有项目表，原有修订冲突检查和幂等回执继续生效。触发器在同一条写入语句内更新投影，子表写入失败会使原件写入一起回滚。更改成员、草稿、项目元数据或归档状态时，只要索引字段未变就仅同步修订号。来源、假设、证据或报告改变时，重建该项目的投影。删除项目时通过外键级联清理，标记删除也会移除索引。项目数上限和原有容量限制不变。

## 回退与验证

回退应用时可保留新增表、视图和触发器，旧 Worker 能继续直接读写 JSON。出现数据库写入异常时先停止相关写入并检查触发器和外键。应用回退不会绕过数据库层错误。无需删除项目、改写源档或逆向执行迁移。

- `node --experimental-strip-types scripts/verify_research_index.mjs` 使用临时内存 SQLite，覆盖真实 SQL、升级中断、混合新旧读取、回填重试、权限、写入失败回滚、轻量更新、删除和查询计划。
- `node scripts/verify_study_upgrade.mjs` 核对空库、旧库和完整迁移账本。
- 完成 Worker 构建后执行 `scripts/verify_research_projects_api.mjs`、`scripts/verify_cross_track_integration.mjs` 和 `scripts/verify_worker_rollback.mjs`。使用 Node 的 `--experimental-strip-types` 选项。回退脚本可传入旧版已构建的服务目录，以两个版本演练。未传目录时只核对当前代码与旧版数据库的兼容性。
