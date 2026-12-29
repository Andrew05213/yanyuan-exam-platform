// Generated from lib/school-directory.ts by scripts/prepare-school-directory.mjs. Do not edit.
"use strict";
var SchoolDirectory = (() => {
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

  // lib/school-directory.ts
  var school_directory_exports = {};
  __export(school_directory_exports, {
    languageChoices: () => languageChoices,
    matches: () => matches,
    oralSummary: () => oralSummary,
    requestedLanguage: () => requestedLanguage,
    standard: () => standard
  });
  var normalize = (query) => query.normalize("NFKC").toLowerCase().replace(/\s+/gu, "");
  function languageChoices(data) {
    const totals = /* @__PURE__ */ new Map();
    for (const school of data.schools)
      for (const key of new Set(school.languageIds)) totals.set(key, (totals.get(key) || 0) + 1);
    return Array.from(totals, ([id, count]) => ({ id, count, label: data.languages[id].label })).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label, "zh-CN")
    );
  }
  function requestedLanguage(data, filters) {
    if (filters.language) return filters.language;
    const query = normalize(filters.query || "");
    return query ? Object.keys(data.languages).find((key) => normalize(data.languages[key].label) === query) : void 0;
  }
  function matches(data, filters) {
    const query = normalize(filters.query || "");
    return data.schools.filter((school) => {
      if (filters.subject && !school.subjects.includes(filters.subject)) return false;
      if (filters.language && !school.languageIds.includes(filters.language)) return false;
      if (!query) return true;
      const names = [
        school.name,
        school.short,
        school.id,
        ...(filters.language ? [filters.language] : school.languageIds).map((k) => data.languages[k].label)
      ];
      return names.some((value) => normalize(value).includes(query));
    });
  }
  function standard(school, known) {
    if (Object.hasOwn(known, school.id))
      return {
        code: "reported",
        label: "用户提供 · 待样卷校准",
        description: "已录入部分考试结构。通用组卷仅供专项练习，题量和限时仍需对照样卷。"
      };
    if (school.examStandardStatus === "pending")
      return {
        code: "pending",
        label: "考试标准待补充",
        description: "本站开放通用练习。正式题型、题量和时长请以当年校方通知为准。"
      };
    return {
      code: "general",
      label: "通用训练",
      description: "本站按训练需要组织题型、题量和限时。尚未录入该校的逐项考试标准。"
    };
  }
  function oralSummary(pool, recipe) {
    const counts = /* @__PURE__ */ new Map();
    const country = [];
    for (const item of pool) {
      counts.set(item.type, 1 + (counts.get(item.type) || 0));
      if (item.countryLanguageId) country.push(item);
    }
    const steps = recipe.map((type) => ({ type, count: counts.get(type) || 0 }));
    return {
      steps,
      country,
      common: pool.length - country.length,
      total: pool.length,
      available: steps.length > 0 && steps.every((item) => item.count > 0)
    };
  }
  return __toCommonJS(school_directory_exports);
})();
