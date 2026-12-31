/// <reference lib="webworker" />

import type { DataProcessingMessage, DataProcessingResponse } from './types';

// Parse GeoJSON
function parseGeoJSON(json: string): any {
  const data = JSON.parse(json);
  if (data.type === 'FeatureCollection') {
    return data;
  }
  if (data.type === 'Feature') {
    return { type: 'FeatureCollection', features: [data] };
  }
  return { type: 'FeatureCollection', features: [] };
}

// Parse CSV
function parseCSV(csv: string, options: { delimiter?: string; hasHeader?: boolean } = {}): any[] {
  const { delimiter = ',', hasHeader = true } = options;
  const lines = csv.trim().split('\n');
  if (lines.length === 0) return [];

  const headers = hasHeader ? lines[0].split(delimiter).map(h => h.trim()) : null;
  const start = hasHeader ? 1 : 0;
  const results: any[] = [];

  for (let i = start; i < lines.length; i++) {
    const values = lines[i].split(delimiter).map(v => v.trim());
    if (values.length === 0) continue;

    const obj: any = {};
    if (headers) {
      headers.forEach((h, idx) => {
        obj[h] = values[idx] || '';
      });
    } else {
      values.forEach((v, idx) => {
        obj[`col${idx}`] = v;
      });
    }
    results.push(obj);
  }
  return results;
}

// Filter features
function filterFeatures(
  features: any[],
  filter: { property: string; operator: string; value: any }[]
): any[] {
  return features.filter(f => {
    return filter.every(filt => {
      const prop = f.properties?.[filt.property];
      if (prop === undefined) return false;

      switch (filt.operator) {
        case '=': return prop === filt.value;
        case '!=': return prop !== filt.value;
        case '>': return prop > filt.value;
        case '>=': return prop >= filt.value;
        case '<': return prop < filt.value;
        case '<=': return prop <= filt.value;
        case 'in': return Array.isArray(filt.value) && filt.value.includes(prop);
        case 'contains': return String(prop).includes(String(filt.value));
        case 'startsWith': return String(prop).startsWith(String(filt.value));
        case 'endsWith': return String(prop).endsWith(String(filt.value));
        case 'regex': return new RegExp(filt.value).test(String(prop));
        default: return false;
      }
    });
  });
}

// Aggregate features
function aggregateFeatures(
  features: any[],
  groupBy: string,
  aggregations: { property: string; operation: string }[]
): any[] {
  const groups = new Map<string, any[]>();

  for (const f of features) {
    const key = f.properties?.[groupBy] || 'null';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(f);
  }

  const results: any[] = [];
  for (const [key, group] of groups.entries()) {
    const result: any = { [groupBy]: key, count: group.length };

    for (const agg of aggregations) {
      const values = group.map(f => f.properties?.[agg.property]).filter(v => v !== undefined);
      if (values.length === 0) {
        result[`${agg.property}_${agg.operation}`] = null;
        continue;
      }

      switch (agg.operation) {
        case 'sum': result[`${agg.property}_sum`] = values.reduce((a, b) => a + b, 0); break;
        case 'avg': result[`${agg.property}_avg`] = values.reduce((a, b) => a + b, 0) / values.length; break;
        case 'min': result[`${agg.property}_min`] = Math.min(...values); break;
        case 'max': result[`${agg.property}_max`] = Math.max(...values); break;
        case 'count': result[`${agg.property}_count`] = values.length; break;
        case 'stddev': {
          const mean = values.reduce((a, b) => a + b, 0) / values.length;
          const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
          result[`${agg.property}_stddev`] = Math.sqrt(variance);
          break;
        }
      }
    }
    results.push(result);
  }
  return results;
}

// Transform coordinates
function transformCoordinates(
  features: any[],
  transform: (coord: { x: number; y: number; z?: number }) => { x: number; y: number; z?: number }
): any[] {
  return features.map(f => {
    if (!f.geometry) return f;

    const newGeom = { ...f.geometry };
    if (f.geometry.type === 'Point') {
      const [x, y, z] = f.geometry.coordinates;
      const transformed = transform({ x, y, z });
      newGeom.coordinates = [transformed.x, transformed.y, transformed.z];
    } else if (f.geometry.type === 'LineString' || f.geometry.type === 'MultiPoint') {
      newGeom.coordinates = f.geometry.coordinates.map((c: number[]) =>
        transform({ x: c[0], y: c[1], z: c[2] })
      );
    } else if (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiLineString') {
      newGeom.coordinates = f.geometry.coordinates.map((ring: number[][]) =>
        ring.map((c: number[]) => transform({ x: c[0], y: c[1], z: c[2] }))
      );
    } else if (f.geometry.type === 'MultiPolygon') {
      newGeom.coordinates = f.geometry.coordinates.map((polygon: number[][][]) =>
        polygon.map((ring: number[][]) =>
          ring.map((c: number[]) => transform({ x: c[0], y: c[1], z: c[2] }))
        )
      );
    }
    return { ...f, geometry: newGeom };
  });
}

// Convert CRS (simplified - real implementation would use proj4)
function convertCRS(
  features: any[],
  fromCRS: string,
  toCRS: string
): any[] {
  // This is a placeholder - real CRS conversion requires proj4js
  console.warn(`CRS conversion from ${fromCRS} to ${toCRS} not fully implemented`);
  return features;
}

self.onmessage = (event: MessageEvent<any>) => {
  const { type, payload, id } = event.data as { type: string; payload: any; id: string };

  try {
    let result: any;

    switch (type) {
      case 'PARSE_GEOJSON': {
        result = parseGeoJSON(payload.json);
        break;
      }

      case 'PARSE_CSV': {
        result = parseCSV(payload.csv, payload.options);
        break;
      }

      case 'FILTER_FEATURES': {
        result = filterFeatures(payload.features, payload.filter);
        break;
      }

      case 'AGGREGATE': {
        result = aggregateFeatures(payload.features, payload.groupBy, payload.aggregations);
        break;
      }

      case 'TRANSFORM': {
        result = transformCoordinates(payload.features, payload.transform);
        break;
      }

      case 'CONVERT_CRS': {
        result = convertCRS(payload.features, payload.fromCRS, payload.toCRS);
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