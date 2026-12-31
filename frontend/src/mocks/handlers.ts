import { http, HttpResponse, PathParams } from 'msw';
import type { GeoJSON } from '../types';

interface TileParams extends PathParams {
  zoom: string;
  x: string;
  y: string;
}

interface ProjectParams extends PathParams {
  id: string;
}

interface BuildingsQueryBody {
  bbox: number[];
}

interface ElevationProfileBody {
  coordinates: number[][];
}

// Mock terrain tile data
const generateMockTile = (x: number, y: number, z: number, resolution = 64) => {
  const data = new Float32Array(resolution * resolution);
  for (let i = 0; i < resolution; i++) {
    for (let j = 0; j < resolution; j++) {
      const wx = (x * resolution + j) / (1 << z);
      const wy = (y * resolution + i) / (1 << z);
      let elevation = 0;
      for (let octave = 0; octave < 4; octave++) {
        const freq = Math.pow(2, octave) * 0.01;
        const amp = Math.pow(0.5, octave) * 200;
        elevation += Math.sin(wx * freq + wy * freq) * amp;
      }
      data[i * resolution + j] = elevation;
    }
  }
  return {
    x, y, z,
    width: resolution,
    height: resolution,
    minElevation: -100,
    maxElevation: 2000,
    noDataValue: -32768,
    source: 'procedural',
    data: Array.from(data),
  };
};

// Mock building data
const generateMockBuildings = (bbox: number[]) => {
  const count = 50;
  const buildings = [];
  for (let i = 0; i < count; i++) {
    const lon = bbox[0] + Math.random() * (bbox[2] - bbox[0]);
    const lat = bbox[1] + Math.random() * (bbox[3] - bbox[1]);
    const height = 5 + Math.random() * 50;
    const w = 20 + Math.random() * 40;
    const d = 20 + Math.random() * 40;
    buildings.push({
      id: `building-${i}`,
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [lon - w/2/111000, lat - d/2/111000],
          [lon + w/2/111000, lat - d/2/111000],
          [lon + w/2/111000, lat + d/2/111000],
          [lon - w/2/111000, lat + d/2/111000],
          [lon - w/2/111000, lat - d/2/111000],
        ]],
      },
      height,
      minHeight: 0,
      levels: Math.floor(height / 3),
      type: Math.random() > 0.5 ? 'residential' : 'commercial',
      name: null,
      source: 'estimated',
      confidence: 0.7,
    });
  }
  return buildings;
};

export const handlers = [
  // Terrain tile endpoint
  http.get('/api/v1/terrain/tile-data/:zoom/:x/:y', ({ params }: { params: TileParams }) => {
    const { zoom, x, y } = params;
    const z = parseInt(zoom);
    const tileX = parseInt(x);
    const tileY = parseInt(y);
    const resolution = z > 12 ? 128 : z > 10 ? 64 : 32;
    return HttpResponse.json(generateMockTile(tileX, tileY, z, resolution));
  }),

  // Buildings query endpoint
  http.post('/api/v1/buildings/query', async ({ request }: { request: Request }) => {
    const body = await request.json() as BuildingsQueryBody;
    const buildings = generateMockBuildings(body.bbox);
    return HttpResponse.json({ buildings });
  }),

  // Geocoding endpoint
  http.get('/api/v1/geocode', ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const query = url.searchParams.get('q') || '';
    const results = [
      {
        id: '1',
        name: 'Sarajevo',
        displayName: 'Sarajevo, Bosnia and Herzegovina',
        coordinate: { longitude: 18.4131, latitude: 43.8563 },
        type: 'city',
        importance: 0.8,
      },
      {
        id: '2',
        name: 'Mostar',
        displayName: 'Mostar, Bosnia and Herzegovina',
        coordinate: { longitude: 17.8078, latitude: 43.3438 },
        type: 'city',
        importance: 0.6,
      },
    ].filter(r => r.name.toLowerCase().includes(query.toLowerCase()));
    return HttpResponse.json({ results });
  }),

  // Reverse geocoding
  http.get('/api/v1/reverse-geocode', ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const lon = parseFloat(url.searchParams.get('lon') || '0');
    const lat = parseFloat(url.searchParams.get('lat') || '0');
    return HttpResponse.json({
      results: [{
        id: '1',
        name: 'Sarajevo',
        displayName: `Location near ${lon.toFixed(4)}, ${lat.toFixed(4)}`,
        coordinate: { longitude: lon, latitude: lat },
        type: 'place',
        importance: 0.5,
      }],
    });
  }),

  // Elevation profile
  http.post('/api/v1/elevation/profile', async ({ request }: { request: Request }) => {
    const { coordinates } = await request.json() as ElevationProfileBody;
    const profile = coordinates.map(([lon, lat], i) => ({
      distance: i * 100,
      elevation: 500 + Math.sin(i * 0.1) * 200 + Math.random() * 50,
      coordinate: { longitude: lon, latitude: lat, altitude: 0 },
    }));
    return HttpResponse.json({ profile });
  }),

  // Projects export (mock)
  http.get('/api/v1/projects/:id/export', ({ params }: { params: ProjectParams }) => {
    const { id } = params;
    return HttpResponse.json({
      version: '1.0',
      exportedAt: new Date().toISOString(),
      project: {
        id,
        name: 'Mock Project',
        description: 'Exported from MSW mock',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        cameraState: { position: [0, 100000, 0], target: [0, 0, 0], zoom: 1, bearing: 0, pitch: -90 },
        viewportState: { center: { longitude: 18.4131, latitude: 43.8563 }, zoom: 4, bearing: 0, pitch: 0 },
        layers: [],
        annotations: [],
        measurements: [],
        metadata: { author: 'SPATIAL User', tags: [], extent: { minLon: -180, minLat: -90, maxLon: 180, maxLat: 90 }, version: 1 },
      },
    });
  }),
];

// Worker-specific handlers (same API)
export const workerHandlers = [...handlers];