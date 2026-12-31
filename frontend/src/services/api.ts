/**
 * API Service for SPATIAL Frontend
 * Provides typed API client with base URL configuration
 */

import type { GeoJSON } from '../types';

// Use Vite env variable with fallback
const getApiBaseUrl = (): string => {
  // @ts-ignore - Vite injects this at build time
  return (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '/api/v1';
};

const API_BASE_URL = getApiBaseUrl();

interface RequestOptions extends RequestInit {
  params?: Record<string, string>;
  baseUrl?: string;
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  private buildUrl(endpoint: string, params?: Record<string, string>): string {
    const url = new URL(`${this.baseUrl}${endpoint}`, window.location.origin);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.append(key, value);
      });
    }
    return url.toString();
  }

  async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { params, ...fetchOptions } = options;
    const url = this.buildUrl(endpoint, params);
    
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...fetchOptions.headers,
      },
      ...fetchOptions,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
      throw new Error(error.detail || `HTTP ${response.status}`);
    }

    return response.json();
  }

  // Terrain API
  async getElevation(coordinates: Array<{ longitude: number; latitude: number }>, dataset?: string) {
    return this.request('/terrain/elevation', {
      method: 'POST',
      body: JSON.stringify({ coordinates, dataset }),
    });
  }

  async getPointElevation(lon: number, lat: number, dataset?: string) {
    return this.request(`/terrain/elevation/point`, {
      params: { lon: String(lon), lat: String(lat), dataset: dataset ?? '' },
    });
  }

  async getElevationProfile(
    lon1: number, lat1: number, 
    lon2: number, lat2: number, 
    samples?: number, dataset?: string
  ) {
    return this.request('/terrain/profile', {
      params: { 
        lon1: String(lon1), lat1: String(lat1),
        lon2: String(lon2), lat2: String(lat2),
        samples: String(samples || 100),
        dataset: dataset ?? 'auto',
      },
    });
  }

  async getTerrainTile(z: number, x: number, y: number) {
    return this.request(`/terrain/tile/${z}/${x}/${y}`);
  }

  async getTerrainTileData(z: number, x: number, y: number) {
    return this.request(`/terrain/tile-data/${z}/${x}/${y}`);
  }

  async getTerrainProviders() {
    return this.request('/terrain/providers');
  }

  // Buildings API
  async queryBuildings(bbox: number[], source: string = 'osm', useCache: boolean = true) {
    return this.request('/buildings/query', {
      method: 'POST',
      body: JSON.stringify({ bbox, source, use_cache: useCache }),
    });
  }

  async getBuilding(buildingId: string) {
    return this.request(`/buildings/${buildingId}`);
  }

  async getBuildingStats(bbox: number[]) {
    const [minLon, minLat, maxLon, maxLat] = bbox;
    return this.request('/buildings/stats/summary', {
      params: { minLon: String(minLon), minLat: String(minLat), maxLon: String(maxLon), maxLat: String(maxLat) },
    });
  }

  // Analysis API
  async measureDistance(coordinates: Array<{ longitude: number; latitude: number }>, units: 'metric' | 'imperial' = 'metric') {
    return this.request('/analysis/distance', {
      method: 'POST',
      body: JSON.stringify({ coordinates, units }),
    });
  }

  async measureArea(geometry: GeoJSON.Geometry, units: 'metric' | 'imperial' = 'metric') {
    return this.request('/analysis/area', {
      method: 'POST',
      body: JSON.stringify({ geometry, units }),
    });
  }

  async pointInPolygon(point: { longitude: number; latitude: number }, polygon: GeoJSON.Geometry) {
    return this.request('/analysis/point-in-polygon', {
      method: 'POST',
      body: JSON.stringify({ point, polygon }),
    });
  }

  async bufferGeometry(geometry: GeoJSON.Geometry, distance: number, units: string = 'meters') {
    return this.request('/analysis/buffer', {
      method: 'POST',
      body: JSON.stringify({ geometry, distance, units }),
    });
  }

  async simplifyGeometry(geometry: GeoJSON.Geometry, tolerance: number, preserveTopology: boolean = true) {
    return this.request('/analysis/simplify', {
      method: 'POST',
      body: JSON.stringify({ geometry, tolerance, preserve_topology: preserveTopology }),
    });
  }

  // Geocoding API
  async searchLocations(query: string, limit?: number, bbox?: number[]) {
    return this.request('/geocoding/search', {
      params: { 
        q: query, 
        limit: String(limit || 10),
        bbox: bbox?.join(',') ?? '',
      },
    });
  }

  async reverseGeocode(lon: number, lat: number, zoom?: number) {
    return this.request('/geocoding/reverse', {
      params: { lon: String(lon), lat: String(lat), zoom: String(zoom || 18) },
    });
  }

  // Projects API
  async getProjects() {
    return this.request('/projects');
  }

  async getProject(projectId: string) {
    return this.request(`/projects/${projectId}`);
  }

  async createProject(project: any) {
    return this.request('/projects', {
      method: 'POST',
      body: JSON.stringify(project),
    });
  }

  async updateProject(projectId: string, updates: any) {
    return this.request(`/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  }

  async deleteProject(projectId: string) {
    return this.request(`/projects/${projectId}`, {
      method: 'DELETE',
    });
  }

  // Import API
  async importFile(file: File, projectId: string, layerName?: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('project_id', projectId);
    if (layerName) formData.append('layer_name', layerName);
    
    return this.request('/import/file', {
      method: 'POST',
      body: formData,
      headers: {}, // Let browser set Content-Type for FormData
    });
  }

  // Health check
  async healthCheck() {
    return this.request('/health', { baseUrl: '' }); // Use root URL
  }
}

// Export singleton instance
export const api = new ApiClient();

// Export class for testing
export { ApiClient };