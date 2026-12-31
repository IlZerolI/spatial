import { describe, it, expect } from 'vitest';
import {
  lonLatToMercator,
  mercatorToLonLat,
  haversineDistance,
  calculateBearing,
  destinationPoint,
  formatDMS,
  formatDD,
  parseDMS,
  pointInBBox,
  expandBBox,
  coordsToBBox,
} from './coordinate';

describe('Coordinate Utilities', () => {
  describe('lonLatToMercator', () => {
    it('should convert equator point correctly', () => {
      const result = lonLatToMercator(0, 0);
      expect(result.x).toBeCloseTo(0, 5);
      expect(result.y).toBeCloseTo(0, 5);
    });

    it('should convert prime meridian correctly', () => {
      const result = lonLatToMercator(0, 45);
      expect(result.x).toBeCloseTo(0, 5);
      expect(result.y).toBeGreaterThan(0);
    });
  });

  describe('mercatorToLonLat', () => {
    it('should convert origin correctly', () => {
      const result = mercatorToLonLat(0, 0);
      expect(result.lon).toBeCloseTo(0, 5);
      expect(result.lat).toBeCloseTo(0, 5);
    });

    it('should be inverse of lonLatToMercator', () => {
      const original = { lon: -74.006, lat: 40.7128 };
      const mercator = lonLatToMercator(original.lon, original.lat);
      const result = mercatorToLonLat(mercator.x, mercator.y);
      expect(result.lon).toBeCloseTo(original.lon, 3);
      expect(result.lat).toBeCloseTo(original.lat, 3);
    });
  });

  describe('haversineDistance', () => {
    it('should calculate NYC to LA distance correctly', () => {
      const nyc = { longitude: -74.006, latitude: 40.7128 };
      const la = { longitude: -118.2437, latitude: 34.0522 };
      const distance = haversineDistance(nyc, la);
      expect(distance).toBeCloseTo(3935750, -3); // ~3936 km
    });

    it('should return 0 for same point', () => {
      const point = { longitude: 0, latitude: 0 };
      expect(haversineDistance(point, point)).toBe(0);
    });

    it('should be symmetric', () => {
      const a = { longitude: 10, latitude: 20 };
      const b = { longitude: 30, latitude: 40 };
      expect(haversineDistance(a, b)).toBe(haversineDistance(b, a));
    });
  });

  describe('calculateBearing', () => {
    it('should calculate bearing from north', () => {
      const north = { longitude: 0, latitude: 10 };
      const south = { longitude: 0, latitude: 0 };
      expect(calculateBearing(north, south)).toBeCloseTo(180, 1);
    });

    it('should calculate bearing from east', () => {
      const east = { longitude: 10, latitude: 0 };
      const west = { longitude: 0, latitude: 0 };
      expect(calculateBearing(east, west)).toBeCloseTo(270, 1);
    });
  });

  describe('destinationPoint', () => {
    it('should calculate point at distance and bearing', () => {
      const start = { longitude: 0, latitude: 0 };
      const dest = destinationPoint(start, 90, 111319); // 1 degree east at equator
      expect(dest.longitude).toBeCloseTo(1, 2);
      expect(dest.latitude).toBeCloseTo(0, 2);
    });
  });

  describe('formatDMS', () => {
    it('should format latitude correctly', () => {
      expect(formatDMS(40.7128, true)).toBe('40°42\'46.08"N');
      expect(formatDMS(-74.006, true)).toBe('74°0\'21.60"S');
    });

    it('should format longitude correctly', () => {
      expect(formatDMS(-74.006, false)).toBe('74°0\'21.60"W');
      expect(formatDMS(118.2437, false)).toBe('118°14\'37.32"E');
    });
  });

  describe('formatDD', () => {
    it('should format to 6 decimal places', () => {
      expect(formatDD(40.7128)).toBe('40.712800');
      expect(formatDD(-74.006)).toBe('-74.006000');
    });
  });

  describe('parseDMS', () => {
    it('should parse DMS string correctly', () => {
      expect(parseDMS('40°42\'46.08"N')).toBeCloseTo(40.7128, 4);
      expect(parseDMS('74°0\'21.60"W')).toBeCloseTo(-74.006, 4);
    });

    it('should throw on invalid format', () => {
      expect(() => parseDMS('invalid')).toThrow('Invalid DMS format');
    });
  });

  describe('pointInBBox', () => {
    it('should return true for point inside', () => {
      const bbox = { minLon: -10, minLat: -10, maxLon: 10, maxLat: 10 };
      const point = { longitude: 0, latitude: 0 };
      expect(pointInBBox(point, bbox)).toBe(true);
    });

    it('should return false for point outside', () => {
      const bbox = { minLon: -10, minLat: -10, maxLon: 10, maxLat: 10 };
      const point = { longitude: 20, latitude: 20 };
      expect(pointInBBox(point, bbox)).toBe(false);
    });

    it('should return true for point on edge', () => {
      const bbox = { minLon: -10, minLat: -10, maxLon: 10, maxLat: 10 };
      const point = { longitude: 10, latitude: 0 };
      expect(pointInBBox(point, bbox)).toBe(true);
    });
  });

  describe('expandBBox', () => {
    it('should expand bbox by factor', () => {
      const bbox = { minLon: -10, minLat: -10, maxLon: 10, maxLat: 10 };
      const expanded = expandBBox(bbox, 0.5);
      expect(expanded.minLon).toBe(-20);
      expect(expanded.maxLon).toBe(20);
      expect(expanded.minLat).toBe(-20);
      expect(expanded.maxLat).toBe(20);
    });
  });

  describe('coordsToBBox', () => {
    it('should calculate bbox from coordinates', () => {
      const coords = [
        { longitude: -10, latitude: -5 },
        { longitude: 5, latitude: 10 },
        { longitude: 0, latitude: 0 },
      ];
      const bbox = coordsToBBox(coords);
      expect(bbox.minLon).toBe(-10);
      expect(bbox.maxLon).toBe(5);
      expect(bbox.minLat).toBe(-5);
      expect(bbox.maxLat).toBe(10);
    });

    it('should throw on empty array', () => {
      expect(() => coordsToBBox([])).toThrow('Empty coordinate array');
    });
  });
});