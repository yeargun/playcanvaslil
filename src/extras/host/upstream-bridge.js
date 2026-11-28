// The upstream modules this lane uses but nobody has converted yet, bound to their single upstream copy.
// Classes the lane constructs go on a global record (compiler issue C1: `import extern` cannot back an
// `extern class`). Plain values and functions are named exports for `import extern`.
import { URI } from '../../../upstream/engine/src/core/uri.js';

export { platform } from '../../../upstream/engine/src/core/platform.js';
export { path } from '../../../upstream/engine/src/core/path.js';
export { now } from '../../../upstream/engine/src/core/time.js';
export { extend } from '../../../upstream/engine/src/core/core.js';
export { Debug } from '../../../upstream/engine/src/core/debug.js';

globalThis.__pcUpstream = { URI };
