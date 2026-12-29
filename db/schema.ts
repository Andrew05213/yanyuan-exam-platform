import { foreignKey, index, integer, primaryKey, sqliteTable, sqliteView, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import {sql} from 'drizzle-orm';

export const admissionsPlans = sqliteTable('admissions_plans', {
  userId: text('user_id').primaryKey().notNull(),
  payload: text('payload').notNull(),
  version: text('version').notNull(),
  updatedAt: text('updated_at').notNull(),
});
export const researchProjects = sqliteTable('research_projects', {
  id:text('id').primaryKey().notNull(),
  ownerId:text('owner_id').notNull(),
  payload:text('payload').notNull(),
  status:text('status').notNull(),
  revision:integer('revision').notNull(),
  updatedAt:text('updated_at').notNull(),
}, t => [
  index('research_projects_owner_idx').on(t.ownerId, t.updatedAt),
  index('research_projects_shared').on(t.id).where(
    sql`${t.status}='active' AND CASE WHEN json_valid(${t.payload}) THEN json_array_length(${t.payload},'$.members')>0 ELSE 0 END`,
  ),
])

export const researchProjectDirectory = sqliteTable('research_project_directory', {
  projectId: text('project_id').primaryKey().notNull().references(() => researchProjects.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull(),
  revision: integer('revision').notNull(),
  title: text('title'),
  question: text('question'),
})

// Rebuildable projections. The payload above is the sole project and report original.
export const researchIndexState = sqliteTable('research_index_state', {
  projectId: text('project_id').primaryKey().notNull().references(() => researchProjects.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull(),
  revision: integer('revision').notNull(),
})

const indexedProject = () => ({
  projectId: text('project_id').notNull().references(() => researchIndexState.projectId, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull(),
  ordinal: integer('ordinal').notNull(),
})
const indexedSource = () => ({
  kind: text('kind').notNull(),
  sourceId: text('source_id').notNull(),
  revision: integer('revision'),
  passage: text('passage'),
  version: text('version'),
})

export const researchProjectReports = sqliteTable('research_project_reports', {
  ...indexedProject(),
  reportId: text('report_id').notNull(),
  savedAt: text('saved_at').notNull(),
  title: text('title').notNull(),
  sourceCount: integer('source_count'),
}, t => [
  primaryKey({ columns: [t.projectId, t.ordinal] }),
  index('research_project_reports_lookup').on(t.ownerId, t.reportId),
  index('research_project_reports_recent').on(t.ownerId, sql`${t.savedAt} DESC`, t.reportId),
])

export const researchProjectDependencies = sqliteTable('research_project_dependencies', {
  projectId: text('project_id').notNull(),
  ownerId: text('owner_id').notNull(),
  reportOrdinal: integer('report_ordinal').notNull(),
  ordinal: integer('ordinal').notNull(),
  ...indexedSource(),
}, t => [
  primaryKey({ columns: [t.projectId, t.reportOrdinal, t.ordinal] }),
  foreignKey({
    columns: [t.projectId, t.reportOrdinal],
    foreignColumns: [researchProjectReports.projectId, researchProjectReports.ordinal],
  }).onDelete('cascade'),
  index('research_project_dependencies_lookup').on(t.ownerId, t.kind, t.sourceId),
])

export const researchProjectSources = sqliteTable('research_project_sources', {
  ...indexedProject(),
  usage: text('usage').notNull(),
  ...indexedSource(),
}, t => [
  primaryKey({ columns: [t.projectId, t.usage, t.ordinal] }),
  index('research_project_sources_lookup').on(t.ownerId, t.kind, t.sourceId),
])

export const researchProjectEvidence = sqliteTable('research_project_evidence', {
  ...indexedProject(),
  hypothesisOrdinal: integer('hypothesis_ordinal').notNull(),
  hypothesisId: text('hypothesis_id'),
  confirmed: integer('confirmed', { mode: 'boolean' }).notNull(),
  evidenceId: text('evidence_id'),
  side: text('side'),
  ...indexedSource(),
  spanStart: integer('span_start'),
  spanEnd: integer('span_end'),
  readingId: text('reading_id'),
  readingVersion: text('reading_version'),
  readingOrdinal: integer('reading_ordinal'),
}, t => [
  primaryKey({ columns: [t.projectId, t.hypothesisOrdinal, t.ordinal] }),
  index('research_project_evidence_lookup').on(t.ownerId, t.kind, t.sourceId),
  index('research_project_evidence_reading').on(t.ownerId, t.readingId).where(sql`${t.readingId} IS NOT NULL`),
])

export const researchProjectCatalog = sqliteView('research_project_catalog', {
  projectId: text('project_id').notNull(),
  ownerId: text('owner_id').notNull(),
  ordinal: integer('ordinal').notNull(),
  reportId: text('report_id').notNull(),
  savedAt: text('saved_at').notNull(),
  title: text('title').notNull(),
}).existing()

// Owner-scoped records. NULL is reserved for pre-publication legacy records.
export const archiveRecords = sqliteTable("archive_records", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id"),
  kind: text("kind").notNull(),
  schoolId: text("school_id").notNull(),
  title: text("title").notNull(),
  payload: text("payload").notNull(),
  revision: integer("revision").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [index("archive_records_updated_idx").on(table.updatedAt)]);

export const attachments = sqliteTable("attachments", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id"),
  objectKey: text("object_key").notNull(),
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  createdAt: text("created_at").notNull(),
});

export const communityMaterials = sqliteTable("community_materials", {
  id:text("id").primaryKey(),ownerId:text("owner_id").notNull(),title:text("title").notNull(),subject:text("subject").notNull(),section:text("section").notNull(),tier:text("tier").notNull(),payload:text("payload").notNull(),authorAlias:text("author_alias").notNull(),active:integer("active").notNull().default(1),revision:integer("revision").notNull().default(1),createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("community_materials_owner_idx").on(t.ownerId),index("community_materials_active_idx").on(t.active,t.updatedAt)]);
export const materialFiles=sqliteTable("material_files",{
 id:text("id").primaryKey(),ownerId:text("owner_id").notNull(),materialId:text("material_id"),objectKey:text("object_key").notNull(),filename:text("filename").notNull(),mime:text("mime").notNull(),size:integer("size").notNull(),createdAt:text("created_at").notNull(),
});

export const siteUsers=sqliteTable('site_users',{
 id:text('id').primaryKey(),email:text('email'),displayName:text('display_name'),lastSeenAt:text('last_seen_at').notNull(),
});

export const aiProviders=sqliteTable('ai_providers',{
 id:text('id').primaryKey(),name:text('name').notNull(),protocol:text('protocol').notNull(),baseUrl:text('base_url').notNull(),model:text('model').notNull(),currency:text('currency').notNull(),
 enabled:integer('enabled').notNull().default(1),isDefault:integer('is_default').notNull().default(0),revision:integer('revision').notNull().default(1),
 encryptedKey:text('encrypted_key'),keyUpdatedAt:text('key_updated_at'),inputPriceMicros:integer('input_price_micros'),cachedInputPriceMicros:integer('cached_input_price_micros'),outputPriceMicros:integer('output_price_micros'),
 createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[uniqueIndex('ai_providers_one_default_idx').on(t.isDefault).where(sql`${t.isDefault}=1`)]);

export const aiTaskSettings=sqliteTable('ai_task_settings',{
 task:text('task').primaryKey(),providerId:text('provider_id'),model:text('model'),revision:integer('revision').notNull().default(1),updatedAt:text('updated_at').notNull(),updatedBy:text('updated_by').notNull(),
});

export const aiUsageEvents=sqliteTable('ai_usage_events',{
 id:text('id').primaryKey(),requestId:text('request_id').notNull(),userId:text('user_id').notNull(),providerId:text('provider_id').notNull(),providerName:text('provider_name').notNull(),model:text('model').notNull(),task:text('task').notNull(),status:text('status').notNull(),currency:text('currency').notNull(),
 inputTokens:integer('input_tokens'),cachedInputTokens:integer('cached_input_tokens'),outputTokens:integer('output_tokens'),estimatedCostMicros:text('estimated_cost_micros'),pricingSnapshot:text('pricing_snapshot').notNull(),elapsedMs:integer('elapsed_ms'),createdAt:text('created_at').notNull(),executionTrace:text('execution_trace'),
},t=>[uniqueIndex('ai_usage_request_idx').on(t.providerId,t.requestId),index('ai_usage_user_date_idx').on(t.userId,t.createdAt),index('ai_usage_provider_date_idx').on(t.providerId,t.createdAt),index('ai_usage_date_idx').on(t.createdAt)]);

export const aiPrivateResults=sqliteTable('ai_private_results',{
 usageId:text('usage_id').notNull().primaryKey().references(()=>aiUsageEvents.id,{onDelete:'cascade'}),
 ownerId:text('owner_id').notNull(),result:text('result').notNull(),createdAt:text('created_at').notNull(),
},t=>[index('ai_private_results_owner_date_idx').on(t.ownerId,t.createdAt)]);

export const adminAuditEvents=sqliteTable('admin_audit_events',{
 id:text('id').primaryKey(),actorId:text('actor_id').notNull(),action:text('action').notNull(),providerId:text('provider_id').notNull(),createdAt:text('created_at').notNull(),
},t=>[index('admin_audit_date_idx').on(t.createdAt)]);

export const adminAccessLog=sqliteTable('admin_access_log',{
 id:text('id').primaryKey(),actorId:text('actor_id').notNull(),action:text('action').notNull(),targetId:text('target_id'),createdAt:text('created_at').notNull(),
},t=>[index('admin_access_log_created_idx').on(t.createdAt)]);

export const oralAudio=sqliteTable('oral_audio',{
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),objectKey:text('object_key').notNull(),mime:text('mime').notNull(),size:integer('size').notNull(),createdAt:text('created_at').notNull(),
},t=>[index('oral_audio_owner_created_idx').on(t.ownerId,t.createdAt)]);

export const qualityFeedback=sqliteTable('quality_feedback',{
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),targetKey:text('target_key').notNull(),kind:text('kind').notNull(),title:text('title').notNull(),payload:text('payload').notNull(),status:text('status').notNull().default('open'),adminNote:text('admin_note').notNull().default(''),handledBy:text('handled_by'),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[index('quality_feedback_owner_idx').on(t.ownerId,t.updatedAt),index('quality_feedback_status_idx').on(t.status,t.updatedAt)]);

export const aiGradingJobs=sqliteTable('ai_grading_jobs',{
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),recordId:text('record_id').notNull(),questionId:text('question_id').notNull().default(''),sourceHash:text('source_hash').notNull(),kind:text('kind').notNull(),status:text('status').notNull(),providerId:text('provider_id').notNull(),model:text('model').notNull(),result:text('result'),error:text('error'),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[index('ai_grading_owner_date_idx').on(t.ownerId,t.createdAt),uniqueIndex('ai_grading_one_pending_idx').on(t.ownerId).where(sql`${t.status}='pending'`)]);
// Owner-scoped personal question bank. AI-generated items are stored only
// after the user confirms them, with an explicit review state. Payload holds
// one catalog-compatible unit (subject/section/tier/questions[]); the columns
// duplicate the fields needed for listing and filtering without parsing JSON.
export const questionBank = sqliteTable("question_bank", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  subject: text("subject").notNull(),
  section: text("section").notNull(),
  difficulty: text("difficulty").notNull().default("进阶"),
  source: text("source").notNull().default("ai"),
  reviewStatus: text("review_status").notNull().default("pending"),
  payload: text("payload").notNull(),
  revision: integer("revision").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, t => [
  index("question_bank_owner_updated_idx").on(t.ownerId, t.updatedAt),
  index("question_bank_owner_subject_idx").on(t.ownerId, t.subject),
]);

// One row per AI topic-generation attempt. Used for per-account rate limits,
// idempotent replays and failure records. Results never contain the API key.
export const aiQuestionJobs = sqliteTable("ai_question_jobs", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  requestHash: text("request_hash").notNull(),
  status: text("status").notNull(),
  model: text("model"),
  elapsedMs: integer("elapsed_ms"),
  result: text("result"),
  error: text("error"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, t => [
  index("ai_question_jobs_request_idx").on(t.ownerId, t.requestHash),
  index("ai_question_jobs_owner_date_idx").on(t.ownerId, t.createdAt),
]);

export * from "./literature-schema";

export const studyDayPlans=sqliteTable("study_day_plans",{
 userId:text("user_id").notNull(),day:text("day").notNull(),version:text("version").notNull(),payload:text("payload").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[primaryKey({columns:[t.userId,t.day]})]);

export const studyPlanPreferences=sqliteTable("study_plan_preferences",{
 userId:text("user_id").primaryKey().notNull(),version:text("version").notNull(),payload:text("payload").notNull(),updatedAt:text("updated_at").notNull(),
});
export const studyReviewEvents=sqliteTable("study_review_events",{
 userId:text("user_id").notNull(),day:text("day").notNull(),taskId:text("task_id").notNull(),kind:text("kind").notNull(),sourceId:text("source_id").notNull(),outcome:text("outcome").notNull(),level:integer("level").notNull(),due:text("due").notNull(),occurredAt:text("occurred_at").notNull(),
},t=>[primaryKey({columns:[t.userId,t.day,t.taskId]}),index("study_review_events_latest_idx").on(t.userId,t.taskId,t.day)]);

export const studyReviewReschedules=sqliteTable("study_review_reschedules",{
 userId:text("user_id").notNull(),taskId:text("task_id").notNull(),day:text("day").notNull(),due:text("due").notNull(),version:text("version").notNull(),updatedAt:text("updated_at").notNull(),
 sourceId:text("source_id"),
},t=>[primaryKey({columns:[t.userId,t.taskId]}),index("study_review_reschedules_source_idx").on(t.userId,t.sourceId)]);

export const privateKnowledgeGraphs=sqliteTable("private_knowledge_graphs",{
 userId:text("user_id").primaryKey().notNull(),version:text("version").notNull(),payload:text("payload").notNull(),updatedAt:text("updated_at").notNull(),
});

export const privateReferenceLibraries=sqliteTable("private_reference_libraries",{
 userId:text("user_id").primaryKey().notNull(),version:text("version").notNull(),payload:text("payload").notNull(),updatedAt:text("updated_at").notNull(),
});

export const privateResearchRuns=sqliteTable("private_research_runs",{
 userId:text("user_id").notNull(),id:text("id").notNull(),version:text("version").notNull(),payload:text("payload").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[primaryKey({columns:[t.userId,t.id]})]);

export const privateExamImports=sqliteTable("private_exam_imports",{
 id:text("id").primaryKey(),ownerId:text("owner_id").notNull(),sha256:text("sha256").notNull(),filename:text("filename").notNull(),mime:text("mime").notNull(),size:integer("size").notNull(),objectKey:text("object_key").notNull(),source:text("source").notNull(),sourceUrl:text("source_url").notNull(),rights:text("rights").notNull(),payload:text("payload").notNull(),revision:integer("revision").notNull().default(1),createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[uniqueIndex("private_exam_imports_owner_hash").on(t.ownerId,t.sha256)]);

export const examDrafts = sqliteTable("exam_drafts", {
  userId: text("user_id").notNull(),
  packetId: text("packet_id").notNull(),
  revision: integer("revision").notNull(),
  payload: text("payload").notNull(),
}, table => [primaryKey({columns: [table.userId, table.packetId]})]);

export const workspaceTasks=sqliteTable('workspace_tasks',{
  ownerId:text('owner_id').notNull(),
  kind:text('kind').notNull(),
  enabled:integer('enabled').notNull().default(1),
  intervalHours:integer('interval_hours').notNull(),
  target:text('target').notNull().default(''),
  revision:integer('revision').notNull().default(1),
  nextAt:text('next_at').notNull(),
},t=>[primaryKey({columns:[t.ownerId,t.kind]}),index('workspace_tasks_due').on(t.enabled,t.nextAt)]);

export const workspaceTaskRuns=sqliteTable('workspace_task_runs',{
  ownerId:text('owner_id').notNull(),
  kind:text('kind').notNull(),
  slot:text('slot').notNull(),
  id:text('id').notNull(),
  status:text('status').notNull(),
  startedAt:text('started_at').notNull(),
  endedAt:text('ended_at'),
  result:text('result'),
},t=>[
  primaryKey({columns:[t.ownerId,t.kind,t.slot]}),
  foreignKey({columns:[t.ownerId,t.kind],foreignColumns:[workspaceTasks.ownerId,workspaceTasks.kind]}).onDelete('cascade'),
]);

export const studyChiefSettings=sqliteTable("study_chief_settings",{
 userId:text("user_id").primaryKey().notNull(),revision:integer("revision").notNull(),payload:text("payload").notNull(),updatedAt:text("updated_at").notNull(),
});
export const studyChiefEvents=sqliteTable("study_chief_events",{
 userId:text("user_id").notNull(),source:text("source").notNull(),sourceId:text("source_id").notNull(),
 change:text("change").notNull(),happenedAt:text("happened_at").notNull(),version:text("version").notNull(),
},t=>[primaryKey({columns:[t.userId,t.source,t.sourceId]}),index("study_chief_events_recent").on(t.userId,sql`${t.happenedAt} DESC`,t.source,t.sourceId)]);
export const studyChiefModelReservations=sqliteTable("study_chief_model_reservations",{
 userId:text("user_id").notNull(),day:text("day").notNull(),reservationId:text("reservation_id").notNull(),
 currency:text("currency").notNull(),maxMicros:integer("max_micros").notNull(),settledMicros:integer("settled_micros"),
},t=>[primaryKey({columns:[t.userId,t.day,t.reservationId]})]);
