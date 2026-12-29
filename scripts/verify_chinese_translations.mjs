import assert from "node:assert/strict";
import { entities, relations, definitions } from "../app/literature/atlas/network.ts";
import {
  chineseTranslationEntities as nodes, chineseTranslationRelations as edges,
  chineseTranslationDefinitions as terms, chineseTranslationSources as sources,
  chineseTranslationBridges as bridges,
} from "../app/literature/atlas/chinese-translations.ts";

const lookup = new Map([...entities, ...nodes].map(n => [n.id, n]));
const sourcesById = new Map(sources.map(s => [s.id, s]));
const edgeKey = ({ from, to, type }) => JSON.stringify([from, to, type]);
const triples = new Set(relations.filter(e => !sourcesById.has(e.source)).map(edgeKey));
assert.equal(new Set(nodes.map(n => n.id)).size, nodes.length);
assert.equal(sourcesById.size, sources.length);
for (const node of nodes) {
  assert.match(node.id, /^(author|translation|work):ct-/);
  assert.ok(edges.some(e => e.from === node.id || e.to === node.id), node.id);
}
for (const edge of edges) {
  assert.ok(lookup.has(edge.from) && lookup.has(edge.to), edgeKey(edge));
  assert.notEqual(edge.from, edge.to);
  assert.ok(!triples.has(edgeKey(edge)), edgeKey(edge));
  triples.add(edgeKey(edge));
  const source = sourcesById.get(edge.source);
  assert.equal(new URL(source.url).protocol, "https:");
  if (edge.referenceUrl) assert.equal(new URL(edge.referenceUrl).protocol, "https:");
  assert.ok((terms[edge.type] || definitions[edge.type]) && edge.locator && source.locator && edge.evidence);
  assert.equal(edge.review, "source-checked");
}
const translated = edges.filter(e => e.type === "译自");
assert.equal(bridges.length, translated.length);
assert.equal(bridges.length, 42);
assert.deepEqual(new Set(bridges.map(([a, b, from, to, type]) => {
  const translation = lookup.get(from);
  const work = lookup.get(to);
  assert.equal(translation.kind, "译本");
  assert.equal(work.kind, "作品");
  assert.equal(a, translation.versionLanguage);
  assert.equal(b, work.originalLanguage ?? work.language);
  assert.notEqual(a, b);
  return edgeKey({ from, to, type });
})), new Set(translated.map(edgeKey)));

const parts = edges.filter(e => e.type === "译篇收录");
assert.equal(new Set(parts.map(e => e.to)).size, 53);
const count = (source, type, from) => edges.filter(e =>
  e.source === source && e.type === type && (!from || e.from === from)).length;
const modern = "ct-modern-japanese-1923";
assert.equal(count(modern, "译篇收录"), 30);
assert.equal(count(modern, "翻译", "author:lu-xun"), 12); // book + 11
assert.equal(count(modern, "翻译", "author:ct-zhou-zuoren"), 20);
assert.equal(count(modern, "译自"), 18);
assert.equal(count("ct-iwanami-1955", "译篇收录"), 14);
assert.equal(count("ct-kobunsha-2009", "译篇收录"), 9);
for (const { to } of parts) {
  assert.equal(edges.filter(e => e.type === "翻译" && e.to === to).length, 1);
  assert.ok(translated.filter(e => e.from === to).length <= 1);
}
assert.ok(!translated.some(e => e.from === "translation:ct-modern-nostalgia" || e.from === "translation:ct-fujii-2009"));
assert.ok(translated.some(e => e.from === "translation:ct-modern-play" && e.to === "work:aozora-2595"));
assert.deepEqual(translated.filter(e => e.to === "work:lu-xun-home").map(e => e.from).sort(),
  ["translation:ct-fujii-2009-home", "translation:ct-takeuchi-1955-home"]);
console.log("CHINESE_TRANSLATIONS", JSON.stringify({ nodes: nodes.length, edges: edges.length, bridges: bridges.length }));
