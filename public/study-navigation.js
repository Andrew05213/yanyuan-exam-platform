// Generated from lib/study-navigation.ts by scripts/prepare-study-navigation.mjs. Do not edit.
"use strict";
var StudyRoutes = (() => {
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

  // lib/study-navigation.ts
  var study_navigation_exports = {};
  __export(study_navigation_exports, {
    activeModule: () => activeModule,
    pages: () => pages,
    resolve: () => resolve,
    sectionFor: () => sectionFor,
    studyLabels: () => studyLabels,
    workspaceHref: () => workspaceHref
  });

  // lib/workspace-navigation.ts
  var studyLabels = {
    today: "今日学习",
    admissions: "保送择校",
    schools: "学校中心",
    studio: "组卷工作台",
    "exam-imports": "试卷导入",
    community: "共享题库",
    library: "三科模拟卷",
    standards: "考试标准",
    sources: "原始样卷",
    blueprint: "题型蓝图",
    oral: "口试训练",
    writing: "作文与翻译",
    mistakes: "错题库",
    reviews: "复习队列",
    projects: "研究项目",
    references: "学术文献",
    "deep-research": "AI 深度研究",
    "research-results": "研究成果",
    "library-center": "统一资料库",
    saved: "学习档案",
    "knowledge-graph": "知识图谱",
    "task-center": "任务中心",
    report: "学习报告",
    feedback: "我的反馈",
    records: "旧版本机记录"
  };
  var researchPaths = {
    literature: "/literature",
    humanities: "/humanities",
    notes: "/reading-notes",
    japanese: "/literature?language=ja#library",
    review: "/literature#review"
  };
  function workspaceHref(id, from = "research") {
    if (Object.hasOwn(researchPaths, id)) return researchPaths[id];
    if (!Object.hasOwn(studyLabels, id)) throw Error("没有登记该入口。");
    return (from === "study" ? "#" : "/#") + id;
  }
  var sections = [
    [
      "招生与择校",
      "ejiri",
      "骏州江尻",
      56988,
      [
        ["admissions", "保送信息与择校"],
        ["schools", "学校中心"]
      ]
    ],
    [
      "笔试工作区",
      "ejiri",
      "骏州江尻",
      56988,
      [
        ["studio", "组卷与题库"],
        ["exam-imports", "试卷导入"],
        ["community", "共享题库"],
        ["library", "模拟卷"],
        ["standards", "考试标准"],
        ["sources", "原始样卷"],
        ["blueprint", "题型蓝图"]
      ]
    ],
    [
      "专项训练",
      "ejiri",
      "骏州江尻",
      56988,
      [
        ["oral", "口试训练"],
        ["writing", "作文与翻译"],
        ["mistakes", "错题复习"]
      ]
    ],
    [
      "研究工作台",
      "bridge",
      "河景与桥",
      54349,
      [
        ["projects", "研究项目"],
        ["references", "学术文献"],
        ["deep-research", "AI 深度研究"],
        ["research-results", "研究成果"],
        ["notes", "研究笔记"]
      ]
    ],
    [
      "我的资料",
      "bridge",
      "河景与桥",
      54349,
      [
        ["library-center", "统一资料库"],
        ["saved", "学习档案"],
        ["knowledge-graph", "知识图谱"],
        ["task-center", "任务中心"],
        ["report", "学习报告"],
        ["feedback", "质量反馈"],
        ["records", "旧版练习"]
      ]
    ]
  ];
  function sectionFor(view) {
    return sections.find(([, , , , items]) => items.some(([id]) => id === view));
  }
  function activeModule(view) {
    if (view === "mistakes" || view === "reviews") return "mistakes";
    return sectionFor(view)?.[4][0]?.[0] ?? view;
  }

  // lib/study-navigation.ts
  var studio = [
    "schools",
    "bank",
    "workflows",
    "difficulty",
    "standards",
    "catalog",
    "studioView"
  ];
  var attempts = ["schools", "workflows", "packetView"];
  var pages = /* @__PURE__ */ Object.create(null);
  function register(names, data = [], personal = false) {
    for (const path of names) {
      if (Object.hasOwn(pages, path)) throw Error("Duplicate route " + path);
      pages[path] = { path, data, private: personal };
    }
  }
  register(["today"], ["homeView"]);
  register(["admissions"], ["admissions"], true);
  register(["library-center", "task-center"], ["centers"], true);
  register(["projects"], ["projects"], true);
  register(["knowledge-graph"], ["network"], true);
  register(["references"], ["references"], true);
  register(["deep-research"], ["research"], true);
  register(["research-results"], ["results"], true);
  register(["oral", "task"], ["schools", "oralView"]);
  register(["schools", "school"], ["schools", "standards", "directory"]);
  register(["standards"], ["schools", "standards"]);
  register(["exam-standard"], ["schools", "standards", "difficulty", "catalog"]);
  register(["studio"], studio);
  register(["preset"], studio, true);
  register(["community", "material"], ["schools", "difficulty", "catalog", "practiceLayout"]);
  register(["exam-imports"], ["difficulty", "catalog", "imports"], true);
  register(["library", "sources", "blueprint"], ["bank", "practiceLayout"]);
  register(["records", "paper", "fixed-review"], ["bank", "fixedView"]);
  register(["mistakes"], ["workflows", "schools", "bank", "mistakeLibrary"]);
  register(["mistake"], ["workflows", "schools", "bank", "reviewView"], true);
  register(["writing"], ["schools", "workflows", "writingView"]);
  register(["essay"], ["schools", "workflows", "writingView"], true);
  register(["packet"], attempts);
  register(["run"], [...attempts, "oralView"]);
  register(["attempt"], [...attempts, "oralView", "reviewView"], true);
  register(["saved"], ["schools", "archiveView"], true);
  register(["feedback"], ["schools"], true);
  register(["report"], ["reportView"], true);
  register(["reviews"], ["reviewQueue"], true);
  function resolve(raw, session, currentPacket) {
    const target = raw.replace(/^(?:\/(?:index\.html)?)?#/, "") || "today";
    const parts = target.split("/");
    const key = parts[0];
    const page = pages[key];
    const scope = key === "saved" && [2, 3].includes(parts.length);
    const deep = scope || key === "oral" && parts.length === 3 || (key === "writing" || key === "reviews" || key === "projects") && parts.length === 2 || [
      "packet",
      "run",
      "attempt",
      "mistake",
      "essay",
      "preset",
      "material",
      "exam-standard",
      "task",
      "paper",
      "fixed-review",
      "school"
    ].includes(key);
    const length = scope ? parts.length : (key === "school" || key === "oral" || key === "mistake" && parts[2] === "redo") && parts.length === 3 ? 3 : key === "task" && parts.length === 4 ? 4 : key === "run" || key === "task" ? 3 : ["attempt", "paper", "fixed-review"].includes(key) && parts.length === 4 ? 4 : deep ? 2 : 1;
    if (!page || key === "projects" && parts.length > 1 && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parts[1]) || key === "reviews" && parts[1]?.length > 90 || parts.length !== length || parts.slice(1).some((p) => !/^[a-zA-Z0-9_-]{1,100}$/.test(p)) || ["attempt", "paper", "fixed-review"].includes(key) && length === 4 && (parts[2] !== "q" || !/^\d{1,6}$/.test(parts[3])) || key === "run" && !/^\d{1,4}$/.test(parts[2]))
      return {
        key: "today",
        target: "today",
        parts: ["today"],
        deep: false,
        gate: false,
        data: pages.today.data,
        unknown: true
      };
    const owned = page.private || key === "material" && parts[1] === "new" || (key === "packet" || key === "run") && parts[1] !== currentPacket;
    const gate = !!owned && !session.authenticated;
    return { key, target, parts, deep, gate, data: gate ? [] : page.data, unknown: false };
  }
  return __toCommonJS(study_navigation_exports);
})();
