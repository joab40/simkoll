import test from 'node:test'
import assert from 'node:assert/strict'
import { estimatedCostUsd, pricingFor } from '../server/ai-costs.js'

test('GPT-6.1 Sol Standard estimates use $2 input/$10 output per million', () => {
  assert.deepEqual(pricingFor('gpt-6.1-sol'), { input: 2, output: 10 })
  assert.equal(estimatedCostUsd({ model: 'gpt-6.1-sol', promptTokens: 10000, completionTokens: 2000 }), 0.04)
  assert.equal(estimatedCostUsd({ model: 'gpt-6.1-sol', promptTokens: 0, completionTokens: 0 }), 0)
  assert.deepEqual(pricingFor('gpt-6.1-sol-2026-09-29'), { input: 2, output: 10 })
})
test('Sol long-context rates apply to the whole request only above 272K input', () => {
  assert.deepEqual(pricingFor('gpt-6.1-sol', 272000), { input: 2, output: 10 })
  assert.deepEqual(pricingFor('gpt-6.1-sol', 272001), { input: 4, output: 15 })
  assert.equal(estimatedCostUsd({ model: 'gpt-6.1-sol', promptTokens: 300000, completionTokens: 10000 }), 1.35)
})
test('existing models and unknown-model handling are unchanged', () => {
  assert.deepEqual(pricingFor('gpt-4o-mini'), { input: 0.15, output: 0.6 })
  assert.equal(estimatedCostUsd({ model: 'unknown', promptTokens: 1000 }), null)
  assert.equal(pricingFor('gpt-6-sol'), null)
})
test('exercise-image generation estimates text input and image output token prices', () => {
  assert.deepEqual(pricingFor('gpt-image-2.5-flare'), { input: 5, output: 30 })
  assert.equal(estimatedCostUsd({ model: 'gpt-image-2.5-flare', promptTokens: 200, completionTokens: 1800 }), 0.055)
})

test('GPT-6 Luna is priced in the assistant usage log', () => {
  assert.deepEqual(pricingFor('gpt-6-luna'), { input: 0.10, output: 0.50 })
  assert.deepEqual(pricingFor('gpt-6-luna', 272001), { input: 0.20, output: 0.75 })
})
test('Swim Legends mini model aliases and dated snapshots use the same price',()=>{
  for(const name of ['gpt-5.4-mini','gpt-5.4-mini-2026-03-17']){
    assert.deepEqual(pricingFor(name),{input:0.75,output:4.5})
    assert.equal(estimatedCostUsd({model:name,promptTokens:1000,completionTokens:200}),0.00165)
  }
  assert.equal(pricingFor('gpt-5.4-mini-unlisted'),null)
})
