#!/usr/bin/env node
// Writes the generated sections of src/shaderlib/standard-material.lil: the typed backing fields of
// every StandardMaterial property except the texture maps (`_diffuse`, `_gloss`, ...) and `resetBacking`, which
// gives them their defaults again. Both follow upstream's `_props` registration order.
//
// Usage: node scripts/lanes/shaderlib/gen-standard-material.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const file = path.join(root, 'src/shaderlib/standard-material.lil');

const color = (r, g, b) => ({ type: 'Color', init: `new Color(${f(r)}, ${f(g)}, ${f(b)})` });
const float = (v) => ({ type: 'float', init: f(v) });
const int = (v) => ({ type: 'int', init: String(v) });
const bool = (v) => ({ type: 'bool', init: String(v) });
const str = (v) => ({ type: 'string', init: v });
const js = (v) => ({ type: 'JsValue', init: v });
function f(v) { return typeof v === 'string' ? v : Number.isInteger(v) ? `${v}.0` : String(v); }

// [name, slot]; `_alphaTest` is Material's own field, so only reset assigns it.
const props = [
    ['diffuse', color(1, 1, 1)], ['emissive', color(0, 0, 0)], ['emissiveIntensity', float(1)],
    ['ambient', color(1, 1, 1)], ['specular', color(0, 0, 0)], ['sheen', color(1, 1, 1)],
    ['attenuation', color(1, 1, 1)], ['diffuseTransmissionColor', color(1, 1, 1)],
    ['specularityFactor', float(1)], ['sheenGloss', float(0)], ['gloss', float(0.25)], ['aoIntensity', float(1)],
    ['heightMapBase', float(0.5)], ['parallaxSamples', float(16)], ['parallaxShadowSamples', float(0)],
    ['opacity', float(1)], ['alphaFade', float(1)], ['bumpiness', float(1)], ['normalDetailMapBumpiness', float(1)],
    ['reflectivity', float(1)], ['occludeSpecularIntensity', float(1)], ['refraction', float(0)],
    ['refractionIndex', float('1.0 / 1.5')], ['dispersion', float(0)], ['thickness', float(0)], ['metalness', float(1)],
    ['anisotropyIntensity', float(0)], ['clearCoat', float(0)], ['clearCoatGloss', float(1)],
    ['clearCoatBumpiness', float(1)], ['iridescence', float(0)], ['iridescenceRefractionIndex', float('1.0 / 1.5')],
    ['iridescenceThicknessMin', float(0)], ['iridescenceThicknessMax', float(0)], ['diffuseTransmission', float(0)],
    ['anisotropyRotation', float(0)], ['attenuationDistance', float(0)], ['heightMapFactor', float(1)],
    ['alphaDither', js('null')], ['cubeMapProjectionBox', { type: 'BoundingBox?', init: 'null' }],
    ['planarReflectionMatrix', { type: 'Mat4', init: 'new Mat4()' }], ['alphaTest', { type: 'inherited', init: '0.0' }],
    ['ambientSH', js('null')], ['useMetalness', bool(false)], ['useMetalnessSpecularColor', bool(false)],
    ['useSheen', bool(false)], ['enableGGXSpecular', bool(false)], ['occludeDirect', bool(false)],
    ['opacityFadesSpecular', bool(true)], ['occludeSpecular', int('SPECOCC_AO')], ['fresnelModel', int('FRESNEL_SCHLICK')],
    ['useDynamicRefraction', bool(false)], ['cubeMapProjection', int('CUBEPROJ_NONE')], ['useFog', bool(true)],
    ['useLighting', bool(true)], ['useTonemap', bool(true)], ['useSkybox', bool(true)], ['forceUv1', bool(false)],
    ['pixelSnap', bool(false)], ['twoSidedLighting', bool(false)], ['nineSlicedMode', js('undefined')],
    ['msdfTextAttribute', bool(false)], ['useIridescence', bool(false)], ['glossInvert', bool(false)],
    ['sheenGlossInvert', bool(false)], ['clearCoatGlossInvert', bool(false)], ['parallaxMode', str('PARALLAX_OFFSET')],
    ['opacityDither', str('DITHER_NONE')], ['opacityShadowDither', str('DITHER_NONE')], ['shadowCatcher', bool(false)],
    ['vertexColorGamma', bool(false)]
];

// The texture maps (`diffuseMap`, `diffuseMapTiling`, ...) are not generated: each material keeps them
// in typed `TexSlot`s (src/shaderlib/standard-material-tex-options.lil).
props.push(['diffuseDetailMode', str('DETAILMODE_MUL')], ['aoDetailMode', str('DETAILMODE_MUL')],
    ['cubeMap', js('null')], ['sphereMap', js('null')], ['envAtlas', js('null')], ['planarReflectionMap', js('null')],
    ['prefilteredCubemaps', { type: 'JsValue[]', init: '[null, null, null, null, null, null]' }]);

const fields = props.filter(([, s]) => s.type !== 'inherited').map(([n, s]) => `  ${s.type} _${n} = ${s.init};`);
const reset = props.map(([n, s]) => `  self._${n} = ${s.init};`);

function replaceSection(text, tag, lines) {
    const begin = `// --- generated ${tag}: begin (scripts/lanes/shaderlib/gen-standard-material.mjs) ---`;
    const end = `// --- generated ${tag}: end ---`;
    const re = new RegExp(`([ \\t]*)${begin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${end.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
    if (!re.test(text)) throw new Error(`section ${tag} not found in ${file}`);
    return text.replace(re, (_, indent) => `${indent}${begin}\n${lines.join('\n')}\n${indent}${end}`);
}

let text = fs.readFileSync(file, 'utf8');
text = replaceSection(text, 'fields', fields);
text = replaceSection(text, 'reset', reset);
fs.writeFileSync(file, text);
console.log(`${file}: ${fields.length} fields, ${reset.length} reset assignments`);
