import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { entities, relations, sources, definitions } from "../app/literature/atlas/network.ts";
import { mainnetNodes, mainnetEdges } from "../app/literature/atlas/star-domain.ts";
import { bridgePairs } from "../app/literature/atlas/star-index.ts";
import { measureSelectedWorks } from "../app/literature/atlas/selection-metrics.ts";
import {
  sinoJapaneseEntities as references,
  sinoJapaneseRelations as evidence,
  sinoJapaneseSources as books,
  sinoJapaneseDefinitions as scopes,
  sinoJapaneseBridges as bridges,
} from "../app/literature/atlas/sino-japanese-evidence.ts";

const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 2 && args[0] === "--sources"),
  "Usage: node scripts/verify_sino_japanese_evidence.mjs [--sources work]");
const cache = args[1];
const cards = JSON.parse(readFileSync(new URL("../app/literature/atlas/aozora-cards.json", import.meta.url), "utf8"));
const sourceIds = new Set(books.map(b => b.id));
const refIds = new Set(references.map(n => n.id));
const belongs = e => sourceIds.has(e.source);
const integrated = relations.some(belongs) || entities.some(n => refIds.has(n.id)) || sources.some(s => sourceIds.has(s.id));
const nodes = new Map([...entities, ...references].map(n => [n.id, n]));
const used = new Set();
const seen = new Set();
const matches = (a, b) => a.from === b.from && a.to === b.to && a.type === b.type;
const unique = (arr, key) => assert.equal(new Set(arr.map(key)).size, arr.length);
unique(books, s => s.id);
unique(books, s => s.url);
unique(references, n => n.id);
unique(references, n => n.name);
assert.equal(evidence.length, 43);
assert.equal(books.length, 19);
assert.equal(references.length, 23);
assert.equal(bridges.length, evidence.length);

const bodies = new Map();
const normalize = s => s.normalize("NFKC").replace(/\s+/gu, "");
const decoder = new TextDecoder("shift_jis", { fatal: true });
for (const s of books) {
  assert.match(s.id, /^sj-aozora-\d+$/u);
  const card = Number(s.id.split("-").at(-1));
  const record = cards.find(r => r.card === card);
  assert.equal(record.title, s.title);
  assert.equal(record.roles[0][2], s.editor);
  assert.equal(record.language, s.language);
  const url = new URL(s.url);
  assert.equal(url.origin, "https://www.aozora.gr.jp");
  assert.equal(new URL("../card" + card + ".html", url).href, record.url);
  assert.ok(url.pathname.includes("/files/" + card + "_"));
  assert.match(url.pathname, /_\d+\.html$/u);
  const group = evidence.filter(e => e.source === s.id);
  assert.ok(group.length && group.every(e => e.from === record.work));
  if (cache) {
    const data = decoder.decode(readFileSync(join(cache, "a" + card + ".html")));
    const colophon = s.version.split(" · 电子本 ").at(-1);
    assert.ok(data.includes(colophon) && colophon.startsWith(s.year), s.url);
    const body = data.split('class="main_text"')[1]?.split('class="bibliographical_information"')[0];
    assert.ok(body, s.url);
    bodies.set(s.id, normalize(body.replace(/<r[pt]\b[^>]*>.*?<\/r[pt]>/gsu, "").replace(/<[^>]*>/gu, "")));
  }
}
for (const r of references) {
  assert.match(r.id, /^work:sj-[a-z-]+$/u);
  assert.ok(r.alias && !entities.some(n => n.kind === "作品" && n.name === r.name && n.id !== r.id), r.id);
  if (integrated) assert.equal(entities.filter(n => n.id === r.id).length, 1);
}
for (const [i, e] of evidence.entries()) {
  const key = e.from + " → " + e.to;
  assert.ok(!seen.has(key), key);
  seen.add(key);
  used.add(e.to);
  const from = nodes.get(e.from);
  const to = nodes.get(e.to);
  assert.equal(from?.kind, "作品", key);
  assert.equal(to?.kind, "作品", key);
  assert.equal(from.originalLanguage ?? from.language, "ja", key);
  assert.equal(to.originalLanguage ?? to.language, "zh", key);
  assert.deepEqual(bridges[i], ["ja", "zh", e.from, e.to, e.type]);
  assert.ok(sourceIds.has(e.source) && (scopes[e.type] || definitions[e.type]), key);
  assert.equal(e.review, "source-checked");
  assert.equal(e.year, undefined, "The digital edition date cannot establish the relation date");
  assert.ok(e.evidence.length >= 15 && e.status && !e.type.includes("影响"), key);
  const needle = /^.+ · 检索「(.+)」$/u.exec(e.locator)?.[1];
  assert.ok(needle?.length >= 4, key);
  if (cache) assert.ok(bodies.get(e.source)?.includes(normalize(needle)), key + " " + needle);
  if (e.referenceUrl) assert.equal(new URL(e.referenceUrl).protocol, "https:");
  if (e.type === "引用") assert.ok(e.referenceUrl, key);
  if (e.type === "改编") assert.match(new URL(e.referenceUrl).hostname, /\.ac\.jp$/u);
  assert.ok(!relations.some(r => !belongs(r) && matches(e, r)), key);
  if (integrated) {
    assert.equal(relations.filter(r => matches(e, r)).length, 1, key);
    assert.equal(sources.filter(s => s.id === e.source).length, 1, key);
    assert.ok(definitions[e.type], e.type);
    assert.ok(mainnetEdges.some(r => matches(e, r) && r.source === e.source), key);
    assert.ok([e.from, e.to].every(id => mainnetNodes.some(n => n.id === id)), key);
    assert.ok(bridgePairs.some(row => row.every((v, j) => v === bridges[i][j])), key);
  }
}
assert.ok([...refIds].every(id => used.has(id)));
function check(from, to, type) {
  assert.equal(evidence.find(e => e.from === from && e.to === to)?.type, type);
}
check("work:kusamakura", "work:everlasting-sorrow", "引用");
check("work:aozora-56041", "work:everlasting-sorrow", "用典");
check("work:aozora-2521", "work:pg:23962", "引用");
check("work:aozora-1738", "work:sj-lunyu", "引用");
check("work:aozora-3663", "work:catalog:world_zh-honglou", "书中评论");
check("work:aozora-3663", "work:pg:23863", "书中阅读");
check("work:aozora-2051", "work:sj-quantangshi", "列为参考");
check("work:aozora-621", "work:sj-liezi", "改编");

const without = mainnetEdges.filter(e => !belongs(e));
const before = measureSelectedWorks(mainnetNodes, without);
const after = measureSelectedWorks(mainnetNodes, [...without, ...evidence]);
console.log(JSON.stringify({
  integrated, relations: evidence.length, references: references.length, sources: books.length,
  rawAnchorsChecked: cache ? evidence.length : 0,
  types: Object.fromEntries([...new Set(evidence.map(e => e.type))].map(t => [t, evidence.filter(e => e.type === t).length])),
  formerlyCreditOnly: [...before.owners.keys()].filter(id => !before.neighbors.has(id) && after.neighbors.has(id)),
  before: before.summary, after: after.summary,
}, null, 2));
