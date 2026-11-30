// Size attribution: string/template literals of one bundle vs another (e.g. the size-group row's two sides).
//   node scripts/lanes/shaderlib/literals.mjs <ours.mjs> <original.mjs> [--min 40] [--top 40]
// Prints the literal bytes only one side has, largest first, so a size loss can be traced to text.
import {readFileSync} from 'node:fs'
import * as acorn from 'acorn'
import {simple} from 'acorn-walk'

const args = process.argv.slice(2)
const opt = (name, dflt) => args.includes(name) ? +args[args.indexOf(name) + 1] : dflt
const min = opt('--min', 40), top = opt('--top', 40)
function literals(file) {
  const src = readFileSync(file, 'utf8')
  const ast = acorn.parse(src, {ecmaVersion: 'latest', sourceType: 'module'})
  const out = new Map()
  const add = (text, node) => { if (text.length >= min) out.set(text, (out.get(text) ?? 0) + (node.end - node.start)) }
  simple(ast, {
    Literal(n) { if (typeof n.value === 'string') add(n.value, n) },
    TemplateLiteral(n) { for (const q of n.quasis) add(q.value.cooked ?? q.value.raw, q) }
  })
  return {src, out}
}
const [a, b] = [literals(args[0]), literals(args[1])]
const total = m => [...m.values()].reduce((s, v) => s + v, 0)
console.log(`${args[0]}: ${a.src.length} B, literals>=${min}: ${a.out.size}, ${total(a.out)} B`)
console.log(`${args[1]}: ${b.src.length} B, literals>=${min}: ${b.out.size}, ${total(b.out)} B`)
for (const [name, x, y] of [['only in first', a, b], ['only in second', b, a]]) {
  const only = [...x.out].filter(([t]) => !y.out.has(t)).sort((p, q) => q[1] - p[1])
  console.log(`\n${name}: ${only.length} literals, ${only.reduce((s, [, v]) => s + v, 0)} B`)
  for (const [t, bytes] of only.slice(0, top)) console.log(String(bytes).padStart(7), JSON.stringify(t.slice(0, 110)))
}
