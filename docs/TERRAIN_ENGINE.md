# SPATIAL — Terrain Engine Documentation

## Overview

The SPATIAL terrain engine provides real-time 3D terrain visualization using real elevation data from multiple sources. It implements a tile-based Level of Detail (LOD) system with progressive loading, frustum culling, and GPU-efficient rendering.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Terrain Engine                            │
├─────────────────────────────────────────────────────────────┤
│  Frontend (React Three Fiber)        Backend (FastAPI)      │
│  ┌─────────────────────────────┐    ┌─────────────────────┐ │
│  │ TerrainTileManager          │◄──►│ TerrainProviderReg. │ │
│  │  - LOD calculation          │    │  - CopernicusDEM    │ │
│  │  - Tile loading/caching     │    │  - SRTMProvider     │ │
│  │  - Frustum culling          │    │  - ProceduralFallback│ │
│  │  - Mesh rendering           │    │  - Rasterio COG read│ │
│  └─────────────────────────────┘    └─────────────────────┘ │
│           ▲                                    ▲             │
│           └────────── Cache ───────────────────┘             │
│                  (Memory + File)                             │
└─────────────────────────────────────────────────────────────┘
```

### Implemented Provider Chain

The `TerrainProviderRegistry` (`backend/app/services/terrain_provider.py`) implements a fallback chain:

1. **CopernicusDEMProvider** - Reads local Cloud Optimized GeoTIFF files from `data/copernicus_dem/` using `rasterio`. Supports batch elevation queries with tile grouping for efficiency.
2. **SRTMProvider** - Fallback provider (currently returns simulated data, ready for local SRTM files)
3. **ProceduralTerrainProvider** - Explicit fallback, clearly labeled as generated visualization only

Each provider implements:
- `get_elevation(lon, lat)` - Single point sampling with confidence
- `get_elevations(coordinates)` - Batch sampling with tile grouping
- `get_tile(x, y, z)` - Web Mercator XYZ tile generation (256x256 grid)
- `supports_region(bbox)` - Coverage checking
- `get_metadata()` - Provider info, license, limitations

## Data Sources

### Primary: Copernicus DEM 30m (GLO-30)

- **Source:** AWS S3 `copernicus-dem-30m`
- **Format:** Cloud Optimized GeoTIFF (COG)
- **Resolution:** 30m (1 arc-second)
- **Coverage:** 60°N to 56°S
- **Tile Scheme:** 1°×1° tiles, Web Mercator for rendering

### Fallback: SRTM 30m / 90m

- **Source:** OpenTopography API / NASA EarthData
- **Format:** GeoTIFF (hgt)
- **Resolution:** 30m (US) / 90m (Global)

### On-Demand: OpenTopography

- **API:** `https://portal.opentopography.org/API/globaldem`
- **Datasets:** Copernicus, SRTM, ALOS, NASADEM
- **Authentication:** API key required for high-res

## Tile System

### Web Mercator Tile Pyramid

| Zoom | Tile Size (deg) | Tile Size (m at equator) | Resolution (m/px) |
|------|-----------------|--------------------------|-------------------|
| 0    | 360°×180°       | 40,075km × 20,037km      | 156,543           |
| 1    | 180°×90°        | 20,037km × 10,018km      | 78,271            |
| ...  | ...             | ...                      | ...               |
| 10   | 0.35°×0.17°     | 39km × 19km              | 152               |
| 11   | 0.17°×0.09°     | 19km × 9.5km             | 76                |
| 12   | 0.09°×0.04°     | 9.5km × 4.7km            | 38                |
| 13   | 0.04°×0.02°     | 4.7km × 2.4km            | 19                |
| 14   | 0.02°×0.01°     | 2.4km × 1.2km            | 9.5               |

### Terrain Tile Structure

```typescript
interface TerrainTile {
  x: number;           // Tile X coordinate
  y: number;           // Tile Y coordinate
  z: number;           // Zoom level
  data: Float32Array;  // Elevation grid (width × height)
  width: number;       // Grid width (typically 256)
  height: number;      // Grid height (typically 256)
  minElevation: number;
  maxElevation: number;
  noDataValue: number; // -32768
  bounds: {
    minLon: number; maxLon: number;
    minLat: number; maxLat: number;
  };
}
```

## Level of Detail (LOD)

### Screen-Space Error Metric

```
SSE = (tileSize * exaggeration) / (distance * tan(fov/2)) * screenHeight
```

### LOD Selection Algorithm

```typescript
function selectLOD(tile: TerrainTile, camera: Camera): number {
  const distance = camera.position.distanceTo(tile.center);
  const screenError = calculateScreenSpaceError(tile, camera);
  
  if (screenError < 1.0) return 0;  // Full resolution
  if (screenError < 2.0) return 1;  // Half resolution
  if (screenError < 4.0) return 2;  // Quarter resolution
  return 3;                         // Minimum resolution
}
```

### Geometric Error Thresholds

| LOD Level | Subdivision | Max Screen Error | Use Case |
|-----------|-------------|------------------|----------|
| 0 | 1×1 (256²) | < 1px | Near camera |
| 1 | 2×2 (128²) | < 2px | Mid-range |
| 2 | 4×4 (64²) | < 4px | Far |
| 3 | 8×8 (32²) | < 8px | Horizon |

## Mesh Generation

### Heightmap to Mesh

```python
def generate_terrain_mesh(elevation_grid: np.ndarray, 
                          tile_bounds: Bounds,
                          exaggeration: float = 1.0) -> Mesh:
    """
    Generate Three.js compatible terrain mesh from elevation grid.
    """
    height, width = elevation_grid.shape
    
    # Create vertex positions
    x = np.linspace(bounds.minLon, bounds.maxLon, width)
    y = np.linspace(bounds.minLat, bounds.maxLat, height)
    xx, yy = np.meshgrid(x, y)
    
    # Convert to Web Mercator for rendering
    xxx, yyy = lonlat_to_mercator(xx, yy)
    
    # Apply elevation with exaggeration
    zzz = elevation_grid * exaggeration
    
    # Create vertices (interleaved: x, y, z)
    vertices = np.stack([xxx, zzz, -yyy], axis=-1).reshape(-1, 3)
    
    # Generate indices (triangle strip)
    indices = generate_grid_indices(width, height)
    
    # Compute normals
    normals = compute_normals(vertices.reshape(height, width, 3))
    
    return Mesh(vertices, indices, normals)
```

### Normal Calculation

```glsl
// Vertex shader normal computation
vec3 computeNormal(vec3 pos, vec2 uv, sampler2D heightmap, float texelSize) {
    float hL = texture(heightmap, uv - vec2(texelSize, 0)).r;
    float hR = texture(heightmap, uv + vec2(texelSize, 0)).r;
    float hD = texture(heightmap, uv - vec2(0, texelSize)).r;
    float hU = texture(heightmap, uv + vec2(0, texelSize)).r;
    
    vec3 normal = normalize(vec3(hL - hR, 2.0 * texelSize, hD - hU));
    return normal;
}
```

## Rendering Pipeline

### Shader Materials

```typescript
const terrainMaterial = new THREE.MeshStandardMaterial({
  color: 0x3a4a3a,
  roughness: 0.9,
  metalness: 0.0,
  flatShading: true,
  vertexColors: false,
  side: THREE.DoubleSide,
  // Custom shader chunks for:
  // - Elevation-based coloring
  // - Slope shading
  // - Atmospheric fog
  // - Wireframe overlay
});
```

### Elevation Color Ramp

```typescript
const ELEVATION_COLORS = [
  { elevation: -100, color: 0x001a3a },  // Below sea level
  { elevation: 0,     color: 0x1a3a5c },  // Sea level
  { elevation: 100,   color: 0x2d5a3d },  // Lowlands
  { elevation: 500,   color: 0x3a6b3a },  // Hills
  { elevation: 1000,  color: 0x5a7a4a },  // Foothills
  { elevation: 2000,  color: 0x7a8a5a },  // Mountains
  { elevation: 3000,  color: 0x9a9a6a },  // High mountains
  { elevation: 4000,  color: 0xcccccc },  // Alpine
  { elevation: 5000,  color: 0xffffff },  // Snow caps
];
```

### Slope Visualization

```glsl
// Fragment shader slope coloring
float slope = acos(abs(normal.z)) * 57.2958; // degrees
vec3 slopeColor = mix(
  vec3(0.0, 0.5, 0.0),   // Flat (green)
  vec3(1.0, 0.0, 0.0),   // Steep (red)
  smoothstep(10.0, 45.0, slope)
);
```

## Caching Strategy

### Frontend Integration

### Terrain Component (`frontend/src/components/world/Terrain.tsx`)

The frontend terrain component now fetches real elevation data from the backend:

```typescript
// Fetch elevation data for a tile
const fetchTileElevation = useCallback(async (tileX: number, tileY: number) => {
  // Check memory cache first (Zustand store)
  const cached = terrainCache.get(cacheKey);
  if (cached && cached.data) return cached;
  
  // Request from backend API
  const response = await fetch(`/api/v1/terrain/tile-data/${zoom}/${x}/${y}`);
  const tileData = await response.json();
  
  if (tileData.data) {
    // Cache in Zustand store with LRU eviction (max 200 tiles)
    useWorldStore.getState().setTerrainTile(cacheKey, terrainTile);
    return grid;
  }
}, [camera.position, terrainCache]);

// Progressive loading with request cancellation
const controller = new AbortController();
abortControllersRef.current.set(cacheKey, controller);
```

### Tile Loading Strategy

- **Tile size:** 10km × 10km in Web Mercator meters
- **Resolution:** Quality-dependent (Low: 64, Medium: 128, High: 256, Ultra: 512)
- **Loading radius:** Dynamic based on camera height (1-50 tiles)
- **Concurrent loads:** Max 4 simultaneous tile requests
- **Request cancellation:** AbortController for superseded requests
- **Fallback:** Procedural generation when real data unavailable

## Performance Optimization

### Frustum Culling

```typescript
function isTileVisible(tile: TerrainTile, frustum: Frustum): boolean {
  const box = new Box3().setFromCenterAndSize(
    new Vector3(tile.centerX, tile.avgElevation, tile.centerY),
    new Vector3(tile.width, tile.maxElevation - tile.minElevation, tile.height)
  );
  return frustum.intersectsBox(box);
}
```

### Progressive Loading

1. **Immediate:** Load tiles at current LOD for viewport center
2. **Next frame:** Expand to full viewport at current LOD
3. **Background:** Preload next LOD level for visible tiles
4. **Idle:** Prefetch adjacent tiles

### Request Prioritization

```typescript
const priority = (tile: TerrainTile): number => {
  const dist = camera.position.distanceTo(tile.center);
  const screenArea = tile.screenArea;
  return screenArea / (dist * dist);
};
```

### GPU Optimization

- **Instanced rendering** for repeated patterns (not used for terrain)
- **Geometry compression:** Quantized positions (16-bit)
- **Index buffer reuse:** Shared index buffer for same-resolution tiles
- **Texture arrays:** Elevation textures in array for batching

## Exaggeration

### Vertical Exaggeration

```typescript
function applyExaggeration(mesh: Mesh, factor: number): void {
  const positions = mesh.geometry.attributes.position;
  for (let i = 2; i < positions.count * 3; i += 3) {
    positions.array[i] *= factor; // Z coordinate
  }
  positions.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}
```

### Recommended Exaggeration Factors

| Terrain Type | Factor | Visual Effect |
|--------------|--------|---------------|
| Flat plains | 5-10x | Subtle relief visible |
| Rolling hills | 2-5x | Natural appearance |
| Mountains | 1-2x | Realistic |
| Canyon/Valley | 3-5x | Emphasize depth |

## Elevation Queries

### Point Elevation

```python
async def get_elevation(lon: float, lat: float, dataset: str = "copernicus") -> float:
    # 1. Determine tile
    tile = get_tile_for_coordinate(lon, lat, dataset)
    
    # 2. Load tile data (cache or fetch)
    elevation_grid = await load_tile(tile)
    
    # 3. Bilinear interpolation
    return bilinear_interpolate(elevation_grid, lon, lat)
```

### Elevation Profile

```python
async def get_elevation_profile(
    lon1: float, lat1: float,
    lon2: float, lat2: float,
    samples: int = 100
) -> ElevationProfile:
    points = []
    for i in range(samples + 1):
        t = i / samples
        lon = lon1 + (lon2 - lon1) * t
        lat = lat1 + (lat2 - lat1) * t
        elev = await get_elevation(lon, lat)
        dist = haversine(lat1, lon1, lat, lon) * 1000
        points.append({"distance": dist, "elevation": elev, "coordinate": {"lon": lon, "lat": lat}})
    
    stats = calculate_profile_stats(points)
    return ElevationProfile(points=points, statistics=stats)
```

## Error Handling

### Missing Data

- **NoData Value:** -32768 (int16) / NaN (float32)
- **Visualization:** Transparent or flat at sea level
- **Queries:** Return `null` with `dataAvailable: false`

### Tile Load Failures

1. Retry with exponential backoff (max 3)
2. Fallback to lower resolution tile
3. Fallback to alternative dataset (SRTM)
4. Display placeholder mesh
5. Log error for monitoring

### Network Resilience

- **Timeout:** 10s per tile request
- **Concurrent limit:** 6 simultaneous tile loads
- **Cancellation:** AbortController for superseded requests

## Configuration

### Engine Settings

```typescript
interface TerrainEngineConfig {
  tileSize: 256;              // Elevation grid resolution
  maxZoom: 14;                // Maximum tile zoom
  minZoom: 8;                 // Minimum tile zoom
  cacheSize: 200;             // Max tiles in memory
  cacheTTL: 30 * 24 * 60 * 60 * 1000; // 30 days
  exaggerationRange: [0.1, 10];
  defaultExaggeration: 1.0;
  loadingRadius: 3;           // Tiles around camera
  wireframeMode: false;
  slopeVisualization: false;
}
```

### Quality Presets

| Preset | Tile Resolution | Max Zoom | Cache Size | Effects |
|--------|-----------------|----------|------------|---------|
| Low | 128 | 12 | 50 | No slope, flat shading |
| Medium | 256 | 13 | 100 | Basic slope |
| High | 256 | 14 | 200 | Full slope, atmospheric |
| Ultra | 512 | 15 | 400 | All effects, high-res |

## Testing

### Unit Tests

- Coordinate ↔ Tile conversion
- Bilinear interpolation accuracy
- LOD selection correctness
- Mesh generation vertex count
- Normal calculation accuracy

### Integration Tests

- Tile loading from mock DEM
- Profile generation vs reference
- Cache hit/miss behavior
- Frustum culling accuracy

### Visual Regression

- Reference renders at known locations
- Exaggeration comparison
- Slope visualization accuracy
- Color ramp consistency

## Future Improvements

- [ ] **Adaptive tessellation** via GPU compute shaders
- [ ] **Streaming COG access** without full tile download
- [ ] **Procedural detail** for high-zoom (noise-based)
- [ ] **Water body masking** from HydroLAKES/OpenStreetMap
- [ ] **Shadow mapping** for terrain self-shadowing
- [ ] **Atmospheric scattering** for realistic horizon
- [ ] **Multi-threaded mesh generation** (Web Workers)
- [ ] **Quantized mesh format** (1.5x compression)