#!/usr/bin/env node
// Generates src/shaderlib/chunks/** from upstream's GLSL/WGSL shader chunk modules.
//
// Every upstream chunk module is imported in Node, so the emitted strings are exactly the values
// upstream ships. A chunk built by interpolating other chunks becomes a const concatenation of
// those chunks, so the compiler folds or pools them. One LilScript module is written per upstream
// chunk directory, plus one `collections.lil` per language holding each upstream collection
// object as two parallel const arrays (names, code).
//
// Each chunk carries two texts: upstream's source text, and the text upstream's release builds ship
// (its `processShaders` transform strips comments, blank lines and 4-space indents; read from a
// transformed copy of the release, see upstream.mjs). `define bool SHADER_CHUNKS_RELEASE` picks one
// at compile time; it defaults to the source text, which the upstream test suite and differentials
// compare against. Published builds set it in `[defines]`.
//
// Usage: node scripts/lanes/shaderlib/gen-chunks.mjs [--check]
//   --check  fail if the files on disk differ from what would be generated

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TARGET, upstreamReleaseShaderLib, upstreamSrc as upstreamSrc_ } from './upstream.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const upstreamSrc = upstreamSrc_();
const shaderLib = path.join(upstreamSrc, 'scene/shader-lib');
const releaseShaderLib = await upstreamReleaseShaderLib();
const releaseOf = file => path.join(releaseShaderLib, path.relative(shaderLib, file));
const DEFINE = 'SHADER_CHUNKS_RELEASE';
const outRoot = path.join(root, 'src/shaderlib/chunks');
const checkOnly = process.argv.includes('--check');

const LANGUAGES = ['glsl', 'wgsl'];
// dev-only deprecation table, not shader code (its use is stripped from release builds)
const SKIP = new Set(['glsl/chunks/chunk-validation.js']);

function walk(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (p.endsWith('.js')) out.push(p);
    }
    return out;
}

const rel = p => path.relative(shaderLib, p).split(path.sep).join('/');

// ---- consumer names: the binding name each upstream importer gives a chunk's default export ----

const importNames = new Map(); // absolute file -> Map(name -> count)
for (const f of walk(upstreamSrc)) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) {
        const target = path.normalize(path.join(path.dirname(f), m[2]));
        if (!importNames.has(target)) importNames.set(target, new Map());
        const names = importNames.get(target);
        names.set(m[1], (names.get(m[1]) ?? 0) + 1);
    }
}

// the names the collections give their entries win, as they are the public chunk names
const collectionNames = new Map(); // absolute chunk file -> collection key
for (const lang of LANGUAGES) {
    for (const f of walk(path.join(shaderLib, lang, 'collections'))) {
        const src = fs.readFileSync(f, 'utf8');
        for (const m of src.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) {
            collectionNames.set(path.normalize(path.join(path.dirname(f), m[2])), m[1]);
        }
    }
}

function camel(file) {
    return path.basename(file, '.js').replace(/[-_](\w)/g, (_, c) => c.toUpperCase());
}

function defaultName(file) {
    if (collectionNames.has(file)) return collectionNames.get(file);
    const names = importNames.get(file);
    if (names) return [...names.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
    return `${camel(file)}Source`;
}

// ---- template parsing for interpolated chunks ----

function cook(raw) {
    // eslint-disable-next-line no-new-func
    return new Function(`return \`${raw}\`;`)();
}

// Splits every tagged template of `src` into literal parts and interpolated identifiers, keyed by
// the binding it initializes (`export default` is keyed as 'default'). Upstream's release transform
// drops the `/* glsl */` marker, so a release source is parsed with `marked` false.
function parseTemplates(src, marked = true) {
    const out = new Map();
    const marker = marked ? '\\/\\*\\s*(?:glsl|wgsl)\\s*\\*\\/\\s*' : '';
    const re = new RegExp(`(?:export\\s+const\\s+(\\w+)\\s*=|const\\s+(\\w+)\\s*=|export\\s+default)\\s*${marker}\``, 'g');
    let m;
    while ((m = re.exec(src))) {
        const key = m[1] ?? m[2] ?? 'default';
        const parts = [];
        let i = re.lastIndex;
        let raw = '';
        for (;;) {
            const c = src[i];
            if (c === '\\') { raw += c + src[i + 1]; i += 2; continue; }
            if (c === '`') { parts.push({ text: cook(raw) }); i++; break; }
            if (c === '$' && src[i + 1] === '{') {
                parts.push({ text: cook(raw) });
                raw = '';
                const end = src.indexOf('}', i);
                const expr = src.slice(i + 2, end).trim();
                if (!/^\w+$/.test(expr)) throw new Error(`unsupported interpolation \${${expr}}`);
                parts.push({ ref: expr });
                i = end + 1;
                continue;
            }
            raw += c;
            i++;
        }
        re.lastIndex = i;
        out.set(key, parts.filter(p => p.ref || p.text !== ''));
    }
    return out;
}

// ---- LilScript emission ----

function lit(s) {
    let out = '"';
    for (const ch of s) {
        const c = ch.codePointAt(0);
        if (ch === '"') out += '\\"';
        else if (ch === '\\') out += '\\\\';
        else if (ch === '\n') out += '\\n';
        else if (ch === '\t') out += '\\t';
        else if (ch === '\r') out += '\\r';
        else if (c < 0x20 || c === 0x7f) out += `\\u${c.toString(16).padStart(4, '0')}`;
        else out += ch;
    }
    return `${out}"`;
}

const header = source => `// Generated by scripts/lanes/shaderlib/gen-chunks.mjs from upstream ${TARGET} ${source}. Do not edit.\n`;

// ---- collect chunks ----

const chunks = []; // { lang, file, module, name, value, parts? }
const byFileBinding = new Map(); // `${file}#${binding}` -> chunk

for (const lang of LANGUAGES) {
    for (const file of walk(path.join(shaderLib, lang, 'chunks'))) {
        if (SKIP.has(rel(file))) continue;
        const mod = await import(pathToFileURL(file).href);
        const releaseMod = await import(pathToFileURL(releaseOf(file)).href);
        const src = fs.readFileSync(file, 'utf8');
        const templates = parseTemplates(src);
        const releaseTemplates = parseTemplates(fs.readFileSync(releaseOf(file), 'utf8'), false);
        const dir = path.dirname(rel(file)).split('/').slice(2).join('-') || 'root';
        const module = `${lang}/${dir}`;
        const seen = new Map(); // value -> chunk, so `export default x` of a named x is one chunk
        const bindings = Object.keys(mod).sort((a, b) => (a === 'default') - (b === 'default'));
        for (const binding of bindings) {
            const value = mod[binding];
            if (typeof value !== 'string') throw new Error(`${rel(file)}: export ${binding} is not a string`);
            let chunk = binding !== 'default' ? null : seen.get(value);
            if (!chunk) {
                const name = binding === 'default' ? defaultName(file) : binding;
                chunk = { lang, file, module, name, value, release: releaseMod[binding],
                    parts: templates.get(binding), releaseParts: releaseTemplates.get(binding) };
                if (binding === 'default' && !chunk.parts) {
                    // `export default name;` re-exports a binding parsed above
                    const m = src.match(/export\s+default\s+(\w+)\s*;/);
                    chunk.parts = m ? templates.get(m[1]) : undefined;
                    chunk.releaseParts = m ? releaseTemplates.get(m[1]) : undefined;
                }
                chunks.push(chunk);
                seen.set(value, chunk);
            }
            byFileBinding.set(`${file}#${binding}`, chunk);
        }
    }
}

// resolve interpolations to chunks and verify the concatenation reproduces upstream's value
for (const chunk of chunks) {
    if (!chunk.parts?.some(p => p.ref)) { chunk.parts = chunk.releaseParts = undefined; continue; }
    const src = fs.readFileSync(chunk.file, 'utf8');
    const refs = parts => parts.filter(p => p.ref).map(p => p.ref).join();
    if (!chunk.releaseParts || refs(chunk.releaseParts) !== refs(chunk.parts)) throw new Error(`${rel(chunk.file)}: release interpolations differ`);
    for (const p of chunk.parts) {
        if (!p.ref) continue;
        const named = src.match(new RegExp(`import\\s*\\{[^}]*\\b${p.ref}\\b[^}]*\\}\\s*from\\s*['"]([^'"]+)['"]`));
        const dflt = src.match(new RegExp(`import\\s+${p.ref}\\s+from\\s*['"]([^'"]+)['"]`));
        const spec = named?.[1] ?? dflt?.[1];
        const target = path.normalize(path.join(path.dirname(chunk.file), spec));
        p.chunk = byFileBinding.get(`${target}#${named ? p.ref : 'default'}`);
        if (!p.chunk) throw new Error(`${rel(chunk.file)}: cannot resolve \${${p.ref}}`);
    }
    const joined = chunk.parts.map(p => (p.chunk ? p.chunk.value : p.text)).join('');
    if (joined !== chunk.value) throw new Error(`${rel(chunk.file)}: interpolation rebuild differs from upstream`);
    const chunkOf = new Map(chunk.parts.filter(p => p.ref).map(p => [p.ref, p.chunk]));
    for (const p of chunk.releaseParts) if (p.ref) p.chunk = chunkOf.get(p.ref);
    const releaseJoined = chunk.releaseParts.map(p => (p.chunk ? p.chunk.release : p.text)).join('');
    if (releaseJoined !== chunk.release) throw new Error(`${rel(chunk.file)}: release interpolation rebuild differs from upstream`);
}

// `SHADER_CHUNKS_RELEASE ? release : source`, or the one text when both are the same
const pick = (source, release) => (source === release ? source : `${DEFINE} ? ${release} : ${source}`);

for (const lang of LANGUAGES) {
    const names = new Map();
    for (const c of chunks.filter(c => c.lang === lang)) {
        if (names.has(c.name)) throw new Error(`${lang}: duplicate chunk name ${c.name} (${rel(names.get(c.name).file)}, ${rel(c.file)})`);
        names.set(c.name, c);
    }
}

// ---- write modules ----

const files = new Map(); // relative output path -> content

const modules = new Map();
for (const c of chunks) {
    if (!modules.has(c.module)) modules.set(c.module, []);
    modules.get(c.module).push(c);
}

for (const [module, list] of modules) {
    const imports = new Map(); // module -> Set(name)
    const body = [];
    for (const c of list) {
        let expr;
        if (c.parts) {
            const concat = parts => parts.map((p) => {
                if (!p.chunk) return lit(p.text);
                if (p.chunk.module !== module) {
                    if (!imports.has(p.chunk.module)) imports.set(p.chunk.module, new Set());
                    imports.get(p.chunk.module).add(p.chunk.name);
                }
                return p.chunk.name;
            }).join(' + ');
            const source = concat(c.parts), release = concat(c.releaseParts);
            expr = source === release ? source : `${DEFINE} ? (${release}) : (${source})`;
        } else {
            expr = pick(lit(c.value), lit(c.release));
        }
        // A concatenation is a plain module string, not `const`: required const evaluation spends
        // ~25 steps per character and these exceed the default bound (docs/lanes/shaderlib.md, C1).
        const decl = c.parts ? 'string' : 'const string';
        body.push(`// ${rel(c.file)}\nexport ${decl} ${c.name} = ${expr};\n`);
    }
    const importLines = [...imports].sort().map(([m, set]) => {
        const from = path.relative(path.dirname(module), m);
        return `import { ${[...set].sort().join(', ')} } from "${from.startsWith('.') ? from : `./${from}`}";\n`;
    });
    const source = `scene/shader-lib/${module.split('/')[0]}/chunks/${module.split('/')[1].replace(/-/g, '/')}`;
    const define = body.some(b => b.includes(DEFINE)) ? `\ndefine bool ${DEFINE} = false;\n` : '';
    files.set(`${module}.lil`, header(source) + (importLines.length ? `\n${importLines.join('')}` : '') + define + `\n${body.join('\n')}`);
}

// collections: each upstream collection object becomes parallel name/code arrays, in key order
for (const lang of LANGUAGES) {
    const imports = new Map();
    const body = [];
    for (const file of walk(path.join(shaderLib, lang, 'collections'))) {
        const mod = await import(pathToFileURL(file).href);
        const releaseMod = await import(pathToFileURL(releaseOf(file)).href);
        const src = fs.readFileSync(file, 'utf8');
        const bindingFile = new Map();
        for (const m of src.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) {
            bindingFile.set(m[1], path.normalize(path.join(path.dirname(file), m[2])));
        }
        for (const [exportName, object] of Object.entries(mod)) {
            const keys = Object.keys(object);
            const releaseObject = releaseMod[exportName];
            if (Object.keys(releaseObject).join() !== keys.join()) throw new Error(`${exportName}: release keys differ`);
            const code = keys.map((key) => {
                const value = object[key];
                const ref = collectionRef(src, key);
                const chunk = ref && bindingFile.has(ref) ? byFileBinding.get(`${bindingFile.get(ref)}#default`) : null;
                if (chunk && chunk.value === value) {
                    if (chunk.release !== releaseObject[key]) throw new Error(`${exportName}.${key}: release text differs from its chunk`);
                    if (!imports.has(chunk.module)) imports.set(chunk.module, new Set());
                    imports.get(chunk.module).add(chunk.name);
                    return chunk.name;
                }
                return pick(lit(value), lit(releaseObject[key]));
            });
            const base = exportName.replace(/(GLSL|WGSL)$/, '').replace(/Chunks$/, 'Chunk');
            const suffix = exportName.match(/(GLSL|WGSL)$/)[0];
            body.push(
                `// ${rel(file)}: ${exportName}\n` +
                `export const string[] ${base}Names${suffix} = [\n${keys.map(k => `  ${lit(k)}`).join(',\n')}\n];\n` +
                `export const string[] ${base}Code${suffix} = [\n${code.map(c => `  ${c}`).join(',\n')}\n];\n` +
                `export JsValue ${exportName} = chunkCollection(${base}Names${suffix}, ${base}Code${suffix});\n`
            );
        }
    }
    const importLines = [...imports].sort().map(([m, set]) => `import {\n  ${[...set].sort().join(',\n  ')}\n} from "./${path.basename(m)}";\n`);
    importLines.push('import { chunkCollection } from "../../chunk-collection";\n');
    const define = body.some(b => b.includes(DEFINE)) ? `\ndefine bool ${DEFINE} = false;\n` : '';
    files.set(`${lang}/collections.lil`, header(`scene/shader-lib/${lang}/collections`) + `\n${importLines.join('')}${define}\n${body.join('\n')}`);
}

// the identifier a collection entry `key` is initialized from: shorthand `key,` or `key: ident`
function collectionRef(src, key) {
    const m = src.match(new RegExp(`^\\s*${key}\\s*(?::\\s*(\\w+)\\s*)?,?\\s*(?://.*)?$`, 'm'));
    if (!m) return null;
    return m[1] ?? key;
}

// manifest for the differential test: output module + name per upstream file/binding
const manifest = {};
for (const [k, c] of byFileBinding) {
    const [file, binding] = k.split('#');
    manifest[`${path.relative(upstreamSrc, file).split(path.sep).join('/')}#${binding}`] = { module: c.module, name: c.name };
}
files.set('manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);

// ---- write or check ----

let stale = 0;
const expected = new Set();
for (const [relPath, content] of files) {
    const p = path.join(outRoot, relPath);
    expected.add(p);
    const current = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    if (current === content) continue;
    stale++;
    if (checkOnly) { console.error(`stale: ${relPath}`); continue; }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
}
if (fs.existsSync(outRoot)) {
    for (const lang of LANGUAGES) {
        const dir = path.join(outRoot, lang);
        if (!fs.existsSync(dir)) continue;
        for (const name of fs.readdirSync(dir)) {
            const p = path.join(dir, name);
            if (!expected.has(p)) {
                stale++;
                if (checkOnly) console.error(`extra: ${path.relative(outRoot, p)}`);
                else fs.rmSync(p);
            }
        }
    }
}

const bytes = chunks.reduce((n, c) => n + c.value.length, 0);
const releaseBytes = chunks.reduce((n, c) => n + c.release.length, 0);
console.log(`${chunks.length} chunks (${bytes} chars, release ${releaseBytes}) in ${modules.size} modules + ${LANGUAGES.length} collections; ${stale} file(s) ${checkOnly ? 'stale' : 'written'}`);
if (checkOnly && stale) process.exit(1);
