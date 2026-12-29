// Generated from lib/study-scoring.ts by scripts/prepare-study-scoring.mjs. Do not edit.
"use strict";
var StudyScoring = (() => {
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

  // lib/study-scoring.ts
  var study_scoring_exports = {};
  __export(study_scoring_exports, {
    choiceSet: () => choiceSet,
    evaluateSubjective: () => evaluateSubjective,
    grade: () => grade,
    gradeFixed: () => gradeFixed,
    hasKey: () => hasKey,
    normalize: () => normalize,
    objective: () => objective,
    reviewScore: () => reviewScore,
    scoringVersion: () => scoringVersion,
    subjective: () => subjective
  });
  var scoringVersion = 1;
  var subjective = (q) => q.kind === "writing" || q.kind === "translation";
  function choiceSet(value) {
    return typeof value === "string" && /^[A-D]{1,4}$/.test(value) && new Set(value).size === value.length ? [...value].sort().join("") : null;
  }
  function normalize(value) {
    return String(value ?? "").trim().replace(/[‘’]/g, "'").replace(/\s+/g, " ").replace(/[.!?。！？，,;；]+$/g, "").toLowerCase();
  }
  function hasKey(q) {
    switch (q.kind || "mc") {
      case "mc":
        return typeof q.answer === "string" && /^[A-D]$/.test(q.answer);
      case "multiple":
      case "indefinite":
        return choiceSet(q.answer) !== null;
      case "fill":
      case "order":
        return Array.isArray(q.accepted) && q.accepted.length > 0 && q.accepted.every((x) => typeof x === "string" && !!x.trim());
      default:
        return false;
    }
  }
  function objective(q, response, subject) {
    if (!hasKey(q) || typeof response !== "string" || !response.trim()) return null;
    switch (q.kind || "mc") {
      case "mc":
        return /^[A-D]$/.test(response) ? q.answer === response : null;
      case "multiple":
      case "indefinite": {
        const actual = choiceSet(response);
        return actual === null ? null : actual === choiceSet(q.answer);
      }
      case "fill":
      case "order":
        return q.accepted.some(
          (a) => subject === "数学" ? a.trim() === response.trim() : normalize(a) === normalize(response)
        );
      default:
        return null;
    }
  }
  function evaluateSubjective(q, material, answer, manual, mark) {
    if (!Number.isFinite(q.points) || q.points <= 0) return { source: "invalid" };
    const rating = mark?.assessment?.score;
    if (mark && answer.trim() && mark.answer === answer && mark.questionIdentity === JSON.stringify({ question: q, material: material || "" }) && typeof rating === "number" && Number.isInteger(rating) && rating >= 0 && rating <= 100)
      return { source: "ai", score: Math.round(rating * q.points) / 100 };
    if (manual == null || manual === "") return { source: "pending" };
    if (typeof manual !== "number" && (typeof manual !== "string" || !manual.trim()))
      return { source: "invalid" };
    const score = Number(manual);
    return !Number.isFinite(score) || score < 0 || score > q.points ? { source: "invalid" } : { source: "manual", score };
  }
  function gradeFixed(questions, answers) {
    let correct = 0, score = 0, answered = 0;
    for (const q of questions) {
      const outcome = objective(q, answers[q.id]);
      if (outcome !== null) answered++;
      if (outcome) {
        correct++;
        score += q.points;
      }
    }
    return { score, correct, answered, total: questions.length };
  }
  function grade(packet, answers, manual = {}, ai = {}) {
    let objectiveScore = 0, objectiveMax = 0, subjectiveScore = 0, subjectiveMax = 0, pendingSubjective = 0, answered = 0, correct = 0;
    const details = [];
    for (const block of packet.blocks)
      for (const q of block.questions) {
        const answer = String(answers[q.id] ?? "");
        if (answer.trim()) answered++;
        if (subjective(q)) {
          subjectiveMax += q.points;
          const result = evaluateSubjective(q, block.text || "", answer, manual[q.id], ai[q.id]);
          if (result.source === "invalid") throw Error("主观题得分超出本题范围。");
          if (!("score" in result)) {
            pendingSubjective++;
            details.push({ id: q.id, status: "待批改" });
          } else {
            subjectiveScore += result.score;
            details.push({
              id: q.id,
              status: result.source === "ai" ? "AI 已批改" : "已人工评分",
              score: result.score
            });
          }
          continue;
        }
        if (!hasKey(q)) throw Error("客观题答案不完整，无法核分。");
        const good = objective(q, answer, packet.subject);
        objectiveMax += q.points;
        if (good) {
          objectiveScore += q.points;
          correct++;
        }
        details.push({
          id: q.id,
          status: good ? "正确" : answer.trim() ? "待订正" : "未答",
          score: good ? q.points : 0
        });
      }
    return {
      objectiveScore,
      objectiveMax,
      subjectiveScore,
      subjectiveMax,
      pendingSubjective,
      total: pendingSubjective ? null : objectiveScore + subjectiveScore,
      answered,
      correct,
      count: packet.count,
      details
    };
  }
  function reviewScore(entries, answers, subject) {
    if (!Array.isArray(entries) || !entries.length || entries.length > 200 || !answers || typeof answers !== "object" || Array.isArray(answers))
      throw Error("错题组或作答内容不完整。");
    const ids = /* @__PURE__ */ new Set();
    let correct = 0, answered = 0;
    const details = entries.map((entry) => {
      const id = String(entry?.qid), q = entry?.question;
      if (!/^[1-9][0-9]{0,5}$/.test(id) || ids.has(id) || !q || String(q.id) !== id || !hasKey(q))
        throw Error("原始题号或参考答案需要核对。");
      ids.add(id);
      if (!["fill", "order"].includes(q.kind || "mc") && entry.correct !== void 0 && objective(q, entry.correct, subject) !== true)
        throw Error("错题记录与原卷答案不一致。");
      const value = Object.hasOwn(answers, id) ? answers[id] : "";
      if (typeof value !== "string" || value.length > 4e4) throw Error("复习答案格式不正确。");
      const result = objective(q, value, subject);
      if (value.trim() && result === null) throw Error("请检查第 " + id + " 题的答案格式。");
      if (result !== null) answered++;
      if (result) correct++;
      return { id, result };
    });
    if (Object.keys(answers).some((k) => !ids.has(k))) throw Error("复习提交包含未报告题号。");
    return {
      correct,
      answered,
      total: entries.length,
      wrong: answered - correct,
      unanswered: entries.length - answered,
      details
    };
  }
  return __toCommonJS(study_scoring_exports);
})();
