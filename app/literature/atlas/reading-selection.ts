import {integratedReadingSelection} from "./reading-integration.ts";

// Explicit reading choices. Shared authors do not automatically admit their catalogues.
export const readingSelection = {
 ...integratedReadingSelection,
 "王尔德的小说、喜剧与跨语戏剧":["work:wilde:salome","work:aozora-2232","work:aozora-2233"],
 "日本近现代小说与随笔": [
  "work:aozora-92","work:aozora-170","work:aozora-69","work:aozora-174","work:aozora-38",
  "work:aozora-752","work:aozora-775","work:aozora-1746","work:aozora-774",
  "work:catalog:research_13","work:aozora-689","work:aozora-673",
 ],
 "鲁迅的短篇、结集与译介": [
  "work:lu-xun-tomorrow","work:lu-xun-storm","work:lu-xun-light","work:lu-xun-rabbits",
  "work:lu-xun-ducks","work:lu-xun-dragon-boat","work:lu-xun-hair","work:lu-xun-happy-family",
  "work:pg:25346","work:pg:25271",
 ],
 "俄语小说、短篇、戏剧与具名英译": [
  "work:pushkin:queen-of-spades","work:pushkin:boris-godunov","work:pushkin:captains-daughter",
  "work:pushkin:prophet","work:pushkin:monument","work:pushkin:black-shawl",
  "work:dostoevsky:notes-underground","work:dostoevsky:idiot","work:dostoevsky:brothers-karamazov",
  "work:dostoevsky:demons","work:dostoevsky:white-nights","work:dostoevsky:gambler",
  "work:tolstoy:anna-karenina","work:tolstoy:resurrection","work:tolstoy:战争与和平",
  "work:chekhov:lady-with-dog","work:chekhov:duel","work:chekhov:three-sisters",
  "work:turgenev:fathers-and-sons","work:turgenev:first-love","work:turgenev:sportsmans-sketches","work:turgenev:rudin",
  "work:gogol:dead-souls","work:gogol:inspector-general","work:lermontov:hero-of-our-time",
  "work:gorky:lower-depths","work:goncharov:oblomov",
 ],
 "爱伦·坡短篇与日语译介": [
  "work:poe-black-cat","work:poe-wilson","work:poe-maelstrom","work:poe-crowd",
  "work:poe-pit-and-pendulum","work:poe-purloined-letter","work:poe-marie-roget","work:poe-devil-belfry",
 ],
 "韩语古典叙事和现代文学": [
  "work:korean:sim-cheong","work:korean:hong-gildong","work:yi-sang:wings",
  "work:cho-sehui:dwarf","work:hwang-sunmi:hen","work:park-wansuh:shinga","work:han:human-acts",
  "work:shin-kyungsook:please-look-after-mom","work:kim-hyesoon:autobiography-death",
  "work:yi-munyol:twisted-hero","work:yom-sangseop:three-generations",
 ],
 "古希腊史诗、戏剧和思想作品": [
  "work:cts:greek:tlg0012.tlg002","work:cts:greek:tlg0020.tlg001","work:cts:greek:tlg0020.tlg002",
  "work:cts:greek:tlg0006.tlg002","work:cts:greek:tlg0006.tlg003",
  "work:cts:greek:tlg0011.tlg002","work:cts:greek:tlg0011.tlg003","work:cts:greek:tlg0011.tlg004",
  "work:cts:greek:tlg0019.tlg001","work:cts:greek:tlg0019.tlg003","work:cts:greek:tlg0019.tlg004",
  "work:cts:greek:tlg0059.tlg001","work:cts:greek:tlg0059.tlg002","work:cts:greek:tlg0059.tlg003",
  "work:cts:greek:tlg0059.tlg030","work:cts:greek:tlg0086.tlg010","work:cts:greek:tlg0086.tlg035",
  "work:cts:greek:tlg0003.tlg001","work:cts:greek:tlg0016.tlg001",
 ],
 "梵语诗学与叙事": [
  "work:sarit:bana-kadambari","work:sarit:dasarupaka","work:sarit:ratnasritika-dn",
  "work:sarit:trivikrama-nalacampu","work:sarit:sridharadasa-saduktikarnamrta",
 ],
 "巴利语经偈与译介": [
  "work:bilara:dn1","work:bilara:dn5","work:bilara:dn9",
 ],
} as const;
