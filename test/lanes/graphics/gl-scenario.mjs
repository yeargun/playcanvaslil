// The scripted frames of the GL call-stream check (gl-stream.check.mjs): a WebGL device on the recording context,
// driven through upstream's public API. Imports go to upstream sources, so a redirected run serves the converted
// files from the lane build. Extend it with more steps; `mark` labels a section of the stream.
import { WebglGraphicsDevice } from '../../../upstream/engine/src/platform/graphics/webgl/webgl-graphics-device.js';
import { VertexFormat } from '../../../upstream/engine/src/platform/graphics/vertex-format.js';
import { VertexBuffer } from '../../../upstream/engine/src/platform/graphics/vertex-buffer.js';
import { IndexBuffer } from '../../../upstream/engine/src/platform/graphics/index-buffer.js';
import { Shader } from '../../../upstream/engine/src/platform/graphics/shader.js';
import { ShaderDefinitionUtils } from '../../../upstream/engine/src/platform/graphics/shader-definition-utils.js';
import { Texture } from '../../../upstream/engine/src/platform/graphics/texture.js';
import { RenderTarget } from '../../../upstream/engine/src/platform/graphics/render-target.js';
import { BlendState } from '../../../upstream/engine/src/platform/graphics/blend-state.js';
import { DepthState } from '../../../upstream/engine/src/platform/graphics/depth-state.js';
import {
    BUFFER_STATIC, CULLFACE_BACK, CULLFACE_NONE, FUNC_LESSEQUAL, INDEXFORMAT_UINT16, MIPMAPFILTER_GAUSSIAN,
    PIXELFORMAT_DEPTH, PIXELFORMAT_RGBA32F, PIXELFORMAT_RGBA8, PRIMITIVE_TRIANGLES, PRIMITIVE_TRISTRIP,
    SEMANTIC_NORMAL, SEMANTIC_POSITION, SEMANTIC_TEXCOORD0, TRANSFORM_FEEDBACK_SEPARATE, TYPE_FLOAT32
} from '../../../upstream/engine/src/platform/graphics/constants.js';

const vertexCode = /* glsl */`
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec2 aUv0;
    uniform mat4 matrix_model;
    uniform vec3 uLights[4];
    uniform float uScale;
    varying vec2 vUv0;
    void main() {
        vUv0 = aUv0 + uLights[1].xy + aNormal.xy;
        gl_Position = matrix_model * vec4(aPosition * uScale, 1.0);
    }
`;

const fragmentCode = /* glsl */`
    uniform ub_mesh_ub { vec4 uBlockColor; };
    uniform OddBlock { float uOdd; };
    uniform vec4 uColor;
    uniform ivec2 uMode;
    uniform bool uFlag;
    uniform sampler2D uTex;
    uniform samplerCube uCube;
    uniform sampler2D uFloatTex;
    uniform sampler2D uMissing;
    varying vec2 vUv0;
    void main() {
        gl_FragColor = uColor * texture2D(uTex, vUv0) + textureCube(uCube, vec3(vUv0, 1.0)) + texture2D(uFloatTex, vUv0) + uBlockColor * uOdd;
    }
`;

const attributes = { aPosition: SEMANTIC_POSITION, aNormal: SEMANTIC_NORMAL, aUv0: SEMANTIC_TEXCOORD0 };

const createShader = (device, name, vs, fs, extra = {}) => new Shader(device, ShaderDefinitionUtils.createDefinition(device, {
    name, attributes, vertexCode: vs, fragmentCode: fs, ...extra
}));

const quad = { type: PRIMITIVE_TRIANGLES, base: 0, count: 6, indexed: true };
const strip = { type: PRIMITIVE_TRISTRIP, base: 0, count: 4, indexed: false };

/**
 * Runs the scenario.
 *
 * @param {object} gl - The recording context.
 * @param {(label: string) => void} mark - Labels the next section of the stream.
 */
export const run = (gl, mark) => {
    const canvas = {
        width: 64, height: 64, clientWidth: 64, clientHeight: 64, style: {},
        addEventListener() {}, removeEventListener() {},
        getContext: () => gl,
        getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, width: 64, height: 64 })
    };

    mark('device');
    const device = new WebglGraphicsDevice(canvas, { antialias: true, depth: true, stencil: true });

    mark('buffers');
    const format = new VertexFormat(device, [
        { semantic: SEMANTIC_POSITION, components: 3, type: TYPE_FLOAT32 },
        { semantic: SEMANTIC_NORMAL, components: 3, type: TYPE_FLOAT32 },
        { semantic: SEMANTIC_TEXCOORD0, components: 2, type: TYPE_FLOAT32 }
    ]);
    const vertices = new Float32Array(4 * 8).map((_, i) => (i % 7) * 0.25 - 0.5);
    const vb = new VertexBuffer(device, format, 4, { usage: BUFFER_STATIC, data: vertices });
    const ib = new IndexBuffer(device, INDEXFORMAT_UINT16, 6, BUFFER_STATIC, new Uint16Array([0, 1, 2, 2, 1, 3]).buffer);

    mark('shaders');
    const shader = createShader(device, 'Main', vertexCode, fragmentCode);
    const vertexIdShader = createShader(device, 'VertexId',
        'attribute vec3 aPosition; void main() { gl_Position = vec4(aPosition, float(gl_VertexID)); }',
        'uniform vec4 uColor; void main() { gl_FragColor = uColor; }');
    const failingShader = createShader(device, 'Failing', vertexCode,
        'uniform vec4 uColor;\nvoid main() {\n    gl_FragColor = uColor * __FAIL__;\n}');
    const unlinkedShader = createShader(device, 'Unlinked', vertexCode,
        'uniform vec4 uColor; void main() { float __LINKFAIL__ = 0.0; gl_FragColor = uColor; }');
    const feedbackShader = createShader(device, 'Feedback',
        'attribute vec3 aPosition; attribute vec3 aNormal; out vec3 out_aPosition; out vec3 out_aNormal; void main() { out_aPosition = aPosition; out_aNormal = aNormal; }',
        'void main() { gl_FragColor = vec4(1.0); }',
        { attributes: { aPosition: SEMANTIC_POSITION, aNormal: SEMANTIC_NORMAL }, useTransformFeedback: true, feedbackVaryingsMode: TRANSFORM_FEEDBACK_SEPARATE });

    mark('textures');
    const tex = new Texture(device, { name: 'Tex', width: 8, height: 8, format: PIXELFORMAT_RGBA8, mipmaps: true, levels: [new Uint8Array(8 * 8 * 4).fill(7)] });
    const cube = new Texture(device, { name: 'Cube', width: 4, height: 4, cubemap: true, format: PIXELFORMAT_RGBA8, mipmaps: false });
    const floatTex = new Texture(device, { name: 'Float', width: 4, height: 4, format: PIXELFORMAT_RGBA32F, mipmaps: false, levels: [new Float32Array(4 * 4 * 4).fill(0.5)] });

    mark('render targets');
    const color = new Texture(device, { name: 'Color', width: 32, height: 16, format: PIXELFORMAT_RGBA8, mipmaps: true, mipmapFilter: MIPMAPFILTER_GAUSSIAN });
    const msaa = new RenderTarget({ name: 'MSAA', colorBuffer: color, depth: true, stencil: false, samples: 4 });
    const mrt0 = new Texture(device, { name: 'Mrt0', width: 16, height: 16, format: PIXELFORMAT_RGBA8, mipmaps: false });
    const mrt1 = new Texture(device, { name: 'Mrt1', width: 16, height: 16, format: PIXELFORMAT_RGBA8, mipmaps: false });
    const mrt = new RenderTarget({ name: 'MRT', colorBuffers: [mrt0, mrt1], depth: true, stencil: true, samples: 4 });
    const depthTex = new Texture(device, { name: 'Depth', width: 16, height: 16, format: PIXELFORMAT_DEPTH, mipmaps: false });
    const depthColor = new Texture(device, { name: 'DepthColor', width: 16, height: 16, format: PIXELFORMAT_RGBA8, mipmaps: false });
    const shared = new RenderTarget({ name: 'SharedDepth', colorBuffer: depthColor, depthBuffer: depthTex, samples: 4 });
    const shared2 = new RenderTarget({ name: 'SharedDepth2', colorBuffer: depthColor, depthBuffer: depthTex, samples: 4 });
    const plain = new RenderTarget({ name: 'Plain', colorBuffer: mrt0, depth: true, stencil: true });

    const scope = device.scope;
    const model = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const drawWith = (target, frame) => {
        device.setRenderTarget(target);
        device.updateBegin();
        device.setViewport(0, 0, 16, 16);
        device.setScissor(0, 0, 16, 16);
        device.setBlendState(BlendState.ALPHABLEND);
        device.setBlendState(BlendState.ALPHABLEND);
        device.setDepthState(new DepthState(FUNC_LESSEQUAL, true));
        device.setDepthState(DepthState.DEFAULT);
        device.setCullMode(frame % 2 ? CULLFACE_NONE : CULLFACE_BACK);
        device.setCullMode(frame % 2 ? CULLFACE_NONE : CULLFACE_BACK);

        scope.resolve('matrix_model').setValue(model);
        scope.resolve('uLights[0]').setValue(new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
        scope.resolve('uScale').setValue(frame === 2 ? 2 : 1);
        scope.resolve('uColor').setValue(new Float32Array([frame, 0.5, 0.25, 1]));
        scope.resolve('uMode').setValue(new Int32Array([1, frame]));
        scope.resolve('uFlag').setValue(frame);
        scope.resolve('uTex').setValue(tex);
        scope.resolve('uCube').setValue(cube);
        scope.resolve('uFloatTex').setValue(floatTex);
        scope.resolve('uMissing').setValue(tex);

        device.setVertexBuffer(vb);
        device.setShader(shader);
        device.draw(quad, ib);
        device.setVertexBuffer(vb);
        device.draw(quad, ib, 2);
        device.setVertexBuffer(vb);
        device.setShader(vertexIdShader);
        device.draw(strip);
        device.setVertexBuffer(vb);
        device.setShader(failingShader);
        device.draw(strip);
        device.setVertexBuffer(vb);
        device.setShader(unlinkedShader);
        device.draw(strip);
        device.updateEnd();
    };

    for (let frame = 0; frame < 3; frame++) {
        mark(`frame ${frame}`);
        device.frameStart();
        drawWith(msaa, frame);
        drawWith(mrt, frame);
        drawWith(shared, frame);
        drawWith(shared2, frame);
        drawWith(plain, frame);
        drawWith(null, frame);
        device.frameEnd();
    }

    mark('explicit resolves');
    msaa.resolve(true, true);
    mrt.resolve(true, true);
    mrt.resolve(false, true);
    shared.resolve(true, false);

    mark('feedback shader');
    device.setShader(feedbackShader);

    mark('mipmaps');
    device.generateMipmaps(color);
    tex.mipmapFilter = MIPMAPFILTER_GAUSSIAN;
    device.generateMipmaps(tex);
    device.generateMipmaps(tex);

    mark('lose context');
    device.loseContext();
    mark('restore context');
    device.restoreContext();
    device.frameStart();
    drawWith(msaa, 3);
    drawWith(mrt, 3);
    device.frameEnd();
    device.generateMipmaps(color);

    mark('destroy');
    for (const resource of [shared, shared2, msaa, mrt, plain]) resource.destroy();
    for (const resource of [tex, cube, floatTex, color, mrt0, mrt1, depthTex, depthColor]) resource.destroy();
    for (const resource of [shader, vertexIdShader, failingShader, unlinkedShader, feedbackShader]) resource.destroy();
    vb.destroy();
    ib.destroy();
    device.destroy();
};
