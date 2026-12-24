import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import test from 'node:test'
import { olderPhones } from '../postcss.config.mjs'

const store = new URL('../node_modules/.pnpm/', import.meta.url), at = readdirSync(store).filter(name => /^postcss@8/.test(name)).pop()
const { default: postcss } = await import(new URL(at + '/node_modules/postcss/lib/postcss.mjs', store))
const css = text => postcss([olderPhones]).process(text, { from: undefined }).css.replaceAll('\n', '')

test('a size a WebView 101 does not know has an older one before it', () => {
  assert.equal(css('.a{height:clamp(1rem,38dvh,2rem)}'), '.a{height:clamp(1rem,38vh,2rem);height:clamp(1rem,38dvh,2rem)}')
  assert.equal(css('.a{width:3cqi}'), '.a{width:3vw;width:3cqi}')
  assert.equal(css('.a{--f:65dvh}'), '.a{--f:65vh}@supports (width: 1dvh){.a{--f:65dvh}}')
})

test('a move has a transform behind a question, frames stay as they are', () => {
  assert.equal(css('.a{translate:-50% 0;rotate:3deg}'), '.a{translate:-50% 0;rotate:3deg}@supports not (translate: 0){.a{transform:translate(-50%, 0) rotate(3deg)}}')
  assert.equal(css('@keyframes k{to{scale:2}}'), '@keyframes k{to{scale:2}}')
})
