import { Coordinate, BoundingBox } from './coordinate';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateCoordinate(coord: unknown): ValidationResult {
  const errors: string[] = [];

  if (!coord || typeof coord !== 'object') {
    errors.push('Coordinate must be an object');
    return { valid: false, errors };
  }

  const c = coord as Record<string, unknown>;

  if (typeof c.longitude !== 'number' || Number.isNaN(c.longitude)) {
    errors.push('Longitude must be a number');
  } else if (c.longitude < -180 || c.longitude > 180) {
    errors.push('Longitude must be between -180 and 180');
  }

  if (typeof c.latitude !== 'number' || Number.isNaN(c.latitude)) {
    errors.push('Latitude must be a number');
  } else if (c.latitude < -90 || c.latitude > 90) {
    errors.push('Latitude must be between -90 and 90');
  }

  if (c.altitude !== undefined && (typeof c.altitude !== 'number' || Number.isNaN(c.altitude))) {
    errors.push('Altitude must be a number if provided');
  }

  return { valid: errors.length === 0, errors };
}

export function validateBoundingBox(bbox: unknown): ValidationResult {
  const errors: string[] = [];

  if (!bbox || typeof bbox !== 'object') {
    errors.push('Bounding box must be an object');
    return { valid: false, errors };
  }

  const b = bbox as Record<string, unknown>;

  const required = ['minLon', 'minLat', 'maxLon', 'maxLat'];
  for (const key of required) {
    if (typeof b[key] !== 'number' || Number.isNaN(b[key])) {
      errors.push(`${key} must be a number`);
    }
  }

  if (b.minLon !== undefined && b.maxLon !== undefined && b.minLon > b.maxLon) {
    errors.push('minLon must be less than or equal to maxLon');
  }
  if (b.minLat !== undefined && b.maxLat !== undefined && b.minLat > b.maxLat) {
    errors.push('minLat must be less than or equal to maxLat');
  }

  if (b.minLon !== undefined && (b.minLon < -180 || b.minLon > 180)) {
    errors.push('minLon must be between -180 and 180');
  }
  if (b.maxLon !== undefined && (b.maxLon < -180 || b.maxLon > 180)) {
    errors.push('maxLon must be between -180 and 180');
  }
  if (b.minLat !== undefined && (b.minLat < -90 || b.minLat > 90)) {
    errors.push('minLat must be between -90 and 90');
  }
  if (b.maxLat !== undefined && (b.maxLat < -90 || b.maxLat > 90)) {
    errors.push('maxLat must be between -90 and 90');
  }

  return { valid: errors.length === 0, errors };
}

export function validateGeoJSONFeature(feature: unknown): ValidationResult {
  const errors: string[] = [];

  if (!feature || typeof feature !== 'object') {
    errors.push('Feature must be an object');
    return { valid: false, errors };
  }

  const f = feature as Record<string, unknown>;

  if (f.type !== 'Feature') {
    errors.push('Feature type must be "Feature"');
  }

  if (!f.geometry || typeof f.geometry !== 'object') {
    errors.push('Feature must have a geometry object');
  } else {
    const geom = f.geometry as Record<string, unknown>;
    if (!geom.type || typeof geom.type !== 'string') {
      errors.push('Geometry must have a type');
    } else if (!['Point', 'LineString', 'Polygon', 'MultiPoint', 'MultiLineString', 'MultiPolygon', 'GeometryCollection'].includes(geom.type as string)) {
      errors.push('Invalid geometry type');
    }

    if (!geom.coordinates) {
      errors.push('Geometry must have coordinates');
    }
  }

  if (f.properties !== undefined && (f.properties === null || typeof f.properties !== 'object')) {
    errors.push('Properties must be an object or undefined');
  }

  return { valid: errors.length === 0, errors };
}

export function validateGeoJSONFeatureCollection(fc: unknown): ValidationResult {
  const errors: string[] = [];

  if (!fc || typeof fc !== 'object') {
    errors.push('FeatureCollection must be an object');
    return { valid: false, errors };
  }

  const f = fc as Record<string, unknown>;

  if (f.type !== 'FeatureCollection') {
    errors.push('Type must be "FeatureCollection"');
  }

  if (!Array.isArray(f.features)) {
    errors.push('Features must be an array');
  } else {
    f.features.forEach((feature, index) => {
      const result = validateGeoJSONFeature(feature);
      if (!result.valid) {
        errors.push(`Feature ${index}: ${result.errors.join(', ')}`);
      }
    });
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Sanitize coordinate to valid range
 */
export function sanitizeCoordinate(coord: Coordinate): Coordinate {
  return {
    longitude: Math.max(-180, Math.min(180, coord.longitude)),
    latitude: Math.max(-90, Math.min(90, coord.latitude)),
    altitude: coord.altitude !== undefined ? Math.max(-11000, Math.min(50000, coord.altitude)) : undefined,
  };
}

/**
 * Clamp bounding box to world bounds
 */
export function clampBoundingBox(bbox: BoundingBox): BoundingBox {
  return {
    minLon: Math.max(-180, Math.min(180, bbox.minLon)),
    minLat: Math.max(-90, Math.min(90, bbox.minLat)),
    maxLon: Math.max(-180, Math.min(180, bbox.maxLon)),
    maxLat: Math.max(-90, Math.min(90, bbox.maxLat)),
  };
}