/// <reference lib="webworker" />

import type { TerrainMessage, TerrainResponse, TileResponse, TerrainGenerateMeshResponse } from './types';

// Simple 2D Perlin noise implementation
const p = new Array(512);
const perm = [151, 160, 137, 91, 90, 15, 131, 13, 201, 95, 96, 53, 194, 233, 7, 225, 140, 36, 103, 30, 69, 142, 8, 99, 37, 240, 21, 10, 23, 190, 6, 148, 247, 120, 234, 75, 0, 26, 197, 62, 94, 252, 219, 203, 117, 35, 11, 32, 57, 177, 33, 88, 237, 149, 56, 87, 174, 20, 125, 136, 171, 168, 68, 175, 74, 165, 71, 134, 139, 48, 27, 166, 77, 146, 158, 231, 83, 111, 229, 122, 60, 211, 133, 230, 220, 105, 92, 41, 55, 46, 245, 40, 244, 102, 143, 54, 65, 25, 63, 161, 1, 216, 80, 73, 209, 76, 132, 187, 208, 89, 18, 169, 200, 196, 135, 130, 116, 188, 159, 86, 164, 100, 109, 198, 173, 186, 3, 64, 52, 26, 182, 148, 239, 128, 181];

for (let i = 0; i < 256; i++) {
  p[256 + i] = p[i] = perm[i];
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + t * (b - a);
}

function grad(hash: number, x: number, y: number): number {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : 0;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

function perlinNoise(x: number, y: number): number {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  x -= Math.floor(x);
  y -= Math.floor(y);
  const u = fade(x);
  const v = fade(y);

  const A = p[X] + Y;
  const B = p[X + 1] + Y;

  return lerp(
    lerp(grad(p[A], x, y), grad(p[B], x - 1, y), u),
    lerp(grad(p[A + 1], x, y - 1), grad(p[B + 1], x - 1, y - 1), u),
    v
  );
}

// In-memory tile cache
const tileCache = new Map<string, TileResponse>();

// Generate procedural terrain tile
function generateProceduralTile(x: number, y: number, z: number, resolution: number): TileResponse {
  const data = new Float32Array(resolution * resolution);
  let minElevation = Infinity;
  let maxElevation = -Infinity;

  for (let i = 0; i < resolution; i++) {
    for (let j = 0; j < resolution; j++) {
      const wx = (x * resolution + j) / (1 << z);
      const wy = (y * resolution + i) / (1 << z);
      let elevation = 0;
      let amplitude = 500;
      let frequency = 0.001;

      for (let octave = 0; octave < 6; octave++) {
        const noiseValue = perlinNoise(wx * frequency, wy * frequency);
        elevation += noiseValue * amplitude;
        amplitude *= 0.5;
        frequency *= 2;
      }

      // Add continental shape
      const distFromCenter = Math.sqrt(wx * wx + wy * wy) / 1000000;
      elevation *= Math.max(0, 1 - distFromCenter);

      // Add ridges
      const ridgeNoise = Math.abs(perlinNoise(wx * 0.01, wy * 0.01));
      elevation += ridgeNoise * 200 * Math.max(0, 1 - distFromCenter * 2);

      // Add valleys
      const valleyNoise = perlinNoise(wx * 0.005, wy * 0.005);
      elevation -= Math.abs(valleyNoise) * 100;

      data[i * resolution + j] = elevation;
      minElevation = Math.min(minElevation, elevation);
      maxElevation = Math.max(maxElevation, elevation);
    }
  }

  return {
    x, y, z,
    width: resolution,
    height: resolution,
    minElevation,
    maxElevation,
    noDataValue: -32768,
    source: 'procedural',
    data,
  };
}

// Generate Three.js geometry from tile data
function generateMeshFromTile(tile: TileResponse): { positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array } {
  const { width, height, data, minElevation, maxElevation } = tile;
  const vertices = new Float32Array(width * height * 3);
  const normals = new Float32Array(width * height * 3);
  const uvs = new Float32Array(width * height * 2);
  const indices = new Uint32Array((width - 1) * (height - 1) * 6);

  // Generate vertices
  for (let i = 0; i < height; i++) {
    for (let j = 0; j < width; j++) {
      const idx = i * width + j;
      const elevation = data[idx];

      vertices[idx * 3] = j / (width - 1);
      vertices[idx * 3 + 1] = (elevation - minElevation) / (maxElevation - minElevation || 1);
      vertices[idx * 3 + 2] = i / (height - 1);

      uvs[idx * 2] = j / (width - 1);
      uvs[idx * 2 + 1] = i / (height - 1);
    }
  }

  // Calculate normals
  for (let i = 0; i < height; i++) {
    for (let j = 0; j < width; j++) {
      const idx = i * width + j;
      const idx3 = idx * 3;

      let nx = 0, ny = 0, nz = 0;
      let count = 0;

      // Sample neighbors for normal calculation
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          if (di === 0 && dj === 0) continue;
          const ni = i + di;
          const nj = j + dj;
          if (ni >= 0 && ni < height && nj >= 0 && nj < width) {
            const nIdx = ni * width + nj;
            const dx = vertices[nIdx * 3] - vertices[idx3];
            const dy = vertices[nIdx * 3 + 1] - vertices[idx3 + 1];
            const dz = vertices[nIdx * 3 + 2] - vertices[idx3 + 2];
            nx += dz * dj - dy * di;
            ny += dx * di - dz * dj;
            nz += dy * dj - dx * di;
            count++;
          }
        }
      }

      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len > 0) {
        normals[idx3] = nx / len;
        normals[idx3 + 1] = ny / len;
        normals[idx3 + 2] = nz / len;
      } else {
        normals[idx3] = 0;
        normals[idx3 + 1] = 1;
        normals[idx3 + 2] = 0;
      }
    }
  }

  // Generate indices
  let indexIdx = 0;
  for (let i = 0; i < height - 1; i++) {
    for (let j = 0; j < width - 1; j++) {
      const a = i * width + j;
      const b = i * width + j + 1;
      const c = (i + 1) * width + j;
      const d = (i + 1) * width + j + 1;

      indices[indexIdx++] = a;
      indices[indexIdx++] = c;
      indices[indexIdx++] = b;

      indices[indexIdx++] = b;
      indices[indexIdx++] = c;
      indices[indexIdx++] = d;
    }
  }

  return { positions: vertices, normals, uvs, indices };
}

// Message handler
self.onmessage = (event: MessageEvent<any>) => {
  const { type, payload, id } = event.data as { type: string; payload: any; id: string };

  try {
    let result: any;

    switch (type) {
      case 'GENERATE_TILE': {
        const { x, y, z, resolution = 128 } = payload;
        const cacheKey = `${x},${y},${z},${resolution}`;

        if (tileCache.has(cacheKey)) {
          result = tileCache.get(cacheKey);
        } else {
          result = generateProceduralTile(x, y, z, resolution);
          tileCache.set(cacheKey, result);
        }
        break;
      }

      case 'GENERATE_MESH': {
        const tile = payload.tile;
        result = generateMeshFromTile(tile);
        break;
      }

      case 'SIMPLIFY': {
        // Basic geometry simplification - placeholder
        result = { positions: payload.positions, indices: payload.indices };
        break;
      }

      case 'CALCULATE_NORMALS': {
        const { positions, indices } = payload;
        const normals = new Float32Array(positions.length);
        const counts = new Uint32Array(positions.length / 3);

        for (let i = 0; i < indices.length; i += 3) {
          const ia = indices[i] * 3;
          const ib = indices[i + 1] * 3;
          const ic = indices[i + 2] * 3;

          const ax = positions[ia], ay = positions[ia + 1], az = positions[ia + 2];
          const bx = positions[ib], by = positions[ib + 1], bz = positions[ib + 2];
          const cx = positions[ic], cy = positions[ic + 1], cz = positions[ic + 2];

          const ux = bx - ax, uy = by - ay, uz = bz - az;
          const vx = cx - ax, vy = cy - ay, vz = cz - az;

          const nx = uy * vz - uz * vy;
          const ny = uz * vx - ux * vz;
          const nz = ux * vy - uy * vx;

          normals[ia] += nx; normals[ia + 1] += ny; normals[ia + 2] += nz;
          normals[ib] += nx; normals[ib + 1] += ny; normals[ib + 2] += nz;
          normals[ic] += nx; normals[ic + 1] += ny; normals[ic + 2] += nz;

          counts[ia / 3]++; counts[ib / 3]++; counts[ic / 3]++;
        }

        for (let i = 0; i < normals.length; i += 3) {
          const count = counts[i / 3] || 1;
          const len = Math.sqrt(normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2);
          if (len > 0) {
            normals[i] /= len;
            normals[i + 1] /= len;
            normals[i + 2] /= len;
          }
        }

        result = normals;
        break;
      }

      default:
        throw new Error(`Unknown message type: ${type}`);
    }

    const response: any = { type: `${type}_RESULT`, payload: result, id };
    // Transfer array buffers for performance
    const transferables: ArrayBuffer[] = [];
    if (result?.positions?.buffer) transferables.push(result.positions.buffer);
    if (result?.normals?.buffer) transferables.push(result.normals.buffer);
    if (result?.uvs?.buffer) transferables.push(result.uvs.buffer);
    if (result?.indices?.buffer) transferables.push(result.indices.buffer);
    if (result?.buffer) transferables.push(result.buffer);
    
    self.postMessage(response, transferables);
  } catch (error) {
    const response: any = {
      type: `${type}_ERROR`,
      payload: null,
      id,
      error: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(response);
  }
};

self.postMessage({ type: 'READY', payload: null, id: 'init' });