// A recording WebGL2 context for Node: every method call is appended to a log with its arguments, so the call
// streams of two device implementations driven through the same scenario can be compared exactly.
// GL objects are logged as stable ids (`#Program3`), typed arrays by their contents, uniform locations by their
// program and name. Queries answer plausibly: capabilities from a fixed table, compile and link status from the
// sources (a source naming `__FAIL__` fails to compile, `__LINKFAIL__` fails to link), and the active attributes,
// uniforms and uniform blocks of a program parsed from its GLSL.
// The constants and method names are WebGL2's (from lib.dom.d.ts), so the device sees real enum values.

const CONSTANTS = `
READ_BUFFER=c02 UNPACK_ROW_LENGTH=cf2 UNPACK_SKIP_ROWS=cf3 UNPACK_SKIP_PIXELS=cf4 PACK_ROW_LENGTH=d02
PACK_SKIP_ROWS=d03 PACK_SKIP_PIXELS=d04 COLOR=1800 DEPTH=1801 STENCIL=1802 RED=1903 RGB8=8051 RGB10_A2=8059
TEXTURE_BINDING_3D=806a UNPACK_SKIP_IMAGES=806d UNPACK_IMAGE_HEIGHT=806e TEXTURE_3D=806f TEXTURE_WRAP_R=8072
MAX_3D_TEXTURE_SIZE=8073 UNSIGNED_INT_2_10_10_10_REV=8368 MAX_ELEMENTS_VERTICES=80e8 MAX_ELEMENTS_INDICES=80e9
TEXTURE_MIN_LOD=813a TEXTURE_MAX_LOD=813b TEXTURE_BASE_LEVEL=813c TEXTURE_MAX_LEVEL=813d MIN=8007 MAX=8008
DEPTH_COMPONENT24=81a6 MAX_TEXTURE_LOD_BIAS=84fd TEXTURE_COMPARE_MODE=884c TEXTURE_COMPARE_FUNC=884d
CURRENT_QUERY=8865 QUERY_RESULT=8866 QUERY_RESULT_AVAILABLE=8867 STREAM_READ=88e1 STREAM_COPY=88e2 STATIC_READ=88e5
STATIC_COPY=88e6 DYNAMIC_READ=88e9 DYNAMIC_COPY=88ea MAX_DRAW_BUFFERS=8824 DRAW_BUFFER0=8825 DRAW_BUFFER1=8826
DRAW_BUFFER2=8827 DRAW_BUFFER3=8828 DRAW_BUFFER4=8829 DRAW_BUFFER5=882a DRAW_BUFFER6=882b DRAW_BUFFER7=882c
DRAW_BUFFER8=882d DRAW_BUFFER9=882e DRAW_BUFFER10=882f DRAW_BUFFER11=8830 DRAW_BUFFER12=8831 DRAW_BUFFER13=8832
DRAW_BUFFER14=8833 DRAW_BUFFER15=8834 MAX_FRAGMENT_UNIFORM_COMPONENTS=8b49 MAX_VERTEX_UNIFORM_COMPONENTS=8b4a
SAMPLER_3D=8b5f SAMPLER_2D_SHADOW=8b62 FRAGMENT_SHADER_DERIVATIVE_HINT=8b8b PIXEL_PACK_BUFFER=88eb
PIXEL_UNPACK_BUFFER=88ec PIXEL_PACK_BUFFER_BINDING=88ed PIXEL_UNPACK_BUFFER_BINDING=88ef SRGB=8c40 SRGB8=8c41
SRGB8_ALPHA8=8c43 COMPARE_REF_TO_TEXTURE=884e RGBA32F=8814 RGB32F=8815 RGBA16F=881a RGB16F=881b
VERTEX_ATTRIB_ARRAY_INTEGER=88fd MAX_ARRAY_TEXTURE_LAYERS=88ff MIN_PROGRAM_TEXEL_OFFSET=8904
MAX_PROGRAM_TEXEL_OFFSET=8905 MAX_VARYING_COMPONENTS=8b4b TEXTURE_2D_ARRAY=8c1a TEXTURE_BINDING_2D_ARRAY=8c1d
R11F_G11F_B10F=8c3a UNSIGNED_INT_10F_11F_11F_REV=8c3b RGB9_E5=8c3d UNSIGNED_INT_5_9_9_9_REV=8c3e
TRANSFORM_FEEDBACK_BUFFER_MODE=8c7f MAX_TRANSFORM_FEEDBACK_SEPARATE_COMPONENTS=8c80
TRANSFORM_FEEDBACK_VARYINGS=8c83 TRANSFORM_FEEDBACK_BUFFER_START=8c84 TRANSFORM_FEEDBACK_BUFFER_SIZE=8c85
TRANSFORM_FEEDBACK_PRIMITIVES_WRITTEN=8c88 RASTERIZER_DISCARD=8c89
MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS=8c8a MAX_TRANSFORM_FEEDBACK_SEPARATE_ATTRIBS=8c8b
INTERLEAVED_ATTRIBS=8c8c SEPARATE_ATTRIBS=8c8d TRANSFORM_FEEDBACK_BUFFER=8c8e
TRANSFORM_FEEDBACK_BUFFER_BINDING=8c8f RGBA32UI=8d70 RGB32UI=8d71 RGBA16UI=8d76 RGB16UI=8d77 RGBA8UI=8d7c
RGB8UI=8d7d RGBA32I=8d82 RGB32I=8d83 RGBA16I=8d88 RGB16I=8d89 RGBA8I=8d8e RGB8I=8d8f RED_INTEGER=8d94
RGB_INTEGER=8d98 RGBA_INTEGER=8d99 SAMPLER_2D_ARRAY=8dc1 SAMPLER_2D_ARRAY_SHADOW=8dc4 SAMPLER_CUBE_SHADOW=8dc5
UNSIGNED_INT_VEC2=8dc6 UNSIGNED_INT_VEC3=8dc7 UNSIGNED_INT_VEC4=8dc8 INT_SAMPLER_2D=8dca INT_SAMPLER_3D=8dcb
INT_SAMPLER_CUBE=8dcc INT_SAMPLER_2D_ARRAY=8dcf UNSIGNED_INT_SAMPLER_2D=8dd2 UNSIGNED_INT_SAMPLER_3D=8dd3
UNSIGNED_INT_SAMPLER_CUBE=8dd4 UNSIGNED_INT_SAMPLER_2D_ARRAY=8dd7 DEPTH_COMPONENT32F=8cac DEPTH32F_STENCIL8=8cad
FLOAT_32_UNSIGNED_INT_24_8_REV=8dad FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING=8210
FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE=8211 FRAMEBUFFER_ATTACHMENT_RED_SIZE=8212
FRAMEBUFFER_ATTACHMENT_GREEN_SIZE=8213 FRAMEBUFFER_ATTACHMENT_BLUE_SIZE=8214 FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE=8215
FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE=8216 FRAMEBUFFER_ATTACHMENT_STENCIL_SIZE=8217 FRAMEBUFFER_DEFAULT=8218
UNSIGNED_INT_24_8=84fa DEPTH24_STENCIL8=88f0 UNSIGNED_NORMALIZED=8c17 DRAW_FRAMEBUFFER_BINDING=8ca6
READ_FRAMEBUFFER=8ca8 DRAW_FRAMEBUFFER=8ca9 READ_FRAMEBUFFER_BINDING=8caa RENDERBUFFER_SAMPLES=8cab
FRAMEBUFFER_ATTACHMENT_TEXTURE_LAYER=8cd4 MAX_COLOR_ATTACHMENTS=8cdf COLOR_ATTACHMENT1=8ce1 COLOR_ATTACHMENT2=8ce2
COLOR_ATTACHMENT3=8ce3 COLOR_ATTACHMENT4=8ce4 COLOR_ATTACHMENT5=8ce5 COLOR_ATTACHMENT6=8ce6 COLOR_ATTACHMENT7=8ce7
COLOR_ATTACHMENT8=8ce8 COLOR_ATTACHMENT9=8ce9 COLOR_ATTACHMENT10=8cea COLOR_ATTACHMENT11=8ceb
COLOR_ATTACHMENT12=8cec COLOR_ATTACHMENT13=8ced COLOR_ATTACHMENT14=8cee COLOR_ATTACHMENT15=8cef
FRAMEBUFFER_INCOMPLETE_MULTISAMPLE=8d56 MAX_SAMPLES=8d57 HALF_FLOAT=140b RG=8227 RG_INTEGER=8228 R8=8229 RG8=822b
R16F=822d R32F=822e RG16F=822f RG32F=8230 R8I=8231 R8UI=8232 R16I=8233 R16UI=8234 R32I=8235 R32UI=8236 RG8I=8237
RG8UI=8238 RG16I=8239 RG16UI=823a RG32I=823b RG32UI=823c VERTEX_ARRAY_BINDING=85b5 R8_SNORM=8f94 RG8_SNORM=8f95
RGB8_SNORM=8f96 RGBA8_SNORM=8f97 SIGNED_NORMALIZED=8f9c COPY_READ_BUFFER=8f36 COPY_WRITE_BUFFER=8f37
COPY_READ_BUFFER_BINDING=8f36 COPY_WRITE_BUFFER_BINDING=8f37 UNIFORM_BUFFER=8a11 UNIFORM_BUFFER_BINDING=8a28
UNIFORM_BUFFER_START=8a29 UNIFORM_BUFFER_SIZE=8a2a MAX_VERTEX_UNIFORM_BLOCKS=8a2b MAX_FRAGMENT_UNIFORM_BLOCKS=8a2d
MAX_COMBINED_UNIFORM_BLOCKS=8a2e MAX_UNIFORM_BUFFER_BINDINGS=8a2f MAX_UNIFORM_BLOCK_SIZE=8a30
MAX_COMBINED_VERTEX_UNIFORM_COMPONENTS=8a31 MAX_COMBINED_FRAGMENT_UNIFORM_COMPONENTS=8a33
UNIFORM_BUFFER_OFFSET_ALIGNMENT=8a34 ACTIVE_UNIFORM_BLOCKS=8a36 UNIFORM_TYPE=8a37 UNIFORM_SIZE=8a38
UNIFORM_BLOCK_INDEX=8a3a UNIFORM_OFFSET=8a3b UNIFORM_ARRAY_STRIDE=8a3c UNIFORM_MATRIX_STRIDE=8a3d
UNIFORM_IS_ROW_MAJOR=8a3e UNIFORM_BLOCK_BINDING=8a3f UNIFORM_BLOCK_DATA_SIZE=8a40
UNIFORM_BLOCK_ACTIVE_UNIFORMS=8a42 UNIFORM_BLOCK_ACTIVE_UNIFORM_INDICES=8a43
UNIFORM_BLOCK_REFERENCED_BY_VERTEX_SHADER=8a44 UNIFORM_BLOCK_REFERENCED_BY_FRAGMENT_SHADER=8a46
INVALID_INDEX=ffffffff MAX_VERTEX_OUTPUT_COMPONENTS=9122 MAX_FRAGMENT_INPUT_COMPONENTS=9125
MAX_SERVER_WAIT_TIMEOUT=9111 OBJECT_TYPE=9112 SYNC_CONDITION=9113 SYNC_STATUS=9114 SYNC_FLAGS=9115 SYNC_FENCE=9116
SYNC_GPU_COMMANDS_COMPLETE=9117 UNSIGNALED=9118 SIGNALED=9119 ALREADY_SIGNALED=911a TIMEOUT_EXPIRED=911b
CONDITION_SATISFIED=911c WAIT_FAILED=911d SYNC_FLUSH_COMMANDS_BIT=1 VERTEX_ATTRIB_ARRAY_DIVISOR=88fe
ANY_SAMPLES_PASSED=8c2f ANY_SAMPLES_PASSED_CONSERVATIVE=8d6a SAMPLER_BINDING=8919 RGB10_A2UI=906f
INT_2_10_10_10_REV=8d9f TRANSFORM_FEEDBACK=8e22 TRANSFORM_FEEDBACK_PAUSED=8e23 TRANSFORM_FEEDBACK_ACTIVE=8e24
TRANSFORM_FEEDBACK_BINDING=8e25 TEXTURE_IMMUTABLE_FORMAT=912f MAX_ELEMENT_INDEX=8d6b TEXTURE_IMMUTABLE_LEVELS=82df
MAX_CLIENT_WAIT_TIMEOUT_WEBGL=9247 DEPTH_BUFFER_BIT=100 STENCIL_BUFFER_BIT=400 COLOR_BUFFER_BIT=4000 POINTS=0
LINES=1 LINE_LOOP=2 LINE_STRIP=3 TRIANGLES=4 TRIANGLE_STRIP=5 TRIANGLE_FAN=6 ZERO=0 ONE=1 SRC_COLOR=300
ONE_MINUS_SRC_COLOR=301 SRC_ALPHA=302 ONE_MINUS_SRC_ALPHA=303 DST_ALPHA=304 ONE_MINUS_DST_ALPHA=305 DST_COLOR=306
ONE_MINUS_DST_COLOR=307 SRC_ALPHA_SATURATE=308 FUNC_ADD=8006 BLEND_EQUATION=8009 BLEND_EQUATION_RGB=8009
BLEND_EQUATION_ALPHA=883d FUNC_SUBTRACT=800a FUNC_REVERSE_SUBTRACT=800b BLEND_DST_RGB=80c8 BLEND_SRC_RGB=80c9
BLEND_DST_ALPHA=80ca BLEND_SRC_ALPHA=80cb CONSTANT_COLOR=8001 ONE_MINUS_CONSTANT_COLOR=8002 CONSTANT_ALPHA=8003
ONE_MINUS_CONSTANT_ALPHA=8004 BLEND_COLOR=8005 ARRAY_BUFFER=8892 ELEMENT_ARRAY_BUFFER=8893
ARRAY_BUFFER_BINDING=8894 ELEMENT_ARRAY_BUFFER_BINDING=8895 STREAM_DRAW=88e0 STATIC_DRAW=88e4 DYNAMIC_DRAW=88e8
BUFFER_SIZE=8764 BUFFER_USAGE=8765 CURRENT_VERTEX_ATTRIB=8626 FRONT=404 BACK=405 FRONT_AND_BACK=408 CULL_FACE=b44
BLEND=be2 DITHER=bd0 STENCIL_TEST=b90 DEPTH_TEST=b71 SCISSOR_TEST=c11 POLYGON_OFFSET_FILL=8037
SAMPLE_ALPHA_TO_COVERAGE=809e SAMPLE_COVERAGE=80a0 NO_ERROR=0 INVALID_ENUM=500 INVALID_VALUE=501
INVALID_OPERATION=502 OUT_OF_MEMORY=505 CW=900 CCW=901 LINE_WIDTH=b21 ALIASED_POINT_SIZE_RANGE=846d
ALIASED_LINE_WIDTH_RANGE=846e CULL_FACE_MODE=b45 FRONT_FACE=b46 DEPTH_RANGE=b70 DEPTH_WRITEMASK=b72
DEPTH_CLEAR_VALUE=b73 DEPTH_FUNC=b74 STENCIL_CLEAR_VALUE=b91 STENCIL_FUNC=b92 STENCIL_FAIL=b94
STENCIL_PASS_DEPTH_FAIL=b95 STENCIL_PASS_DEPTH_PASS=b96 STENCIL_REF=b97 STENCIL_VALUE_MASK=b93
STENCIL_WRITEMASK=b98 STENCIL_BACK_FUNC=8800 STENCIL_BACK_FAIL=8801 STENCIL_BACK_PASS_DEPTH_FAIL=8802
STENCIL_BACK_PASS_DEPTH_PASS=8803 STENCIL_BACK_REF=8ca3 STENCIL_BACK_VALUE_MASK=8ca4 STENCIL_BACK_WRITEMASK=8ca5
VIEWPORT=ba2 SCISSOR_BOX=c10 COLOR_CLEAR_VALUE=c22 COLOR_WRITEMASK=c23 UNPACK_ALIGNMENT=cf5 PACK_ALIGNMENT=d05
MAX_TEXTURE_SIZE=d33 MAX_VIEWPORT_DIMS=d3a SUBPIXEL_BITS=d50 RED_BITS=d52 GREEN_BITS=d53 BLUE_BITS=d54
ALPHA_BITS=d55 DEPTH_BITS=d56 STENCIL_BITS=d57 POLYGON_OFFSET_UNITS=2a00 POLYGON_OFFSET_FACTOR=8038
TEXTURE_BINDING_2D=8069 SAMPLE_BUFFERS=80a8 SAMPLES=80a9 SAMPLE_COVERAGE_VALUE=80aa SAMPLE_COVERAGE_INVERT=80ab
COMPRESSED_TEXTURE_FORMATS=86a3 DONT_CARE=1100 FASTEST=1101 NICEST=1102 GENERATE_MIPMAP_HINT=8192 BYTE=1400
UNSIGNED_BYTE=1401 SHORT=1402 UNSIGNED_SHORT=1403 INT=1404 UNSIGNED_INT=1405 FLOAT=1406 DEPTH_COMPONENT=1902
ALPHA=1906 RGB=1907 RGBA=1908 LUMINANCE=1909 LUMINANCE_ALPHA=190a UNSIGNED_SHORT_4_4_4_4=8033
UNSIGNED_SHORT_5_5_5_1=8034 UNSIGNED_SHORT_5_6_5=8363 FRAGMENT_SHADER=8b30 VERTEX_SHADER=8b31
MAX_VERTEX_ATTRIBS=8869 MAX_VERTEX_UNIFORM_VECTORS=8dfb MAX_VARYING_VECTORS=8dfc
MAX_COMBINED_TEXTURE_IMAGE_UNITS=8b4d MAX_VERTEX_TEXTURE_IMAGE_UNITS=8b4c MAX_TEXTURE_IMAGE_UNITS=8872
MAX_FRAGMENT_UNIFORM_VECTORS=8dfd SHADER_TYPE=8b4f DELETE_STATUS=8b80 LINK_STATUS=8b82 VALIDATE_STATUS=8b83
ATTACHED_SHADERS=8b85 ACTIVE_UNIFORMS=8b86 ACTIVE_ATTRIBUTES=8b89 SHADING_LANGUAGE_VERSION=8b8c
CURRENT_PROGRAM=8b8d NEVER=200 LESS=201 EQUAL=202 LEQUAL=203 GREATER=204 NOTEQUAL=205 GEQUAL=206 ALWAYS=207
KEEP=1e00 REPLACE=1e01 INCR=1e02 DECR=1e03 INVERT=150a INCR_WRAP=8507 DECR_WRAP=8508 VENDOR=1f00 RENDERER=1f01
VERSION=1f02 NEAREST=2600 LINEAR=2601 NEAREST_MIPMAP_NEAREST=2700 LINEAR_MIPMAP_NEAREST=2701
NEAREST_MIPMAP_LINEAR=2702 LINEAR_MIPMAP_LINEAR=2703 TEXTURE_MAG_FILTER=2800 TEXTURE_MIN_FILTER=2801
TEXTURE_WRAP_S=2802 TEXTURE_WRAP_T=2803 TEXTURE_2D=de1 TEXTURE=1702 TEXTURE_CUBE_MAP=8513
TEXTURE_BINDING_CUBE_MAP=8514 TEXTURE_CUBE_MAP_POSITIVE_X=8515 TEXTURE_CUBE_MAP_NEGATIVE_X=8516
TEXTURE_CUBE_MAP_POSITIVE_Y=8517 TEXTURE_CUBE_MAP_NEGATIVE_Y=8518 TEXTURE_CUBE_MAP_POSITIVE_Z=8519
TEXTURE_CUBE_MAP_NEGATIVE_Z=851a MAX_CUBE_MAP_TEXTURE_SIZE=851c TEXTURE0=84c0 TEXTURE1=84c1 TEXTURE2=84c2
TEXTURE3=84c3 TEXTURE4=84c4 TEXTURE5=84c5 TEXTURE6=84c6 TEXTURE7=84c7 TEXTURE8=84c8 TEXTURE9=84c9 TEXTURE10=84ca
TEXTURE11=84cb TEXTURE12=84cc TEXTURE13=84cd TEXTURE14=84ce TEXTURE15=84cf TEXTURE16=84d0 TEXTURE17=84d1
TEXTURE18=84d2 TEXTURE19=84d3 TEXTURE20=84d4 TEXTURE21=84d5 TEXTURE22=84d6 TEXTURE23=84d7 TEXTURE24=84d8
TEXTURE25=84d9 TEXTURE26=84da TEXTURE27=84db TEXTURE28=84dc TEXTURE29=84dd TEXTURE30=84de TEXTURE31=84df
ACTIVE_TEXTURE=84e0 REPEAT=2901 CLAMP_TO_EDGE=812f MIRRORED_REPEAT=8370 FLOAT_VEC2=8b50 FLOAT_VEC3=8b51
FLOAT_VEC4=8b52 INT_VEC2=8b53 INT_VEC3=8b54 INT_VEC4=8b55 BOOL=8b56 BOOL_VEC2=8b57 BOOL_VEC3=8b58 BOOL_VEC4=8b59
FLOAT_MAT2=8b5a FLOAT_MAT3=8b5b FLOAT_MAT4=8b5c SAMPLER_2D=8b5e SAMPLER_CUBE=8b60 VERTEX_ATTRIB_ARRAY_ENABLED=8622
VERTEX_ATTRIB_ARRAY_SIZE=8623 VERTEX_ATTRIB_ARRAY_STRIDE=8624 VERTEX_ATTRIB_ARRAY_TYPE=8625
VERTEX_ATTRIB_ARRAY_NORMALIZED=886a VERTEX_ATTRIB_ARRAY_POINTER=8645 VERTEX_ATTRIB_ARRAY_BUFFER_BINDING=889f
IMPLEMENTATION_COLOR_READ_TYPE=8b9a IMPLEMENTATION_COLOR_READ_FORMAT=8b9b COMPILE_STATUS=8b81 LOW_FLOAT=8df0
MEDIUM_FLOAT=8df1 HIGH_FLOAT=8df2 LOW_INT=8df3 MEDIUM_INT=8df4 HIGH_INT=8df5 FRAMEBUFFER=8d40 RENDERBUFFER=8d41
RGBA4=8056 RGB5_A1=8057 RGBA8=8058 RGB565=8d62 DEPTH_COMPONENT16=81a5 STENCIL_INDEX8=8d48 DEPTH_STENCIL=84f9
RENDERBUFFER_WIDTH=8d42 RENDERBUFFER_HEIGHT=8d43 RENDERBUFFER_INTERNAL_FORMAT=8d44 RENDERBUFFER_RED_SIZE=8d50
RENDERBUFFER_GREEN_SIZE=8d51 RENDERBUFFER_BLUE_SIZE=8d52 RENDERBUFFER_ALPHA_SIZE=8d53 RENDERBUFFER_DEPTH_SIZE=8d54
RENDERBUFFER_STENCIL_SIZE=8d55 FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE=8cd0 FRAMEBUFFER_ATTACHMENT_OBJECT_NAME=8cd1
FRAMEBUFFER_ATTACHMENT_TEXTURE_LEVEL=8cd2 FRAMEBUFFER_ATTACHMENT_TEXTURE_CUBE_MAP_FACE=8cd3 COLOR_ATTACHMENT0=8ce0
DEPTH_ATTACHMENT=8d00 STENCIL_ATTACHMENT=8d20 DEPTH_STENCIL_ATTACHMENT=821a NONE=0 FRAMEBUFFER_COMPLETE=8cd5
FRAMEBUFFER_INCOMPLETE_ATTACHMENT=8cd6 FRAMEBUFFER_INCOMPLETE_MISSING_ATTACHMENT=8cd7
FRAMEBUFFER_INCOMPLETE_DIMENSIONS=8cd9 FRAMEBUFFER_UNSUPPORTED=8cdd FRAMEBUFFER_BINDING=8ca6
RENDERBUFFER_BINDING=8ca7 MAX_RENDERBUFFER_SIZE=84e8 INVALID_FRAMEBUFFER_OPERATION=506 UNPACK_FLIP_Y_WEBGL=9240
UNPACK_PREMULTIPLY_ALPHA_WEBGL=9241 CONTEXT_LOST_WEBGL=9242 UNPACK_COLORSPACE_CONVERSION_WEBGL=9243
BROWSER_DEFAULT_WEBGL=9244`;

const METHODS = `
activeTexture attachShader beginQuery beginTransformFeedback bindAttribLocation bindBuffer bindBufferBase
bindBufferRange bindFramebuffer bindRenderbuffer bindSampler bindTexture bindTransformFeedback bindVertexArray
blendColor blendEquation blendEquationSeparate blendFunc blendFuncSeparate blitFramebuffer bufferData bufferSubData
checkFramebufferStatus clear clearBufferfi clearBufferfv clearBufferiv clearBufferuiv clearColor clearDepth
clearStencil clientWaitSync colorMask compileShader compressedTexImage2D compressedTexImage3D
compressedTexSubImage2D compressedTexSubImage3D copyBufferSubData copyTexImage2D copyTexSubImage2D
copyTexSubImage3D createBuffer createFramebuffer createProgram createQuery createRenderbuffer createSampler
createShader createTexture createTransformFeedback createVertexArray cullFace deleteBuffer deleteFramebuffer
deleteProgram deleteQuery deleteRenderbuffer deleteSampler deleteShader deleteSync deleteTexture
deleteTransformFeedback deleteVertexArray depthFunc depthMask depthRange detachShader disable
disableVertexAttribArray drawArrays drawArraysInstanced drawBuffers drawElements drawElementsInstanced
drawRangeElements enable enableVertexAttribArray endQuery endTransformFeedback fenceSync finish flush
framebufferRenderbuffer framebufferTexture2D framebufferTextureLayer frontFace generateMipmap getActiveAttrib
getActiveUniform getActiveUniformBlockName getActiveUniformBlockParameter getActiveUniforms getAttachedShaders
getAttribLocation getBufferParameter getBufferSubData getContextAttributes getError getExtension
getFragDataLocation getFramebufferAttachmentParameter getIndexedParameter getInternalformatParameter getParameter
getProgramInfoLog getProgramParameter getQuery getQueryParameter getRenderbufferParameter getSamplerParameter
getShaderInfoLog getShaderParameter getShaderPrecisionFormat getShaderSource getSupportedExtensions
getSyncParameter getTexParameter getTransformFeedbackVarying getUniform getUniformBlockIndex getUniformIndices
getUniformLocation getVertexAttrib getVertexAttribOffset hint invalidateFramebuffer invalidateSubFramebuffer
isBuffer isContextLost isEnabled isFramebuffer isProgram isQuery isRenderbuffer isSampler isShader isSync isTexture
isTransformFeedback isVertexArray lineWidth linkProgram pauseTransformFeedback pixelStorei polygonOffset readBuffer
readPixels renderbufferStorage renderbufferStorageMultisample resumeTransformFeedback sampleCoverage
samplerParameterf samplerParameteri scissor shaderSource stencilFunc stencilFuncSeparate stencilMask
stencilMaskSeparate stencilOp stencilOpSeparate texImage2D texImage3D texParameterf texParameteri texStorage2D
texStorage3D texSubImage2D texSubImage3D transformFeedbackVaryings uniform1f uniform1fv uniform1i uniform1iv
uniform1ui uniform1uiv uniform2f uniform2fv uniform2i uniform2iv uniform2ui uniform2uiv uniform3f uniform3fv
uniform3i uniform3iv uniform3ui uniform3uiv uniform4f uniform4fv uniform4i uniform4iv uniform4ui uniform4uiv
uniformBlockBinding uniformMatrix2fv uniformMatrix2x3fv uniformMatrix2x4fv uniformMatrix3fv uniformMatrix3x2fv
uniformMatrix3x4fv uniformMatrix4fv uniformMatrix4x2fv uniformMatrix4x3fv useProgram validateProgram vertexAttrib1f
vertexAttrib1fv vertexAttrib2f vertexAttrib2fv vertexAttrib3f vertexAttrib3fv vertexAttrib4f vertexAttrib4fv
vertexAttribDivisor vertexAttribI4i vertexAttribI4iv vertexAttribI4ui vertexAttribI4uiv vertexAttribIPointer
vertexAttribPointer viewport waitSync`;

export const GL = Object.fromEntries(CONSTANTS.trim().split(/\s+/).map((entry) => {
    const [name, hex] = entry.split('=');
    return [name, parseInt(hex, 16)];
}));
const methodNames = METHODS.trim().split(/\s+/);

const COMPLETION_STATUS_KHR = 0x91B1;

// extension objects: their constants, and the methods recorded as `<extension>.<method>`
const EXTENSIONS = {
    EXT_color_buffer_float: {},
    EXT_color_buffer_half_float: {},
    EXT_float_blend: {},
    OES_texture_float_linear: {},
    EXT_texture_filter_anisotropic: { TEXTURE_MAX_ANISOTROPY_EXT: 0x84FE, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84FF },
    KHR_parallel_shader_compile: { COMPLETION_STATUS_KHR },
    WEBGL_debug_renderer_info: { UNMASKED_VENDOR_WEBGL: 0x9245, UNMASKED_RENDERER_WEBGL: 0x9246 }
};

const PARAMETERS = new Map([
    [GL.MAX_TEXTURE_SIZE, 4096], [GL.MAX_CUBE_MAP_TEXTURE_SIZE, 4096], [GL.MAX_RENDERBUFFER_SIZE, 4096],
    [GL.MAX_TEXTURE_IMAGE_UNITS, 16], [GL.MAX_COMBINED_TEXTURE_IMAGE_UNITS, 32], [GL.MAX_VERTEX_TEXTURE_IMAGE_UNITS, 16],
    [GL.MAX_VERTEX_UNIFORM_VECTORS, 1024], [GL.MAX_FRAGMENT_UNIFORM_VECTORS, 1024], [GL.MAX_COLOR_ATTACHMENTS, 8],
    [GL.MAX_DRAW_BUFFERS, 8], [GL.MAX_3D_TEXTURE_SIZE, 2048], [GL.MAX_SAMPLES, 4], [GL.MAX_VERTEX_ATTRIBS, 16],
    [GL.MAX_UNIFORM_BLOCK_SIZE, 65536], [GL.UNIFORM_BUFFER_OFFSET_ALIGNMENT, 256], [GL.ALPHA_BITS, 8],
    [GL.VERSION, 'WebGL 2.0 (recorder)'], [GL.SHADING_LANGUAGE_VERSION, 'WebGL GLSL ES 3.00 (recorder)'],
    [GL.VENDOR, 'Recorder'], [GL.RENDERER, 'Recorder'],
    [0x84FF, 16], [0x9245, 'Recorder Vendor'], [0x9246, 'Recorder Renderer']
]);

const GLSL_TYPES = {
    float: GL.FLOAT, vec2: GL.FLOAT_VEC2, vec3: GL.FLOAT_VEC3, vec4: GL.FLOAT_VEC4,
    int: GL.INT, ivec2: GL.INT_VEC2, ivec3: GL.INT_VEC3, ivec4: GL.INT_VEC4,
    uint: GL.UNSIGNED_INT, uvec2: GL.UNSIGNED_INT_VEC2, uvec3: GL.UNSIGNED_INT_VEC3, uvec4: GL.UNSIGNED_INT_VEC4,
    bool: GL.BOOL, bvec2: GL.BOOL_VEC2, bvec3: GL.BOOL_VEC3, bvec4: GL.BOOL_VEC4,
    mat2: GL.FLOAT_MAT2, mat3: GL.FLOAT_MAT3, mat4: GL.FLOAT_MAT4,
    sampler2D: GL.SAMPLER_2D, samplerCube: GL.SAMPLER_CUBE, sampler3D: GL.SAMPLER_3D,
    sampler2DArray: GL.SAMPLER_2D_ARRAY, sampler2DShadow: GL.SAMPLER_2D_SHADOW, samplerCubeShadow: GL.SAMPLER_CUBE_SHADOW,
    isampler2D: GL.INT_SAMPLER_2D, usampler2D: GL.UNSIGNED_INT_SAMPLER_2D, isampler3D: GL.INT_SAMPLER_3D,
    usampler3D: GL.UNSIGNED_INT_SAMPLER_3D, isampler2DArray: GL.INT_SAMPLER_2D_ARRAY,
    usampler2DArray: GL.UNSIGNED_INT_SAMPLER_2D_ARRAY, isamplerCube: GL.INT_SAMPLER_CUBE,
    usamplerCube: GL.UNSIGNED_INT_SAMPLER_CUBE
};

class GlObject {
    constructor(kind, id) {
        this.kind = kind;
        this.id = id;
    }
}

class UniformLocation {
    constructor(program, name) {
        this.program = program;
        this.name = name;
    }
}

// A loggable rendering of a value: exact for numbers (-0 and NaN included), strings and typed arrays.
export const describe = (value, depth = 0) => {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    switch (typeof value) {
        case 'number': return Object.is(value, -0) ? '-0' : String(value);
        case 'boolean': return String(value);
        case 'string': return JSON.stringify(value);
        case 'function': return 'fn';
    }
    if (value instanceof GlObject) return `#${value.kind}${value.id}`;
    if (value instanceof UniformLocation) return `@${describe(value.program)}:${value.name}`;
    if (ArrayBuffer.isView(value)) return `${value.constructor.name}[${Array.from(value, v => describe(v)).join(',')}]`;
    if (value instanceof ArrayBuffer) return `ArrayBuffer(${value.byteLength})`;
    if (depth > 2) return `<${value.constructor?.name ?? 'object'}>`;
    if (Array.isArray(value)) return `[${value.map(v => describe(v, depth + 1)).join(',')}]`;
    if (value.constructor === Object || value.constructor === undefined) {
        return `{${Object.keys(value).map(k => `${k}:${describe(value[k], depth + 1)}`).join(',')}}`;
    }
    return `<${value.constructor.name}>`;
};

const stripComments = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

// The active inputs of a program, as a driver reports them, parsed from its two stages.
const reflect = (vsource, fsource) => {
    const vs = stripComments(vsource);
    const both = `${vs}\n${stripComments(fsource)}`;
    const attributes = [];
    for (const m of vs.matchAll(/^\s*(?:layout\s*\([^)]*\)\s*)?(?:in|attribute)\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)\s*;/gm)) {
        attributes.push({ name: m[2], type: GLSL_TYPES[m[1]] ?? GL.FLOAT, size: 1 });
    }
    // built-ins some drivers report as active attributes
    if (/\bgl_VertexID\b/.test(vs)) attributes.push({ name: 'gl_VertexID', type: GL.INT, size: 1 });

    const uniforms = [];
    const seen = new Set();
    const add = (name, type, size, inBlock) => {
        if (seen.has(name)) return;
        seen.add(name);
        uniforms.push({ name, type, size, inBlock });
    };
    const blocks = [];
    const declaration = /uniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)\s*(?:\[\s*(\w+)\s*\])?\s*;/g;
    const withoutBlocks = both.replace(/(?:layout\s*\([^)]*\)\s*)?uniform\s+(\w+)\s*\{([^}]*)\}\s*\w*\s*;/g, (all, block, body) => {
        if (!blocks.includes(block)) blocks.push(block);
        for (const m of body.matchAll(/(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)\s*(?:\[\s*(\w+)\s*\])?\s*;/g)) {
            add(m[3] ? `${m[2]}[0]` : m[2], GLSL_TYPES[m[1]] ?? GL.FLOAT, m[3] ? Number(m[3]) || 1 : 1, true);
        }
        return '';
    });
    for (const m of withoutBlocks.matchAll(declaration)) {
        add(m[3] ? `${m[2]}[0]` : m[2], GLSL_TYPES[m[1]] ?? GL.FLOAT, m[3] ? Number(m[3]) || 1 : 1, false);
    }
    return { attributes, uniforms, blocks };
};

const failLine = (src, marker) => {
    const lines = src.split('\n');
    const index = lines.findIndex(line => line.includes(marker));
    return index < 0 ? 0 : index + 1;
};

/**
 * Creates a recording WebGL2 context.
 *
 * @param {object} [options] - Options.
 * @param {string[]} [options.extensions] - The supported extensions (default: the ones in EXTENSIONS).
 * @returns {{gl: object, log: string[]}} The context and its call log.
 */
export const createRecordingContext = (options = {}) => {
    const log = [];
    const counters = new Map();
    const create = (kind) => {
        const id = (counters.get(kind) ?? 0) + 1;
        counters.set(kind, id);
        return new GlObject(kind, id);
    };
    const shaders = new Map();
    const programs = new Map();
    const extensions = options.extensions ?? Object.keys(EXTENSIONS);

    // answers of the queries; every other method returns undefined
    const answers = {
        createBuffer: () => create('Buffer'),
        createFramebuffer: () => create('Framebuffer'),
        createProgram: () => {
            const program = create('Program');
            programs.set(program, { shaders: [], locations: new Map(), linked: null });
            return program;
        },
        createQuery: () => create('Query'),
        createRenderbuffer: () => create('Renderbuffer'),
        createSampler: () => create('Sampler'),
        createShader: (type) => {
            const shader = create('Shader');
            shaders.set(shader, { type, source: '' });
            return shader;
        },
        createTexture: () => create('Texture'),
        createTransformFeedback: () => create('TransformFeedback'),
        createVertexArray: () => create('VertexArray'),
        fenceSync: () => create('Sync'),
        shaderSource: (shader, source) => { shaders.get(shader).source = source; },
        attachShader: (program, shader) => { programs.get(program).shaders.push(shader); },
        bindAttribLocation: (program, index, name) => { programs.get(program).locations.set(name, index); },
        linkProgram: (program) => {
            const p = programs.get(program);
            const sources = p.shaders.map(s => shaders.get(s));
            const vs = sources.find(s => s.type === GL.VERTEX_SHADER)?.source ?? '';
            const fs = sources.find(s => s.type === GL.FRAGMENT_SHADER)?.source ?? '';
            const failed = `${vs}${fs}`.includes('__FAIL__') || `${vs}${fs}`.includes('__LINKFAIL__');
            p.linked = { ok: !failed, ...reflect(vs, fs) };
        },
        getShaderParameter: (shader, pname) => {
            if (pname === GL.COMPILE_STATUS) return !shaders.get(shader).source.includes('__FAIL__');
            if (pname === GL.SHADER_TYPE) return shaders.get(shader).type;
            return null;
        },
        getShaderInfoLog: (shader) => {
            const { source } = shaders.get(shader);
            return source.includes('__FAIL__') ? `ERROR: 0:${failLine(source, '__FAIL__')}: '__FAIL__' : undeclared identifier\n` : '';
        },
        getProgramParameter: (program, pname) => {
            const linked = programs.get(program).linked;
            switch (pname) {
                case GL.LINK_STATUS: return linked.ok;
                case GL.ACTIVE_ATTRIBUTES: return linked.attributes.length;
                case GL.ACTIVE_UNIFORMS: return linked.uniforms.length;
                case GL.ACTIVE_UNIFORM_BLOCKS: return linked.blocks.length;
                case COMPLETION_STATUS_KHR: return true;
            }
            return null;
        },
        getProgramInfoLog: program => (programs.get(program).linked.ok ? '' : 'link failed (recorder)'),
        getActiveAttrib: (program, index) => ({ ...programs.get(program).linked.attributes[index] }),
        getAttribLocation: (program, name) => {
            const p = programs.get(program);
            return p.locations.get(name) ?? p.linked.attributes.findIndex(a => a.name === name);
        },
        getActiveUniform: (program, index) => {
            const { name, type, size } = programs.get(program).linked.uniforms[index];
            return { name, type, size };
        },
        getUniformLocation: (program, name) => {
            const uniform = programs.get(program).linked.uniforms.find(u => u.name === name);
            return uniform && !uniform.inBlock ? new UniformLocation(program, name) : null;
        },
        getActiveUniformBlockName: (program, index) => programs.get(program).linked.blocks[index],
        getUniformBlockIndex: (program, name) => programs.get(program).linked.blocks.indexOf(name),
        checkFramebufferStatus: () => GL.FRAMEBUFFER_COMPLETE,
        getContextAttributes: () => ({ alpha: true, antialias: false, depth: true, stencil: true, premultipliedAlpha: true, preserveDrawingBuffer: false }),
        getError: () => GL.NO_ERROR,
        getExtension: (name) => {
            if (!extensions.includes(name)) return null;
            return { ...EXTENSIONS[name] };
        },
        getParameter: pname => PARAMETERS.get(pname) ?? 0,
        getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
        getSupportedExtensions: () => extensions.slice(),
        isContextLost: () => false,
        clientWaitSync: () => GL.ALREADY_SIGNALED,
        getSyncParameter: () => GL.SIGNALED,
        getQueryParameter: () => 0
    };

    const gl = { ...GL, canvas: null, drawingBufferWidth: 0, drawingBufferHeight: 0 };
    for (const name of methodNames) {
        const answer = answers[name];
        gl[name] = (...args) => {
            log.push(`${name}(${args.map(a => describe(a)).join(', ')})`);
            return answer?.(...args);
        };
    }
    return { gl, log };
};
