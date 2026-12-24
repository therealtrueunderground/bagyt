// Phones that no longer get a new Android System WebView stay on Chrome 101. It drops what it does not know:
// dvh and svh (Chrome 108), cqi (105), and translate, scale, rotate as properties (104). A scene with such a height
// disappears there, so every one of these gets an older neighbour. New browsers keep using the new value.
const units = /(\d)(dvh|svh|lvh|dvw|svw|lvw|cqw|cqi|cqh|cqb)\b/g, known = { cqw: 'vw', cqi: 'vw', cqh: 'vh', cqb: 'vh' }
const older = value => value.replace(units, (_, digit, unit) => digit + (known[unit] ?? unit.slice(1)))
const moves = ['translate', 'rotate', 'scale']
const spaced = value => { const parts = []; let depth = 0, part = ''; for (const c of value.trim()) { if (c === '(') depth++; if (c === ')') depth--; if (c === ' ' && !depth) { if (part) parts.push(part); part = '' } else part += c } return [...parts, part].join(', ') }
const inFrames = node => { for (let up = node.parent; up; up = up.parent) if (up.type === 'atrule' && /keyframes$/.test(up.name)) return true; return false }

export const olderPhones = {
  postcssPlugin: 'bagyt-older-phones',
  Once(root, { Rule, AtRule, Declaration }) {
    const behind = (rule, params, decl) => { const fresh = new Rule({ selector: rule.selector }), question = new AtRule({ name: 'supports', params }); fresh.append(decl); question.append(fresh); rule.after(question) }
    // The lists are collected first: the walk would visit what is added here and never end.
    const sizes = [], rules = []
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
