// Lane build only: publishes the upstream classes this lane extends but does not own, so LilScript `extern class`
// declarations bind the single upstream copy (compiler issue C1: `import extern` cannot back an `extern class`).
import { EventHandler } from '../../../upstream/engine/src/core/event-handler.js';

globalThis.__pcUpstream = { EventHandler };
