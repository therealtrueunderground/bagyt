// Phones that no longer get a new Android System WebView stay on Chrome 101. It drops what it does not know:
// dvh and svh (Chrome 108), cqi (105), and translate, scale, rotate as properties (104). A scene with such a height
// disappears there, so every one of these gets an older neighbour. New browsers keep using the new value.
// Container queries (105) are dropped too, and a phone was left with the layout of a wide screen: see `asWindow`.
const units = /(\d)(dvh|svh|lvh|dvw|svw|lvw|cqw|cqi|cqh|cqb)\b/g, known = { cqw: 'vw', cqi: 'vw', cqh: 'vh', cqb: 'vh' }
const older = value => value.replace(units, (_, digit, unit) => digit + (known[unit] ?? unit.slice(1)))
const moves = ['translate', 'rotate', 'scale']
const spaced = value => { const parts = []; let depth = 0, part = ''; for (const c of value.trim()) { if (c === '(') depth++; if (c === ')') depth--; if (c === ' ' && !depth) { if (part) parts.push(part); part = '' } else part += c } return [...parts, part].join(', ') }
/** On a phone a container is the window without its margins, so an older browser asks the window instead.
 *  Above the width of a phone nothing is said: beside a side panel the window tells nothing about a container. */
const margins = 32, phone = 640
function asWindow(query) {
  const size = /^\(\s*(?:(min|max)-width\s*:|width\s*([<>]=?))\s*([\d.]+)(px|rem)\s*\)$/, ways = []
  for (const way of query.replace(/^(?!not\b)[\w-]+\s*(?=\()/, '').replace(/^\((\(.*\))\)$/, '$1').split(/\s+or\s+/)) {
    let from = 0, to = phone
    for (const part of way.split(/\s+and\s+/)) {
      const found = part.trim().match(size); if (!found) return null
      const [, side, sign = side === 'min' ? '>=' : '<=', number, unit] = found, edge = number * (unit === 'rem' ? 16 : 1) + margins
      if (sign[0] === '>') from = Math.max(from, sign === '>' ? edge + .02 : edge); else to = Math.min(to, sign === '<' ? edge - .02 : edge)
    }
    if (from <= to) ways.push((from ? `(min-width: ${from}px) and ` : '') + `(max-width: ${to}px)`)
  }
  return ways.join(', ') || null
}
const inFrames = node => { for (let up = node.parent; up; up = up.parent) if (up.type === 'atrule' && /keyframes$/.test(up.name)) return true; return false }

export const olderPhones = {
  postcssPlugin: 'bagyt-older-phones',
  Once(root, { Rule, AtRule, Declaration }) {
    const behind = (rule, params, decl) => { const fresh = new Rule({ selector: rule.selector }), question = new AtRule({ name: 'supports', params }); fresh.append(decl); question.append(fresh); rule.after(question) }
    // The lists are collected first: the walk would visit what is added here and never end.
    const sizes = [], rules = [], boxes = []
    root.walkAtRules('container', box => { const window = asWindow(box.params.trim()); if (window && box.nodes?.length) boxes.push([box, window]) })
    for (const [box, window] of boxes) {
      const media = new AtRule({ name: 'media', params: window }), question = new AtRule({ name: 'supports', params: 'not (container-type: inline-size)' })
      media.append(box.clone().nodes); media.walkDecls(decl => { decl.value = older(decl.value) }); question.append(media); box.after(question)
    }
    root.walkDecls(decl => { if (older(decl.value) !== decl.value) sizes.push(decl) })
    root.walkRules(rule => { if (!inFrames(rule) && rule.nodes.some(node => node.type === 'decl' && moves.includes(node.prop))) rules.push(rule) })
    for (const decl of sizes) {
      const value = older(decl.value)
      if (!decl.prop.startsWith('--')) { decl.cloneBefore({ value }); continue }
      // A variable takes any text, so a browser never drops it: the new value waits behind a question.
      if (decl.parent.type === 'rule' && !inFrames(decl)) { behind(decl.parent, `(width: 1${decl.value.match(units)[0].slice(1)})`, decl.clone()); decl.value = value }
    }
    for (const rule of rules) {
      const last = prop => rule.nodes.findLast(node => node.type === 'decl' && node.prop === prop)?.value, steps = moves.flatMap(prop => { const value = last(prop); return value && value !== 'none' ? [`${prop}(${spaced(value)})`] : [] }), own = last('transform')
      behind(rule, 'not (translate: 0)', new Declaration({ prop: 'transform', value: [...steps, ...(own && own !== 'none' ? [own] : [])].join(' ') || 'none' }))
    }
  },
}
export default { plugins: [olderPhones] }
