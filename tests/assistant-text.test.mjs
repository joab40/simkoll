import test from 'node:test'
import assert from 'node:assert/strict'
import { answerBlocks, emphasizedParts } from '../src/assistant-text.js'

test('assistant formats headings, paragraphs, times and lists in saved answers', () => {
  const blocks = answerBlocks('## Dina tider\r\nKortbana\n\n- **50 m bröstsim:** 30,76\n- **100 m frisim:** 1:02,00\n\n2. Nästa\n3) Sist')
  assert.deepEqual(blocks, [
    { type: 'heading', lines: ['Dina tider'] },
    { type: 'p', lines: ['Kortbana'] },
    { type: 'ul', lines: ['**50 m bröstsim:** 30,76', '**100 m frisim:** 1:02,00'] },
    { type: 'ol', lines: ['Nästa', 'Sist'], start: 2 },
  ])
  assert.deepEqual(emphasizedParts(blocks[2].lines[0]), ['', '50 m bröstsim:', ' 30,76'])
})

test('unpaired stars, literal angle brackets and swimming notation stay ordinary text', () => {
  assert.deepEqual(emphasizedParts('4 * 100 m < 1:15 **'), ['4 * 100 m < 1:15 **'])
  assert.deepEqual(answerBlocks('4 × 100 m\n<b>test</b>'), [{ type: 'p', lines: ['4 × 100 m', '<b>test</b>'] }])
})
