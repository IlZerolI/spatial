import { describe, it, expect } from 'vitest';
import {
  formatNumber,
  formatDistance,
  formatArea,
  formatElevation,
  formatCoordinate,
  formatFileSize,
  formatDuration,
  formatDateTime,
  formatRelativeTime,
  truncate,
  capitalize,
  camelToTitle,
  generateId,
} from './format';

describe('Format Utilities', () => {
  describe('formatNumber', () => {
    it('should format with default precision', () => {
      expect(formatNumber(1234.567)).toBe('1,234.6');
    });

    it('should format with custom precision', () => {
      expect(formatNumber(1234.567, { precision: 2 })).toBe('1,234.57');
    });

    it('should format compact', () => {
      expect(formatNumber(1500, { compact: true })).toBe('1.5K');
      expect(formatNumber(1500000, { compact: true })).toBe('1.5M');
      expect(formatNumber(1500000000, { compact: true })).toBe('1.5B');
    });
  });

  describe('formatDistance', () => {
    it('should format metric distances', () => {
      expect(formatDistance(500, 'metric')).toBe('500 m');
      expect(formatDistance(1500, 'metric')).toBe('1.50 km');
      expect(formatDistance(150000, 'metric')).toBe('150.00 km');
    });

    it('should format imperial distances', () => {
      // 500m = 1640ft > 1000ft threshold, so converts to miles
      expect(formatDistance(500, 'imperial')).toContain('mi');
      // 100m = 328ft < 1000ft threshold, so stays in feet
      expect(formatDistance(100, 'imperial')).toContain('ft');
      expect(formatDistance(5280, 'imperial')).toContain('mi');
    });
  });

  describe('formatArea', () => {
    it('should format metric areas', () => {
      expect(formatArea(500, 'metric')).toBe('500 m²');
      expect(formatArea(15000, 'metric')).toBe('1.50 ha');
      expect(formatArea(1500000, 'metric')).toBe('1.500 km²');
    });

    it('should format imperial areas', () => {
      expect(formatArea(500, 'imperial')).toContain('sq ft');
      expect(formatArea(43560, 'imperial')).toContain('acres');
    });
  });

  describe('formatElevation', () => {
    it('should format metric elevations', () => {
      expect(formatElevation(1500.5, 'metric')).toBe('1,500.5 m');
    });

    it('should format imperial elevations', () => {
      expect(formatElevation(1500, 'imperial')).toContain('ft');
    });
  });

  describe('formatCoordinate', () => {
    it('should format decimal degrees', () => {
      expect(formatCoordinate(40.7128, true, 'decimal')).toBe('40.712800');
      expect(formatCoordinate(-74.006, false, 'decimal')).toBe('-74.006000');
    });

    it('should format DMS', () => {
      expect(formatCoordinate(40.7128, true, 'dms')).toBe('40°42\'46.08"N');
    });

    it('should format DDM', () => {
      expect(formatCoordinate(40.7128, true, 'ddm')).toMatch(/^40°\d+\.\d+'N$/);
    });
  });

  describe('formatFileSize', () => {
    it('should format bytes', () => {
      expect(formatFileSize(500)).toBe('500 B');
      expect(formatFileSize(1500)).toBe('1.5 KB');
      // 1500000 bytes = 1.43 MB (1024-based)
      expect(formatFileSize(1500000)).toMatch(/1\.[45] MB/);
      // 1500000000 bytes = 1.40 GB (1024-based)
      expect(formatFileSize(1500000000)).toBe('1.40 GB');
    });
  });

  describe('formatDuration', () => {
    it('should format milliseconds', () => {
      expect(formatDuration(500)).toBe('500ms');
      expect(formatDuration(1500)).toBe('1.5s');
      expect(formatDuration(65000)).toBe('1m 5s');
      expect(formatDuration(3665000)).toBe('1h 1m');
    });
  });

  describe('formatDateTime', () => {
    it('should format date string', () => {
      const result = formatDateTime('2024-01-15T10:30:00Z');
      expect(result).toContain('2024');
      expect(result).toContain('Jan');
    });
  });

  describe('formatRelativeTime', () => {
    it('should format recent times', () => {
      const now = new Date();
      const minuteAgo = new Date(now.getTime() - 60000);
      expect(formatRelativeTime(minuteAgo)).toContain('m ago');
    });
  });

  describe('truncate', () => {
    it('should truncate long strings', () => {
      expect(truncate('Hello World', 8)).toBe('Hello W…');
    });

    it('should not truncate short strings', () => {
      expect(truncate('Hi', 10)).toBe('Hi');
    });
  });

  describe('capitalize', () => {
    it('should capitalize first letter', () => {
      expect(capitalize('hello')).toBe('Hello');
      expect(capitalize('HELLO')).toBe('HELLO');
    });
  });

  describe('camelToTitle', () => {
    it('should convert camelCase to Title Case', () => {
      expect(camelToTitle('camelCase')).toBe('Camel Case');
      expect(camelToTitle('thisIsATest')).toBe('This Is A Test');
    });
  });

  describe('generateId', () => {
    it('should generate unique IDs', () => {
      const id1 = generateId('test_');
      const id2 = generateId('test_');
      expect(id1).toMatch(/^test_\d+-/);
      expect(id2).toMatch(/^test_\d+-/);
      expect(id1).not.toBe(id2);
    });
  });
});