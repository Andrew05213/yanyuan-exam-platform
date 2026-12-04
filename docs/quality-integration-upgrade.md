# Quality & Integration Upgrade

This patch strengthens existing workflows without changing the two product pillars or rebuilding the task center.

## 1. AI question quality

- Deterministic checks still reject duplicate/empty options, repeated questions, incomplete explanations and explicit answer/analysis conflicts.
- The independent reviewer now applies subject-specific checks: English reading evidence and distractors, cloze logic, seven-option passage cohesion and uniqueness, single-error correction, translation coverage, Chinese passage evidence, and mathematical conditions, domains, boundaries and answer uniqueness.
- The review result is persisted with the generation job and returned on idempotent recovery. In 审核模式 the user can inspect each question's independent-review reason.
- The result remains labelled 待审核. A successful model audit is not a guarantee of correctness and does not auto-approve or auto-save a question. Human review remains required.
- Older generation jobs stored as plain arrays remain readable; the new envelope is backward-compatible.

## 2. Return navigation

- Wrong-answer archives created from a saved written attempt retain sourceAttemptId.
- Each archived question now exposes a direct link to #attempt/<attempt-id>/q/<question-id>, so review can return to the exact original question.
- The link is omitted for manually entered error sets or invalid anchors. It does not guess an attempt from a packet title.

## 3. Oral transcription reliability

- Every new oral-audio result includes a transcriptReview state.
- Unassessable audio is labelled unavailable; low model confidence or a high estimated silence ratio requires manual review; all other transcripts remain provisional.
- The warning is displayed before the transcript can be copied into the oral answer. No audio result becomes an exam score.
- Silence is still only an energy-threshold estimate. Synthetic tests do not prove performance in a real classroom, on a train, or with interrupted mobile connectivity.

## 4. Production health and scheduled Worker

Migration 0034_worker_runtime_heartbeat.sql adds a single-row heartbeat. The Worker records each scheduled scan's start, completion, cron expression and generic failure code. The public GET /api/health endpoint returns only service checks and scheduler timestamps; it never returns user data, model keys or raw exceptions.

The local Worker cron remains */15 * * * *. The health endpoint considers a successful scan fresh for 45 minutes (three cron intervals). It reports a stale scheduler as unhealthy rather than treating a live HTTP page as proof that background jobs run.

After deployment:

1. Apply migrations in order, including 0034_worker_runtime_heartbeat.sql, using the existing managed D1 migration workflow. Do not recreate or reset the production database.
2. Confirm the production Worker has the DB binding and the */15 * * * * Cron trigger. A local Vite preview is not evidence of production Cron configuration.
3. Set WACHI_PRODUCTION_URL to the HTTPS production origin and run pnpm verify:production.
4. Require /api/health to report database, schema and scheduler as ok before treating the deployment as accepted.

## 5. Required live acceptance that CI cannot replace

The CI suites use isolated D1/R2, synthetic fixtures and mocked upstreams. They do not call production models or use personal recordings.

- AI questions: sample each English type (reading, cloze, seven-option, literature, writing, correction, Chinese-to-English, English-to-Chinese and vocabulary/grammar) and several math items. Check the actual generated passage, inference evidence, distractor rejection, correction uniqueness, translation alternatives, sufficient mathematical conditions and independently reproducible answers. Save only after human review.
- Writing and translation: check a real draft against the original. The grading contract requires sentence coverage to preserve the original text; manually verify that language and logic comments refer to the cited sentence and that scores follow the published rubric.
- Oral recordings: test a quiet recording, a noisy classroom/train recording, a short answer and a deliberately interrupted upload on the supported target devices. Compare the transcript with the audio. A low-confidence or silence-heavy result must remain a manual-review item.
- Admissions: the scheduled official-source workflow produces a review artifact; a changed page is not itself a new policy. Confirm the applicable admission year, notice date, deadline, eligible language, application entry and original official notice before marking a 2027 item verified. Never infer a deadline from a historical page.
- Literary relations and research reports: keep unverified relations labelled as such. For every sampled relationship, verify the cited source and the exact page/section. For each sampled report citation, confirm that the quote belongs to the cited source version and can be traced to its original passage.
- Desktop and mobile: check navigation overflow, selected states, browser back/forward, return position, text alignment and map/list cross-navigation after deployment.

## 6. Automated checks

The CI gate adds:

- verify_exam_quality.mjs: deterministic checks and structured independent-review evidence.
- verify_cross_module_links.mjs: exact wrong-question return link and invalid-anchor rejection.
- verify_oral_analysis.mjs: transcript reliability states for low confidence, silence-heavy and unassessable audio.
- verify_production_health.mjs: isolated D1 migration, Worker Cron heartbeat, stale/failure and minimal health response.

The opt-in production smoke command is intentionally not part of pull-request CI because it requires the deployed origin and a real scheduled Worker invocation.
