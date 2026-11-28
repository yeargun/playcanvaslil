// Outline of a source file (.js or .lil): classes, functions, methods, accessors with line numbers,
// so a big file can be read by range. Usage: node scripts/agent/outline.mjs <file> [--all]
import { readFileSync } from 'node:fs';
const file = process.argv[2];
if (!file) { console.error('usage: outline.mjs <file>'); process.exit(1); }
const lines = readFileSync(file, 'utf8').split('\n');
const all = process.argv.includes('--all');
const decl = /^(export\s+)?(default\s+)?(sealed\s+|abstract\s+)?(class|struct|enum|interface|function\*?|extern\s+class|shape)\s+[\w$]+|^(export\s+)?(const|let|var)\s+[\w$]+\s*=|^(export\s+)?[\w$<>\[\], ]+\s+[\w$]+\s*\([^;]*\)\s*\{?\s*$/;
const member = /^\s{1,2}(\t)?(static\s+|async\s+|get\s+|set\s+|virtual\s+|override\s+|\*\s*)*[\w$<>\[\], ]*?[\w$\[\]]+\s*\([^;]*\)\s*\{\s*$/;
const tabMember = /^\t(static\s+|async\s+|get\s+|set\s+|\*\s*)*[\w$\[\]]+\s*\([^;]*\)\s*\{\s*$/;
let n = 0;
lines.forEach((l, i) => {
  if (/^\s*(if|for|while|switch|catch|else|return|do)\b/.test(l)) return;
  if (decl.test(l) || ((member.test(l) || tabMember.test(l)) && (all || !/^\s{3,}|^\t\t/.test(l)))) {
    console.log(String(i + 1).padStart(6) + '  ' + l.replace(/\s*\{\s*$/, '').replace(/\t/g, '  ').slice(0, 120));
    n++;
  }
});
console.error(`${lines.length} lines, ${n} entries`);
