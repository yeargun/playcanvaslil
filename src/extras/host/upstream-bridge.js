// Lane build only. The upstream modules this lane uses but does not own, bound to their single upstream copy.
// Classes the lane extends or constructs go on a global record that `[host.javascript]` maps `extern class`
// declarations to (compiler issue C1: `import extern` cannot back an `extern class`). Plain values and functions
// are named exports for `import extern`.
import { EventHandler } from '../../../upstream/engine/src/core/event-handler.js';
import { Vec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import { Mat4 } from '../../../upstream/engine/src/core/math/mat4.js';
import { URI } from '../../../upstream/engine/src/core/uri.js';

export { math } from '../../../upstream/engine/src/core/math/math.js';
export { platform } from '../../../upstream/engine/src/core/platform.js';
export { path } from '../../../upstream/engine/src/core/path.js';
export { now } from '../../../upstream/engine/src/core/time.js';
export { extend } from '../../../upstream/engine/src/core/core.js';
export { Debug } from '../../../upstream/engine/src/core/debug.js';

globalThis.__pcUpstream = { EventHandler, Vec3, Mat4, URI };
