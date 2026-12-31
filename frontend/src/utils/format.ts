/**
 * Format numbers with appropriate units
 */
export function formatNumber(num: number, options: { precision?: number; compact?: boolean } = {}): string {
  const { precision = 1, compact = false } = options;

  if (compact) {
    if (Math.abs(num) >= 1e12) return (num / 1e12).toFixed(precision) + 'T';
    if (Math.abs(num) >= 1e9) return (num / 1e9).toFixed(precision) + 'B';
    if (Math.abs(num) >= 1e6) return (num / 1e6).toFixed(precision) + 'M';
    if (Math.abs(num) >= 1e3) return (num / 1e3).toFixed(precision) + 'K';
  }

  return num.toLocaleString(undefined, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

/**
 * Format distance with appropriate units
 */
export function formatDistance(meters: number, system: 'metric' | 'imperial' = 'metric'): string {
  if (system === 'imperial') {
    const feet = meters * 3.28084;
    if (feet < 1000) return `${formatNumber(feet, { precision: 0 })} ft`;
    const miles = feet / 5280;
    return `${formatNumber(miles, { precision: 2 })} mi`;
  }

  if (meters < 1000) return `${formatNumber(meters, { precision: 0 })} m`;
  return `${formatNumber(meters / 1000, { precision: 2 })} km`;
}

/**
 * Format area with appropriate units
 */
export function formatArea(squareMeters: number, system: 'metric' | 'imperial' = 'metric'): string {
  if (system === 'imperial') {
    const sqft = squareMeters * 10.7639;
    if (sqft < 43560) return `${formatNumber(sqft, { precision: 0 })} sq ft`;
    const acres = sqft / 43560;
    if (acres < 640) return `${formatNumber(acres, { precision: 2 })} acres`;
    const sqmi = acres / 640;
    return `${formatNumber(sqmi, { precision: 3 })} sq mi`;
  }

  if (squareMeters < 10000) return `${formatNumber(squareMeters, { precision: 0 })} m²`;
  if (squareMeters < 1e6) return `${formatNumber(squareMeters / 10000, { precision: 2 })} ha`;
  return `${formatNumber(squareMeters / 1e6, { precision: 3 })} km²`;
}

/**
 * Format elevation
 */
export function formatElevation(meters: number, system: 'metric' | 'imperial' = 'metric'): string {
  if (system === 'imperial') {
    const feet = meters * 3.28084;
    return `${formatNumber(feet, { precision: 0 })} ft`;
  }
  return `${formatNumber(meters, { precision: 1 })} m`;
}

/**
 * Format coordinate
 */
export function formatCoordinate(
  coord: number,
  isLat: boolean,
  format: 'decimal' | 'dms' | 'ddm' = 'decimal'
): string {
  if (format === 'decimal') return coord.toFixed(6);

  const abs = Math.abs(coord);
  const deg = Math.floor(abs);
  const min = (abs - deg) * 60;

  if (format === 'ddm') {
    return `${deg}°${min.toFixed(4)}'${isLat ? (coord >= 0 ? 'N' : 'S') : (coord >= 0 ? 'E' : 'W')}`;
  }

  const sec = (min - Math.floor(min)) * 60;
  return `${deg}°${Math.floor(min)}'${sec.toFixed(2)}"${isLat ? (coord >= 0 ? 'N' : 'S') : (coord >= 0 ? 'E' : 'W')}`;
}

/**
 * Format file size
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

/**
 * Format duration
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
}

/**
 * Format date/time
 */
export function formatDateTime(date: Date | string, options: Intl.DateTimeFormatOptions = {}): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  });
}

/**
 * Format relative time
 */
export function formatRelativeTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const absDiff = Math.abs(diff);

  if (absDiff < 60000) return 'just now';
  if (absDiff < 3600000) return `${Math.floor(absDiff / 60000)}m ago`;
  if (absDiff < 86400000) return `${Math.floor(absDiff / 3600000)}h ago`;
  if (absDiff < 604800000) return `${Math.floor(absDiff / 86400000)}d ago`;
  return formatDateTime(d);
}

/**
 * Truncate string with ellipsis
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 1) + '…';
}

/**
 * Capitalize first letter
 */
export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Convert camelCase to Title Case
 */
export function camelToTitle(str: string): string {
  return str
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

/**
 * Generate unique ID
 */
export function generateId(prefix: string = ''): string {
  return `${prefix}${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}