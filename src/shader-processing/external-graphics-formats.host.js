import {
  BindGroupFormat,
  BindStorageBufferFormat,
  BindStorageTextureFormat,
  BindTextureFormat,
  BindUniformBufferFormat,
} from "../../upstream/engine/src/platform/graphics/bind-group-format.js";
import {
  UniformBufferFormat,
  UniformFormat,
} from "../../upstream/engine/src/platform/graphics/uniform-buffer-format.js";

export const F = [
  UniformFormat,
  UniformBufferFormat,
  BindTextureFormat,
  BindGroupFormat,
  BindUniformBufferFormat,
  BindStorageBufferFormat,
  BindStorageTextureFormat,
  () => class {},
  (f) => class UniformLine {
    constructor(l, s) {
      const v = f(l, s);
      Object.setPrototypeOf(v, new.target.prototype);
      return v;
    }
  },
];
