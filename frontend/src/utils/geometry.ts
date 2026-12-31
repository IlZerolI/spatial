import * as THREE from 'three';
import { Coordinate, BoundingBox } from './coordinate';

/**
 * Create a Three.js vector from coordinate
 */
export function coordinateToVector3(coord: Coordinate, scale: number = 1): THREE.Vector3 {
  return new THREE.Vector3(
    coord.longitude * scale,
    coord.altitude || 0,
    coord.latitude * scale
  );
}

/**
 * Create coordinate from Three.js vector
 */
export function vector3ToCoordinate(vec: THREE.Vector3, scale: number = 1): Coordinate {
  return {
    longitude: vec.x / scale,
    latitude: vec.z / scale,
    altitude: vec.y,
  };
}

/**
 * Calculate centroid of coordinates
 */
export function calculateCentroid(coords: Coordinate[]): Coordinate {
  if (coords.length === 0) throw new Error('Empty coordinate array');
  const sum = coords.reduce(
    (acc, c) => ({
      longitude: acc.longitude + c.longitude,
      latitude: acc.latitude + c.latitude,
      altitude: (acc.altitude || 0) + (c.altitude || 0),
    }),
    { longitude: 0, latitude: 0, altitude: 0 }
  );
  return {
    longitude: sum.longitude / coords.length,
    latitude: sum.latitude / coords.length,
    altitude: sum.altitude / coords.length,
  };
}

/**
 * Triangulate polygon (ear clipping algorithm)
 */
export function triangulatePolygon(
  vertices: THREE.Vector2[],
  holeIndices?: number[]
): number[] {
  // Simple ear clipping for convex polygons
  const indices: number[] = [];
  const n = vertices.length;
  if (n < 3) return indices;

  const V = [...Array(n).keys()];

  const isConvex = (i: number) => {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];
    const cross = (next.x - curr.x) * (prev.y - curr.y) - (prev.x - curr.x) * (next.y - curr.y);
    return cross > 0;
  };

  const pointInTriangle = (p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2) => {
    const v0 = c.clone().sub(a);
    const v1 = b.clone().sub(a);
    const v2 = p.clone().sub(a);
    const dot00 = v0.dot(v0);
    const dot01 = v0.dot(v1);
    const dot02 = v0.dot(v2);
    const dot11 = v1.dot(v1);
    const dot12 = v1.dot(v2);
    const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
    const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
    const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
    return u >= 0 && v >= 0 && u + v < 1;
  };

  let count = 0;
  while (V.length > 3 && count < n * n) {
    const i = 0;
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
        continue;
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

/**
 * Create a bounding box from Three.js objects
 */
export function computeBoundingBox(objects: THREE.Object3D[]): THREE.Box3 {
  const box = new THREE.Box3();
  objects.forEach((obj) => {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const geometry = child.geometry;
        if (geometry.boundingBox) {
          box.expandByPoint(geometry.boundingBox.min.clone().applyMatrix4(child.matrixWorld));
          box.expandByPoint(geometry.boundingBox.max.clone().applyMatrix4(child.matrixWorld));
        } else {
          geometry.computeBoundingBox();
          if (geometry.boundingBox) {
            box.expandByPoint(geometry.boundingBox.min.clone().applyMatrix4(child.matrixWorld));
            box.expandByPoint(geometry.boundingBox.max.clone().applyMatrix4(child.matrixWorld));
          }
        }
      }
    });
  });
  return box;
}

/**
 * Frustum culling check
 */
export function isInFrustum(
  object: THREE.Object3D,
  camera: THREE.Camera
): boolean {
  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projScreenMatrix);

  const sphere = new THREE.Sphere();
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.computeBoundingSphere();
      sphere.copy(child.geometry.boundingSphere!).applyMatrix4(child.matrixWorld);
      if (frustum.intersectsSphere(sphere)) return true;
    }
  });
  return false;
}

/**
 * Create plane geometry from coordinates
 */
export function createPlaneFromCoordinates(
  coords: Coordinate[],
  elevation: number = 0
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  coords.forEach((coord, i) => {
    const v = coordinateToVector3(coord);
    if (i === 0) shape.moveTo(v.x, v.z);
    else shape.lineTo(v.x, v.z);
  });
  shape.closePath();
  return shape.makeGeometry();
}

/**
 * Calculate polygon area (shoelace formula)
 */
export function polygonArea(coords: Coordinate[]): number {
  if (coords.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < coords.length; i++) {
    const j = (i + 1) % coords.length;
    area += coords[i].longitude * coords[j].latitude;
    area -= coords[j].longitude * coords[i].latitude;
  }
  return Math.abs(area / 2);
}

/**
 * Simplify polyline (Douglas-Peucker algorithm)
 */
export function simplifyPolyline(
  coords: Coordinate[],
  tolerance: number = 0.0001
): Coordinate[] {
  if (coords.length <= 2) return coords;

  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const pointLineDistance = (pt: Coordinate, lineStart: Coordinate, lineEnd: Coordinate): number => {
    const x = pt.longitude;
    const y = pt.latitude;
    const x1 = lineStart.longitude;
    const y1 = lineStart.latitude;
    const x2 = lineEnd.longitude;
    const y2 = lineEnd.latitude;

    const A = x - x1;
    const B = y - y1;
    const C = x2 - x1;
    const D = y2 - y1;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;
    if (lenSq !== 0) param = dot / lenSq;

    let xx, yy;
    if (param < 0) {
      xx = x1;
      yy = y1;
    } else if (param > 1) {
      xx = x2;
      yy = y2;
    } else {
      xx = x1 + param * C;
      yy = y1 + param * D;
    }

    const dx = x - xx;
    const dy = y - yy;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const simplify = (start: number, end: number): Coordinate[] => {
    let maxDist = 0;
    let index = 0;
    for (let i = start + 1; i < end; i++) {
      const dist = pointLineDistance(coords[i], coords[start], coords[end]);
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
    if (maxDist > tolerance) {
      const left = simplify(start, index);
      const right = simplify(index, end);
      return [...left.slice(0, -1), ...right];
    }
    return [coords[start], coords[end]];
  };

  return simplify(0, coords.length - 1);
}