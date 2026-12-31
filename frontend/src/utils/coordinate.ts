export interface Coordinate {
  longitude: number;
  latitude: number;
  altitude?: number;
}

export interface BoundingBox {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

export const EARTH_RADIUS = 6371000; // meters
export const MERCATOR_MAX = 20037508.342789244;

/**
 * Convert longitude/latitude to Web Mercator (EPSG:3857)
 */
export function lonLatToMercator(lon: number, lat: number): { x: number; y: number } {
  const x = (lon / 180) * MERCATOR_MAX;
  const latRad = Math.max(-Math.PI / 2 + 1e-10, Math.min(Math.PI / 2 - 1e-10, (lat * Math.PI) / 180));
  const y = Math.log(Math.tan(Math.PI / 4 + latRad / 2)) / (Math.PI / 180) * MERCATOR_MAX / 180;
  return { x, y };
}

/**
 * Convert Web Mercator to longitude/latitude
 */
export function mercatorToLonLat(x: number, y: number): { lon: number; lat: number } {
  const lon = (x / MERCATOR_MAX) * 180;
  const latRad = Math.atan(Math.exp(y / MERCATOR_MAX * Math.PI)) * 2 - Math.PI / 2;
  const lat = (latRad * 180) / Math.PI;
  return { lon, lat };
}

/**
 * Calculate distance between two coordinates (Haversine formula)
 */
export function haversineDistance(coord1: Coordinate, coord2: Coordinate): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(coord2.latitude - coord1.latitude);
  const dLon = toRad(coord2.longitude - coord1.longitude);
  const lat1 = toRad(coord1.latitude);
  const lat2 = toRad(coord2.latitude);

  const a = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS * c;
}

/**
 * Calculate bearing between two coordinates
 */
export function calculateBearing(coord1: Coordinate, coord2: Coordinate): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const dLon = toRad(coord2.longitude - coord1.longitude);
  const lat1 = toRad(coord1.latitude);
  const lat2 = toRad(coord2.latitude);

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const bearing = toDeg(Math.atan2(y, x));
  return (bearing + 360) % 360;
}

/**
 * Calculate destination point given start, bearing, and distance
 */
export function destinationPoint(coord: Coordinate, bearing: number, distance: number): Coordinate {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const angularDistance = distance / EARTH_RADIUS;
  const bearingRad = toRad(bearing);
  const lat1 = toRad(coord.latitude);
  const lon1 = toRad(coord.longitude);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angularDistance) +
      Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearingRad)
  );

  const lon2 = lon1 + Math.atan2(
    Math.sin(bearingRad) * Math.sin(angularDistance) * Math.cos(lat1),
    Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
  );

  return {
    longitude: toDeg(lon2),
    latitude: toDeg(lat2),
    altitude: coord.altitude,
  };
}

/**
 * Format coordinate as DMS (Degrees Minutes Seconds)
 */
export function formatDMS(coord: number, isLat: boolean): string {
  const abs = Math.abs(coord);
  const deg = Math.floor(abs);
  const min = Math.floor((abs - deg) * 60);
  const sec = ((abs - deg - min / 60) * 3600).toFixed(2);
  const dir = isLat ? (coord >= 0 ? 'N' : 'S') : (coord >= 0 ? 'E' : 'W');
  return `${deg}°${min}'${sec}"${dir}`;
}

/**
 * Format coordinate as Decimal Degrees
 */
export function formatDD(coord: number): string {
  return coord.toFixed(6);
}

/**
 * Parse DMS string to decimal degrees
 */
export function parseDMS(dms: string): number {
  const match = dms.match(/(\d+)°(\d+)'([\d.]+)"([NSEW])/);
  if (!match) throw new Error('Invalid DMS format');
  const [, deg, min, sec, dir] = match;
  let decimal = parseFloat(deg) + parseFloat(min) / 60 + parseFloat(sec) / 3600;
  if (dir === 'S' || dir === 'W') decimal = -decimal;
  return decimal;
}

/**
 * Check if a point is inside a bounding box
 */
export function pointInBBox(point: Coordinate, bbox: BoundingBox): boolean {
  return (
    point.longitude >= bbox.minLon &&
    point.longitude <= bbox.maxLon &&
    point.latitude >= bbox.minLat &&
    point.latitude <= bbox.maxLat
  );
}

/**
 * Expand bounding box by a factor
 */
export function expandBBox(bbox: BoundingBox, factor: number): BoundingBox {
  const width = bbox.maxLon - bbox.minLon;
  const height = bbox.maxLat - bbox.minLat;
  const padLon = width * factor;
  const padLat = height * factor;
  return {
    minLon: bbox.minLon - padLon,
    minLat: bbox.minLat - padLat,
    maxLon: bbox.maxLon + padLon,
    maxLat: bbox.maxLat + padLat,
  };
}

/**
 * Calculate bounding box from array of coordinates
 */
export function coordsToBBox(coords: Coordinate[]): BoundingBox {
  if (coords.length === 0) throw new Error('Empty coordinate array');
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  for (const c of coords) {
    minLon = Math.min(minLon, c.longitude);
    minLat = Math.min(minLat, c.latitude);
    maxLon = Math.max(maxLon, c.longitude);
    maxLat = Math.max(maxLat, c.latitude);
  }
  return { minLon, minLat, maxLon, maxLat };
}