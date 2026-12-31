/// <reference lib="webworker" />

import type { SpatialQueryMessage, SpatialQueryResponse } from './types';

// Spatial index using simplified quadtree
class SpatialIndex {
  private nodes: Map<string, any[]> = new Map();
  private bounds: { minX: number; minY: number; maxX: number; maxY: number };
  private maxDepth: number = 10;

  constructor(bounds: { minX: number; minY: number; maxX: number; maxY: number }) {
    this.bounds = bounds;
  }

  insert(item: { id: string; x: number; y: number; data: any }): void {
    const key = this.getQuadKey(item.x, item.y, 0);
    if (!this.nodes.has(key)) this.nodes.set(key, []);
    this.nodes.get(key)!.push(item);
  }

  queryBBox(bbox: { minX: number; minY: number; maxX: number; maxY: number }): any[] {
    const results: any[] = [];
    for (const [key, items] of this.nodes.entries()) {
      const nodeBounds = this.getBoundsFromKey(key);
      if (this.bboxesIntersect(nodeBounds, bbox)) {
        for (const item of items) {
          if (item.x >= bbox.minX && item.x <= bbox.maxX &&
              item.y >= bbox.minY && item.y <= bbox.maxY) {
            results.push(item);
          }
        }
      }
    }
    return results;
  }

  queryRadius(x: number, y: number, radius: number): any[] {
    const results: any[] = [];
    const radiusSq = radius * radius;
    for (const items of this.nodes.values()) {
      for (const item of items) {
        const dx = item.x - x;
        const dy = item.y - y;
        if (dx * dx + dy * dy <= radiusSq) {
          results.push(item);
        }
      }
    }
    return results;
  }

  nearestNeighbor(x: number, y: number, maxDistance?: number): any | null {
    let nearest: any = null;
    let minDistSq = maxDistance ? maxDistance * maxDistance : Infinity;

    for (const items of this.nodes.values()) {
      for (const item of items) {
        const dx = item.x - x;
        const dy = item.y - y;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDistSq) {
          minDistSq = distSq;
          nearest = item;
        }
      }
    }
    return nearest;
  }

  private getQuadKey(x: number, y: number, depth: number): string {
    const { minX, minY, maxX, maxY } = this.bounds;
    const rangeX = maxX - minX;
    const rangeY = maxY - minY;
    let key = '';
    let curMinX = minX, curMinY = minY, curMaxX = maxX, curMaxY = maxY;

    for (let d = 0; d < depth; d++) {
      const midX = (curMinX + curMaxX) / 2;
      const midY = (curMinY + curMaxY) / 2;
      let quadrant = 0;
      if (x >= midX) quadrant |= 1;
      if (y >= midY) quadrant |= 2;
      key += quadrant;

      if (quadrant & 1) curMinX = midX; else curMaxX = midX;
      if (quadrant & 2) curMinY = midY; else curMaxY = midY;
    }
    return key;
  }

  private getBoundsFromKey(key: string): { minX: number; minY: number; maxX: number; maxY: number } {
    const { minX, minY, maxX, maxY } = this.bounds;
    let curMinX = minX, curMinY = minY, curMaxX = maxX, curMaxY = maxY;

    for (const ch of key) {
      const quadrant = parseInt(ch);
      const midX = (curMinX + curMaxX) / 2;
      const midY = (curMinY + curMaxY) / 2;
      if (quadrant & 1) curMinX = midX; else curMaxX = midX;
      if (quadrant & 2) curMinY = midY; else curMaxY = midY;
    }
    return { minX: curMinX, minY: curMinY, maxX: curMaxX, maxY: curMaxY };
  }

  private bboxesIntersect(a: any, b: any): boolean {
    return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
  }
}

// Global spatial index
let spatialIndex: SpatialIndex | null = null;

// Point in polygon test (ray casting)
function pointInPolygon(point: { x: number; y: number }, polygon: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersect = ((yi > point.y) !== (yj > point.y)) &&
      (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// Polygon intersection test (SAT)
function polygonsIntersect(poly1: { x: number; y: number }[], poly2: { x: number; y: number }[]): boolean {
  const getAxes = (poly: { x: number; y: number }[]) => {
    const axes = [];
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > 0) axes.push({ x: -dy / len, y: dx / len });
    }
    return axes;
  };

  const project = (poly: { x: number; y: number }[], axis: { x: number; y: number }) => {
    let min = Infinity, max = -Infinity;
    for (const p of poly) {
      const proj = p.x * axis.x + p.y * axis.y;
      min = Math.min(min, proj);
      max = Math.max(max, proj);
    }
    return { min, max };
  };

  const axes = [...getAxes(poly1), ...getAxes(poly2)];
  for (const axis of axes) {
    const proj1 = project(poly1, axis);
    const proj2 = project(poly2, axis);
    if (proj1.max < proj2.min || proj2.max < proj1.min) return false;
  }
  return true;
}

// Distance from point to line segment
function pointToSegmentDistance(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number
): number {
  const dx = x2 - x1, dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.sqrt((px - x1) ** 2 + (py - y1) ** 2);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.sqrt((px - projX) ** 2 + (py - projY) ** 2);
}

// Minimum distance between polygons
function polygonDistance(poly1: { x: number; y: number }[], poly2: { x: number; y: number }[]): number {
  if (polygonsIntersect(poly1, poly2)) return 0;

  let minDist = Infinity;
  for (let i = 0; i < poly1.length; i++) {
    const p1 = poly1[i];
    for (let j = 0; j < poly2.length; j++) {
      const q1 = poly2[j];
      const q2 = poly2[(j + 1) % poly2.length];
      minDist = Math.min(minDist, pointToSegmentDistance(p1.x, p1.y, q1.x, q1.y, q2.x, q2.y));
    }
  }
  for (let i = 0; i < poly2.length; i++) {
    const p = poly2[i];
    for (let j = 0; j < poly1.length; j++) {
      const q1 = poly1[j];
      const q2 = poly1[(j + 1) % poly1.length];
      minDist = Math.min(minDist, pointToSegmentDistance(p.x, p.y, q1.x, q1.y, q2.x, q2.y));
    }
  }
  return minDist;
}

self.onmessage = (event: MessageEvent<any>) => {
  const { type, payload, id } = event.data as { type: string; payload: any; id: string };

  try {
    let result: any;

    switch (type) {
      case 'BUILD_INDEX': {
        const { bounds, items } = payload;
        spatialIndex = new SpatialIndex(bounds);
        items.forEach((item: any) => spatialIndex!.insert(item));
        result = { count: items.length };
        break;
      }

      case 'POINT_IN_POLYGON': {
        result = pointInPolygon(payload.point, payload.polygon);
        break;
      }

      case 'INTERSECTS': {
        if (spatialIndex) {
          const items = spatialIndex.queryBBox(payload.bbox);
          result = items.filter((item: any) =>
            polygonsIntersect(payload.polygon, item.data.geometry)
          );
        } else {
          result = payload.features.filter((f: any) =>
            polygonsIntersect(payload.polygon, f.geometry)
          );
        }
        break;
      }

      case 'WITHIN_DISTANCE': {
        if (spatialIndex) {
          const items = spatialIndex.queryRadius(payload.x, payload.y, payload.distance);
          result = items.filter((item: any) => {
            const dist = polygonDistance(payload.geometry, item.data.geometry);
            return dist <= payload.distance;
          });
        } else {
          result = payload.features.filter((f: any) =>
            polygonDistance(payload.geometry, f.geometry) <= payload.distance
          );
        }
        break;
      }

      case 'BBOX_QUERY': {
        if (spatialIndex) {
          result = spatialIndex.queryBBox(payload.bbox);
        } else {
          result = payload.features.filter((f: any) => {
            const geom = f.geometry;
            return geom.type === 'Point' &&
              geom.coordinates[0] >= payload.bbox.minX &&
              geom.coordinates[0] <= payload.bbox.maxX &&
              geom.coordinates[1] >= payload.bbox.minY &&
              geom.coordinates[1] <= payload.bbox.maxY;
          });
        }
        break;
      }

      case 'NEAREST_NEIGHBOR': {
        if (spatialIndex) {
          result = spatialIndex.nearestNeighbor(payload.x, payload.y, payload.maxDistance);
        } else {
          // Linear search fallback
          let nearest: any = null;
          let minDist = Infinity;
          for (const f of payload.features) {
            if (f.geometry.type === 'Point') {
              const dx = f.geometry.coordinates[0] - payload.x;
              const dy = f.geometry.coordinates[1] - payload.y;
              const dist = dx * dx + dy * dy;
              if (dist < minDist) {
                minDist = dist;
                nearest = f;
              }
            }
          }
          result = nearest;
        }
        break;
      }

      default:
        throw new Error(`Unknown message type: ${type}`);
    }

    const response: any = { type: `${type}_RESULT`, payload: result, id };
    self.postMessage(response);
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