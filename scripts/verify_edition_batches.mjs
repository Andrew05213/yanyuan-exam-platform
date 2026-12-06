import assert from "node:assert/strict";
import {importCatalog} from "../app/literature/atlas/catalog-import.ts";
import {editionBatches} from "../app/literature/atlas/edition-batches.ts";
import {queryNetwork} from "../app/literature/atlas/network.ts";
const data=importCatalog(editionBatches);
assert.deepEqual(importCatalog([...editionBatches,...editionBatches]),data);
assert.equal(data.entities.length,13);assert.equal(data.relations.length,10);
assert.ok(data.sources.every(s=>s.license==="CC0-1.0"&&s.url.includes(s.version)));
assert.equal(data.entities.find(n=>n.id==="work:book-of-tea").originalLanguage,"en");
assert.ok(data.entities.filter(n=>n.kind==="作家").every(n=>!n.language));
assert.equal(queryNetwork(new URLSearchParams({work:"research_3"})).work.workId,"research_3");
for(const mutation of ["ai","unknown","pending","missing-source","missing-locator"]){
 const batch=structuredClone(editionBatches[0]),row=batch.claims[0];
 if(mutation==="pending")row.review="pending";
 else if(mutation==="missing-source")row.source="";
 else if(mutation==="missing-locator")row.locator="";
 else row.origin=mutation;
 const projected=importCatalog([batch]);assert.equal(projected.pending.length,1);assert.equal(projected.relations.length,3);
}
const reversed=structuredClone(editionBatches[0]);[reversed.claims[0].from,reversed.claims[0].to]=[reversed.claims[0].to,reversed.claims[0].from];
assert.throws(()=>importCatalog([reversed]),/方向/);
const conflict=structuredClone(editionBatches[0]);conflict.nodes[0].name="同号异人";
assert.throws(()=>importCatalog([editionBatches[0],conflict]),/冲突/);
const synthetic={...editionBatches[0],mode:"synthetic"};
assert.throws(()=>importCatalog([synthetic]),/模式/);
console.log("PASS repeat import, aliases, identity conflict, directed roles, pending isolation and mode checks");

