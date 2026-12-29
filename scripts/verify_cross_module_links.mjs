import assert from 'node:assert/strict'
import { renderProgress } from './verify_ui_progress.mjs'

const entry = {
  qid: 7, selected: 'B', correct: 'A',
  question: {
    kind: 'mc', stem: 'Which answer is supported?', tag: 'Reading inference',
    options: ['one', 'two', 'three', 'four'], analysis: 'The passage supports A.',
  },
}
const feedback = () => ({ optionAnalysis: 'fixture', method: ['method'], learningPoints: ['point'] })
const analysis = sourceAttemptId => renderProgress('ErrorAnalysis', {
  snapshot: { entries: [entry], sourceAttemptId }, feedback, onAction() {},
})
const html = analysis('attempt_123')
assert.ok(html.includes('href="#attempt/attempt_123/q/7"'))
assert.ok(html.includes('返回原始作答中的这道题'))
assert.ok(!analysis().includes('返回原始作答中的这道题'))
assert.ok(!analysis('unsafe/route').includes('href="#attempt/'))
assert.ok(!analysis('unsafe" onclick="bad').includes('href="#attempt/'))
console.log('PASS: archived wrong answers link to the exact original attempt question only when the source anchor is valid.')
