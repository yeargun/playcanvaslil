// The upstream PlayCanvas sources this lane ports from.
//
// The lane targets the latest stable release (TARGET), which can be ahead of the commit the
// submodule pins on `main`. When it is, the release's `src/` tree is extracted once with
// `git archive` into `.tmp/upstream/<tag>/src` and the lane's tools read from there, so they never
// touch the shared submodule checkout. Override with SHADERLIB_UPSTREAM=<tag>.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TARGET = process.env.SHADERLIB_UPSTREAM ?? 'v2.24.3';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const submodule = path.join(root, 'upstream/engine');

const git = (...args) => execFileSync('git', ['-C', submodule, ...args], { encoding: 'utf8' }).trim();

/** Absolute path of an upstream `src/` directory holding the TARGET release. */
export function upstreamSrc() {
    const want = git('rev-parse', `${TARGET}^{commit}`);
    if (git('rev-parse', 'HEAD') === want) return path.join(submodule, 'src');
    const dir = path.join(root, '.tmp/upstream', TARGET);
    const stamp = path.join(dir, '.commit');
    if (!fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== want) {
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        const tar = execFileSync('git', ['-C', submodule, 'archive', want, 'src'], { maxBuffer: 1 << 30 });
        execFileSync('tar', ['-x', '-C', dir], { input: tar });
        // the sources are ES modules; the archive has no package.json of its own at this level
        fs.writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n');
        fs.writeFileSync(stamp, want);
    }
    return path.join(dir, 'src');
}
