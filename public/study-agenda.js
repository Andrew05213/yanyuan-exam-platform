// Generated from lib/study-agenda.ts by scripts/prepare-study-agenda.mjs. Do not edit.
"use strict";
var StudyAgenda = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // lib/study-agenda.ts
  var study_agenda_exports = {};
  __export(study_agenda_exports, {
    daySummary: () => daySummary,
    preferred: () => preferred,
    summarizeLocal: () => summarizeLocal
  });
  function num(value, max = 1e6) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : 0;
  }
  var validId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(id);
  var record = (value) => !!value && typeof value === "object" && !Array.isArray(value);
  function summarizeLocal(id, data, latest, openId) {
    if (!validId(id) || !record(data) || !record(data.answers) || data.format !== void 0 && data.format !== 2)
      return null;
    if (data.cloudSaved !== true && id !== latest?.id && id !== openId) return null;
    const answered = Object.entries(data.answers).filter(
      ([id2, value]) => /^\d{1,6}$/.test(id2) && typeof value === "string" && value.trim()
    ).length;
    const flagged = Array.isArray(data.flags) ? new Set(data.flags.filter((q) => typeof q === "string" && /^\d{1,6}$/.test(q))).size : 0;
    const pending = record(data.pending);
    const selfReview = record(data.mark);
    const elapsedSeconds = typeof data.elapsedSeconds === "number" ? num(Math.floor(data.elapsedSeconds)) : 0;
    if (!answered && !flagged && !pending && !selfReview && !elapsedSeconds) return null;
    const position = num(Number(data.position), 999999) || null;
    const count = num(data.count, 1e3) || null;
    return {
      id,
      title: typeof data.title === "string" ? data.title.slice(0, 180) : latest?.id === id ? latest.title : void 0,
      answered,
      flagged,
      pending,
      selfReview,
      position,
      count,
      elapsedSeconds,
      updatedAt: num(data.updatedAt, Number.MAX_SAFE_INTEGER)
    };
  }
  function preferred(previous, next) {
    if (!previous) return next;
    if (previous.pending !== next.pending) return next.pending ? next : previous;
    return next.updatedAt > previous.updatedAt ? next : previous;
  }
  function path(href) {
    return typeof href === "string" && /^(?:#(?:essay|attempt|packet|mistake)\/[A-Za-z0-9_-]{1,100}|#task\/[A-Za-z0-9_-]{1,100}\/[A-Za-z0-9_-]{1,100}(?:\/[A-Za-z0-9_-]{1,100})?|#(?:studio|oral|writing|mistakes|admissions|saved|projects|schools|library|report)|\/reading-notes#note\/[A-Za-z0-9_-]{1,100})$/.test(
      href
    ) ? href : null;
  }
  function daySummary(date, tasks, candidates) {
    const list = Array.isArray(tasks) ? tasks.filter(record) : [];
    const open = list.filter((t) => t.status === "planned" || t.status === "partial");
    const done = list.filter((t) => t.status === "done").length;
    const skipped = list.filter((t) => t.status === "skipped").length;
    const minutes = list.reduce((sum, t) => sum + num(t.actualMinutes, 1440), 0);
    const planned = list.reduce((sum, t) => sum + num(t.minutes, 1440), 0);
    const reviews = (Array.isArray(candidates) ? candidates.filter(record) : []).filter(
      (t) => t.kind === "error-review" && typeof t.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.due) && t.due <= date && path(t.href) && !list.some((saved) => saved.id === t.id && (saved.status === "done" || saved.status === "skipped"))
    ).sort((a, b) => String(a.due).localeCompare(String(b.due)));
    return {
      done,
      skipped,
      total: list.length,
      open: open.length,
      minutes,
      planned,
      next: open.slice(0, 3).map((t) => ({
        title: typeof t.title === "string" ? t.title.slice(0, 200) : "学习任务",
        status: t.status === "partial" ? "继续" : "待完成",
        minutes: num(t.minutes, 1440),
        href: path(t.href)
      })),
      reviews: reviews.length,
      reviewPath: path(reviews[0]?.href)
    };
  }
  return __toCommonJS(study_agenda_exports);
})();
