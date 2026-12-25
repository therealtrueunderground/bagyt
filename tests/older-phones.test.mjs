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

test('a phone without container queries asks its window, a wide screen keeps the simple layout', () => {
  const behind = (box, window) => assert.equal(css(`@container ${box}{.a{width:3cqi}}`), `@container ${box}{.a{width:3vw;width:3cqi}}` + (window ? `@supports not (container-type: inline-size){@media ${window}{.a{width:3vw}}}` : ''), box)
  behind('(max-width: 25rem)', '(max-width: 432px)')
  behind('learning (width < 39rem)', '(max-width: 640px)')
  behind('steer (width < 265px)', '(max-width: 296.98px)')
  behind('(min-width:480px)', '(min-width: 512px) and (max-width: 640px)')
  behind('personal ((max-width:21rem) or (min-width:35rem))', '(max-width: 368px), (min-width: 592px) and (max-width: 640px)')
  behind('studio (width >= 20rem) and (width < 30rem)', '(min-width: 352px) and (max-width: 511.98px)')
  behind('atlas (min-width: 790px)'); behind('sp-outliner (max-height:9rem)')
})

test('a move has a transform behind a question, frames stay as they are', () => {
  assert.equal(css('.a{translate:-50% 0;rotate:3deg}'), '.a{translate:-50% 0;rotate:3deg}@supports not (translate: 0){.a{transform:translate(-50%, 0) rotate(3deg)}}')
  assert.equal(css('@keyframes k{to{scale:2}}'), '@keyframes k{to{scale:2}}')
})
