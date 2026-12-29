import type { Entity, Relation, Source } from './network.ts'
import * as reception from './reception-evidence.ts'
import * as primary from './sino-japanese-evidence.ts'
import * as translated from './chinese-translations.ts'
import * as books from './edition-evidence.ts'

export const additions: Entity[] = [
  ...reception.receptionEntities, ...primary.sinoJapaneseEntities,
  ...translated.chineseTranslationEntities, ...books.editionEvidenceEntities,
]
export const documents: Source[] = [
  ...reception.receptionSources, ...primary.sinoJapaneseSources,
  ...translated.chineseTranslationSources, ...books.editionEvidenceSources,
]
export const documented: Relation[] = [
  ...primary.sinoJapaneseRelations, ...reception.receptionRelations,
  ...translated.chineseTranslationRelations, ...books.editionEvidenceRelations,
]
export const documentedTypes: Record<string,string> = {
  ...reception.receptionDefinitions, ...primary.sinoJapaneseDefinitions,
  ...translated.chineseTranslationDefinitions, ...books.editionEvidenceDefinitions,
}
export type Crossing = readonly [string, string, string, string, string]
export const crossings: readonly Crossing[] = [
  ...primary.sinoJapaneseBridges, ...reception.receptionBridges,
  ...translated.chineseTranslationBridges, ...books.editionEvidenceBridges,
]
