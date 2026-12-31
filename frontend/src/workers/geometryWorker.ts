/// <reference lib="webworker" />

import type { GeometryMessage, GeometryResponse } from './types';

// Triangulate polygon using ear clipping
function triangulatePolygon(vertices: { x: number; y: number }[]): number[] {
  if (vertices.length < 3) return [];

  const indices: number[] = [];
  const V = [...Array(vertices.length).keys()];

  const isConvex = (i: number) => {
    const n = V.length;
    const prev = vertices[V[(i - 1 + n) % n]];
    const curr = vertices[V[i]];
    const next = vertices[V[(i + 1) % n]];
    const cross = (next.x - curr.x) * (prev.y - curr.y) - (prev.x - curr.x) * (next.y - curr.y);
    return cross > 0;
  };

  const pointInTriangle = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) => {
    const v0 = { x: c.x - a.x, y: c.y - a.y };
    const v1 = { x: b.x - a.x, y: b.y - a.y };
    const v2 = { x: p.x - a.x, y: p.y - a.y };
    const dot00 = v0.x * v0.x + v0.y * v0.y;
    const dot01 = v0.x * v1.x + v0.y * v1.y;
    const dot02 = v0.x * v2.x + v0.y * v2.y;
    const dot11 = v1.x * v1.x + v1.y * v1.y;
    const dot12 = v1.x * v2.x + v1.y * v2.y;
    const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
    const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
    const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
    return u >= 0 && v >= 0 && u + v < 1;
  };

  let count = 0;
  while (V.length > 3 && count < V.length * V.length) {
    for (let i = 0; i < V.length; i++) {
      const i1 = (i + 1) % V.length;
      const i2 = (i + 2) % V.length;
      const a = vertices[V[i]];
      const b = vertices[V[i1]];
      const c = vertices[V[i2]];

      if (isConvex(i)) {
        let isEar = true;
        for (let j = 0; j < V.length; j++) {
          if (j === i || j === i1 || j === i2) continue;
          if (pointInTriangle(vertices[V[j]], a, b, c)) {
            isEar = false;
            break;
          }
        }
        if (isEar) {
          indices.push(V[i], V[i1], V[i2]);
          V.splice(i1, 1);
          count = 0;
          break;
        }
      }
    }
    V.push(V.shift()!);
    count++;
  }
  if (V.length === 3) {
    indices.push(V[0], V[1], V[2]);
  }
  return indices;
}

// Simplify polyline using Douglas-Peucker
function simplifyPolyline(
  points: { x: number; y: number }[],
  tolerance: number
): { x: number; y: number }[] {
  if (points.length <= 2) return points;

  const pointLineDistance = (pt: { x: number; y: number }, lineStart: { x: number; y: number }, lineEnd: { x: number; y: number }) => {
    const x = pt.x, y = pt.y;
    const x1 = lineStart.x, y1 = lineStart.y;
    const x2 = lineEnd.x, y2 = lineEnd.y;

    const A = x - x1, B = y - y1, C = x2 - x1, D = y2 - y1;
    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;
    if (lenSq !== 0) param = dot / lenSq;

    let xx, yy;
    if (param < 0) { xx = x1; yy = y1; }
    else if (param > 1) { xx = x2; yy = y2; }
    else { xx = x1 + param * C; yy = y1 + param * D; }

    const dx = x - xx, dy = y - yy;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const simplify = (start: number, end: number): { x: number; y: number }[] => {
    let maxDist = 0, index = 0;
    for (let i = start + 1; i < end; i++) {
      const dist = pointLineDistance(points[i], points[start], points[end]);
      if (dist > maxDist) { maxDist = dist; index = i; }
    }
    if (maxDist > tolerance) {
      const left = simplify(start, index);
      const right = simplify(index, end);
      return [...left.slice(0, -1), ...right];
    }
    return [points[start], points[end]];
  };

  return simplify(0, points.length - 1);
}

// Calculate bounding box
function calculateBoundingBox(vertices: { x: number; y: number; z?: number }[]): {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
} {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const v of vertices) {
    minX = Math.min(minX, v.x);
    minY = Math.min(minY, v.y);
    maxX = Math.max(maxX, v.x);
    maxY = Math.max(maxY, v.y);
    if (v.z !== undefined) {
      minZ = Math.min(minZ, v.z);
      maxZ = Math.max(maxZ, v.z);
    }
  }

  return { minX, minY, minZ, maxX, maxY, maxZ };
}

// Calculate centroid
function calculateCentroid(vertices: { x: number; y: number; z?: number }[]): { x: number; y: number; z: number } {
  let x = 0, y = 0, z = 0;
  for (const v of vertices) {
    x += v.x;
    y += v.y;
    z += v.z || 0;
  }
  const n = vertices.length;
  return { x: x / n, y: y / n, z: z / n };
}

// Create buffer geometry data
function createBufferGeometry(
  positions: Float32Array,
  normals?: Float32Array,
  uvs?: Float32Array,
  indices?: Uint32Array
) {
  return {
    position: Array.from(positions),
    normal: normals ? Array.from(normals) : undefined,
    uv: uvs ? Array.from(uvs) : undefined,
    index: indices ? Array.from(indices) : undefined,
  };
}

self.onmessage = (event: MessageEvent<any>) => {
  const { type, payload, id } = event.data as { type: string; payload: any; id: string };

  try {
    let result: any;

    switch (type) {
      case 'TRIANGULATE': {
        result = triangulatePolygon(payload.vertices);
        break;
      }

      case 'SIMPLIFY': {
        result = simplifyPolyline(payload.points, payload.tolerance);
        break;
      }

      case 'BOUNDING_BOX': {
        result = calculateBoundingBox(payload.vertices);
        break;
      }

      case 'CENTROID': {
        result = calculateCentroid(payload.vertices);
        break;
      }

      case 'BUFFER_GEOMETRY': {
        result = createBufferGeometry(
          new Float32Array(payload.positions),
          payload.normals ? new Float32Array(payload.normals) : undefined,
          payload.uvs ? new Float32Array(payload.uvs) : undefined,
          payload.indices ? new Uint32Array(payload.indices) : undefined
        );
        break;
      }

      default:
        throw new Error(`Unknown message type: ${type}`);
    }

    const response: GeometryResponse = { type: `${type}_RESULT`, payload: result, id };
    self.postMessage(response);
  } catch (error) {
    const response: GeometryResponse = {
      type: `${type}_ERROR`,
      payload: null,
      id,
      error: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(response);
  }
};

self.postMessage({ type: 'READY', payload: null, id: 'init' });