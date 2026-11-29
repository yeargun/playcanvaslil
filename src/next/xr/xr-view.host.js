// Upstream RenderView (scene lane, not converted on this branch), the base class of XrView. One copy: the
// upstream module itself. `import extern` cannot back an `extern class` (docs/compiler-issues.md, issue 10), so
// the constructor goes on a global that `extern class PcUpstreamRenderView` in xr-view.lil names. Remove this
// file once the scene lane's native RenderView is on the branch (XrView then extends it directly).
import { RenderView } from '../../../upstream/engine/src/scene/render-view.js';

globalThis.PcUpstreamRenderView = RenderView;
