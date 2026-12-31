import * as THREE from 'three';

/**
 * Check WebGL capabilities
 */
export function getWebGLCapabilities(gl: THREE.WebGLRenderer): {
  maxTextureSize: number;
  maxVertexUniforms: number;
  maxFragmentUniforms: number;
  maxVaryingVectors: number;
  maxAnisotropy: number;
  extensions: string[];
} {
  const context = gl.getContext();
  const ext = context.getExtension('EXT_texture_filter_anisotropic');

  return {
    maxTextureSize: context.getParameter(context.MAX_TEXTURE_SIZE),
    maxVertexUniforms: context.getParameter(context.MAX_VERTEX_UNIFORM_VECTORS),
    maxFragmentUniforms: context.getParameter(context.MAX_FRAGMENT_UNIFORM_VECTORS),
    maxVaryingVectors: context.getParameter(context.MAX_VARYING_VECTORS),
    maxAnisotropy: ext ? context.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1,
    extensions: context.getSupportedExtensions() || [],
  };
}

/**
 * Create optimized texture from image
 */
export async function createOptimizedTexture(
  image: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  options: {
    generateMipmaps?: boolean;
    minFilter?: THREE.TextureFilter;
    magFilter?: THREE.TextureFilter;
    format?: THREE.PixelFormat;
    type?: THREE.TextureDataType;
    anisotropy?: number;
    wrapS?: THREE.Wrapping;
    wrapT?: THREE.Wrapping;
  } = {}
): Promise<THREE.Texture> {
  const texture = new THREE.Texture(image);
  texture.needsUpdate = true;

  texture.generateMipmaps = options.generateMipmaps ?? true;
  texture.minFilter = options.minFilter ?? THREE.LinearMipmapLinearFilter;
  texture.magFilter = options.magFilter ?? THREE.LinearFilter;
  texture.format = options.format ?? THREE.RGBAFormat;
  texture.type = options.type ?? THREE.UnsignedByteType;
  texture.anisotropy = options.anisotropy ?? 4;
  texture.wrapS = options.wrapS ?? THREE.ClampToEdgeWrapping;
  texture.wrapT = options.wrapT ?? THREE.ClampToEdgeWrapping;

  return texture;
}

/**
 * Load texture from URL with retry
 */
export function loadTexture(
  url: string,
  options: {
    retries?: number;
    timeout?: number;
    onProgress?: (progress: number) => void;
  } = {}
): Promise<THREE.Texture> {
  const { retries = 3, timeout = 10000 } = options;

  return new Promise((resolve, reject) => {
    const loader = new THREE.TextureLoader();
    let attempt = 0;

    const load = () => {
      loader.load(
        url,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          resolve(texture);
        },
        (progress) => {
          options.onProgress?.(progress.loaded / progress.total);
        },
        (error) => {
          attempt++;
          if (attempt < retries) {
            setTimeout(load, 1000 * attempt);
          } else {
            reject(error);
          }
        }
      );
    };

    load();
  });
}

/**
 * Create render target for post-processing
 */
export function createRenderTarget(
  width: number,
  height: number,
  options: {
    format?: THREE.PixelFormat;
    type?: THREE.TextureDataType;
    depthBuffer?: boolean;
    stencilBuffer?: boolean;
    samples?: number;
  } = {}
): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(width, height, {
    format: options.format ?? THREE.RGBAFormat,
    type: options.type ?? THREE.HalfFloatType,
    depthBuffer: options.depthBuffer ?? true,
    stencilBuffer: options.stencilBuffer ?? false,
    samples: options.samples ?? 0,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
  });

  target.texture.colorSpace = THREE.LinearSRGBColorSpace;
  target.texture.generateMipmaps = false;

  return target;
}

/**
 * Create depth render target
 */
export function createDepthTarget(width: number, height: number): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(width, height, {
    format: THREE.DepthFormat,
    type: THREE.UnsignedInt248Type,
    depthBuffer: true,
    stencilBuffer: false,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
  });
}

/**
 * Dispose Three.js objects recursively
 */
export function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    } else if (child instanceof THREE.Points || child instanceof THREE.Line) {
      child.geometry?.dispose();
      child.material?.dispose();
    } else if (child instanceof THREE.Sprite) {
      child.material?.dispose();
    }
  });
}

/**
 * Create instanced mesh with optimized buffers
 */
export function createInstancedMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  count: number,
  attributes: { name: string; size: number; data: Float32Array }[] = []
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  attributes.forEach((attr) => {
    const bufferAttribute = new THREE.InstancedBufferAttribute(attr.data, attr.size);
    bufferAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(attr.name, bufferAttribute);
  });

  return mesh;
}

/**
 * Update instanced mesh matrices
 */
export function updateInstancedMatrices(
  mesh: THREE.InstancedMesh,
  matrices: THREE.Matrix4[],
  start: number = 0
): void {
  const count = Math.min(matrices.length, mesh.count - start);
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(start + i, matrices[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Frustum culling for instanced meshes
 */
export function cullInstancedMesh(
  mesh: THREE.InstancedMesh,
  camera: THREE.Camera,
  boundingSpheres: THREE.Sphere[]
): number[] {
  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projScreenMatrix);

  const visibleIndices: number[] = [];
  boundingSpheres.forEach((sphere, index) => {
    if (frustum.intersectsSphere(sphere)) {
      visibleIndices.push(index);
    }
  });

  return visibleIndices;
}

/**
 * Create compute shader material (for GPU-based terrain generation)
 */
export function createComputeMaterial(
  computeShader: string,
  uniforms: Record<string, THREE.IUniform<any>> = {},
  workgroupSize: [number, number, number] = [8, 8, 1]
): THREE.ComputeMaterial {
  // This requires three.js r150+ with WebGPU renderer
  // Fallback for WebGL: use vertex shader texture sampling
  return new THREE.ComputeMaterial({
    computeShader,
    uniforms,
    workgroupSize,
  });
}

/**
 * Optimize geometry for rendering
 */
export function optimizeGeometry(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  // Merge duplicate vertices
  const position = geometry.attributes.position;
  if (position) {
    const count = position.count;
    const merged = new Map<string, number>();
    const newPosition = new Float32Array(count * 3);
    const indexMap = new Uint32Array(count);

    let uniqueCount = 0;
    for (let i = 0; i < count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      const key = `${x.toFixed(6)},${y.toFixed(6)},${z.toFixed(6)}`;

      if (merged.has(key)) {
        indexMap[i] = merged.get(key)!;
      } else {
        merged.set(key, uniqueCount);
        indexMap[i] = uniqueCount;
        newPosition[uniqueCount * 3] = x;
        newPosition[uniqueCount * 3 + 1] = y;
        newPosition[uniqueCount * 3 + 2] = z;
        uniqueCount++;
      }
    }

    if (uniqueCount < count) {
      geometry.setAttribute('position', new THREE.BufferAttribute(newPosition.slice(0, uniqueCount * 3), 3));
      const index = new THREE.BufferAttribute(indexMap, 1);
      geometry.setIndex(index);
    }
  }
}

/**
 * Create LOD levels for geometry
 */
export function createLODLevels(
  baseGeometry: THREE.BufferGeometry,
  levels: number = 4,
  reductionFactor: number = 0.5
): THREE.BufferGeometry[] {
  const geometries: THREE.BufferGeometry[] = [baseGeometry];

  for (let i = 1; i < levels; i++) {
    const lodGeo = baseGeometry.clone();
    const targetCount = Math.ceil(baseGeometry.attributes.position.count * Math.pow(reductionFactor, i));
    lodGeo = simplifyGeometry(lodGeo, targetCount);
    geometries.push(lodGeo);
  }

  return geometries;
}

/**
 * Simplify geometry (basic vertex reduction)
 */
function simplifyGeometry(geometry: THREE.BufferGeometry, targetCount: number): THREE.BufferGeometry {
  const position = geometry.attributes.position;
  const currentCount = position.count;

  if (currentCount <= targetCount) return geometry;

  const step = Math.ceil(currentCount / targetCount);
  const newPositions = new Float32Array(targetCount * 3);

  for (let i = 0; i < targetCount; i++) {
    const srcIndex = i * step;
    newPositions[i * 3] = position.getX(srcIndex);
    newPositions[i * 3 + 1] = position.getY(srcIndex);
    newPositions[i * 3 + 2] = position.getZ(srcIndex);
  }

  const newGeo = new THREE.BufferGeometry();
  newGeo.setAttribute('position', new THREE.BufferAttribute(newPositions, 3));

  // Copy other attributes with same sampling
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    if (name !== 'position' && attr instanceof THREE.BufferAttribute) {
      const newData = new Float32Array(targetCount * attr.itemSize);
      for (let i = 0; i < targetCount; i++) {
        const srcIndex = i * step;
        for (let c = 0; c < attr.itemSize; c++) {
          newData[i * attr.itemSize + c] = attr.getComponent(srcIndex, c);
        }
      }
      newGeo.setAttribute(name, new THREE.BufferAttribute(newData, attr.itemSize));
    }
  }

  newGeo.computeBoundingSphere();
  newGeo.computeBoundingBox();
  return newGeo;
}