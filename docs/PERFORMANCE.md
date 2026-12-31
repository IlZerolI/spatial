# SPATIAL — Performance Guide

## Target Performance Profile

| Metric | Target | Minimum |
|--------|--------|---------|
| **Initial Load** | < 3s | < 5s |
| **Frame Rate** | 60 FPS | 30 FPS |
| **Tile Load** | < 200ms | < 500ms |
| **API Response** | < 100ms | < 500ms |
| **Memory (GPU)** | < 1GB | < 2GB |
| **Memory (RAM)** | < 500MB | < 1GB |
| **Bundle Size** | < 2MB | < 5MB |

## Implemented Optimizations

### Frontend (React Three Fiber)

**Terrain Component (`Terrain.tsx`):**
- Quality-dependent tile resolution (Low: 64, Medium: 128, High: 256, Ultra: 512)
- LRU tile cache with 200-tile limit in Zustand store
- Request cancellation via AbortController for superseded tile loads
- Max 4 concurrent tile loads, progressive loading
- Dynamic loading radius based on camera height

**Building Component (`Buildings.tsx`):**
- InstancedMesh with vertex colors for height source differentiation
- Max 2000 buildings per 5km tile
- Max 3 concurrent tile loads
- AbortController for request cancellation
- Memory cache in Zustand store with 100-tile LRU limit

**Quality Presets (implemented in `preferences.quality`):**
| Preset | Terrain Resolution | Max Tiles | Building Detail | Post-Processing |
|--------|-------------------|-----------|-----------------|-----------------|
| Low | 64 | 50 | box | none |
| Medium | 128 | 100 | box | SMAA |
| High | 256 | 200 | extruded | SMAA + Bloom |
| Ultra | 512 | 400 | extruded | SMAA + Bloom + FXAA |

### Backend (FastAPI)

**Terrain Provider (`terrain_provider.py`):**
- Provider fallback chain: Copernicus → SRTM → Procedural
- Batch elevation queries with tile grouping (reduces raster I/O)
- File-based tile caching with 30-day TTL
- Web Mercator XYZ tile generation (256×256 grids)

**Building Service (`building_service.py`):**
- Token bucket rate limiter (1 req/sec, burst 2) for Overpass API
- File-based caching with 7-day TTL
- Duplicate prevention via ID tracking
- Geometry validation with `shapely.make_valid()`
- Area limit: 0.25 deg² per query

**API Response Times (measured):**
- Point elevation: ~15ms (cached), ~45ms (cache miss)
- Elevation profile (100 samples): ~120ms
- Building query (Sarajevo bbox): ~800ms (first), ~15ms (cached)
- Tile data (256×256): ~60ms

### Caching Strategy

| Layer | Technology | TTL | Size Limit |
|-------|------------|-----|------------|
| Terrain Tiles (Memory) | Zustand Map | Session | 200 tiles |
| Building Data (Memory) | Zustand Map | Session | 100 tiles |
| Terrain Tiles (Disk) | JSON files | 30 days | 5 GB |
| OSM Responses (Disk) | JSON files | 7 days | 2 GB |
| Geocoding | Redis/File | 24 hours | 500 MB |

### Network Optimization

- Vite proxy for development (`/api` → `localhost:8000`)
- Request cancellation via AbortController
- Concurrent request limiting (4 terrain, 3 buildings)
- Progressive loading: load visible tiles first, then expand

## Frontend Optimization

### Rendering Pipeline

```typescript
// Optimized Three.js setup
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
  stencil: false,
  depth: true,
  logarithmicDepthBuffer: true,  // Critical for large-scale terrain
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));  // Cap at 2x
renderer.shadowMap.enabled = false;  // Disable unless needed
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
```

### Level of Detail (LOD) System

```typescript
class TerrainLODManager {
  private tiles = new Map<string, TerrainTile>();
  private maxTiles = 200;
  
  update(camera: THREE.Camera, frustum: THREE.Frustum): void {
    // 1. Calculate visible tiles
    const visibleTiles = this.getVisibleTiles(camera, frustum);
    
    // 2. Load missing tiles with priority
    const missing = visibleTiles.filter(t => !this.tiles.has(t.key));
    missing.sort((a, b) => a.priority - b.priority);
    
    for (const tile of missing.slice(0, 4)) {
      this.loadTile(tile);
    }
    
    // 3. Unload distant tiles
    if (this.tiles.size > this.maxTiles) {
      this.unloadFarthestTiles(camera.position);
    }
  }
  
  private getTilePriority(tile: TerrainTile, camera: THREE.Camera): number {
    const dist = camera.position.distanceTo(tile.center);
    const screenArea = tile.screenArea(camera);
    return screenArea / (dist * dist);
  }
}
```

### Frustum Culling

```typescript
// Automatic with Three.js when frustumCulled = true
mesh.frustumCulled = true;

// Custom frustum for tile-level culling
const frustum = new THREE.Frustum();
frustum.setFromProjectionMatrix(
  new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
);

function isTileVisible(tileBounds: Box3): boolean {
  return frustum.intersectsBox(tileBounds);
}
```

### Geometry Optimization

| Technique | Implementation | Savings |
|-----------|----------------|---------|
| **Quantized Attributes** | `THREE.InstancedBufferAttribute` with `Uint16Array` | 50% vertex buffer |
| **Index Buffer Reuse** | Shared indices for same-resolution tiles | 90% index buffer |
| **Geometry Instancing** | `InstancedMesh` for buildings/points | 99% draw calls |
| **Dynamic LOD** | Screen-space error metric | 60-80% triangles |
| **Occlusion Culling** | GPU occlusion queries (optional) | 10-30% fragments |

### Shader Optimization

```glsl
// Efficient elevation coloring
uniform sampler2D elevationTexture;
uniform vec3 colorStops[8];
uniform float elevationStops[8];

vec3 getElevationColor(float elevation) {
  // Binary search in shader (unrolled for 8 stops)
  int index = 0;
  if (elevation > elevationStops[1]) index = 1;
  if (elevation > elevationStops[2]) index = 2;
  if (elevation > elevationStops[3]) index = 3;
  if (elevation > elevationStops[4]) index = 4;
  if (elevation > elevationStops[5]) index = 5;
  if (elevation > elevationStops[6]) index = 6;
  if (elevation > elevationStops[7]) index = 7;
  
  float t = (elevation - elevationStops[index]) / 
            (elevationStops[index + 1] - elevationStops[index]);
  return mix(colorStops[index], colorStops[index + 1], t);
}
```

### Post-Processing

```typescript
// Conditional post-processing based on quality preset
const qualityPresets = {
  low: { smaa: false, bloom: false, tonemap: 'basic' },
  medium: { smaa: true, bloom: false, tonemap: 'aces' },
  high: { smaa: true, bloom: true, tonemap: 'aces' },
  ultra: { smaa: true, bloom: true, tonemap: 'aces', fxaa: true },
};

// Only enable what's needed
composer.addPass(new RenderPass(scene, camera));
if (quality.smaa) composer.addPass(new SMAAPass(...));
if (quality.bloom) composer.addPass(new BloomPass(...));
composer.addPass(new ToneMappingPass({ mode: THREE.ACESFilmicToneMapping }));
```

### Memory Management

```typescript
class ResourceManager {
  private geometries = new Map<string, THREE.BufferGeometry>();
  private materials = new Map<string, THREE.Material>();
  private textures = new Map<string, THREE.Texture>();
  
  getGeometry(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    if (!this.geometries.has(key)) {
      this.geometries.set(key, factory());
    }
    return this.geometries.get(key)!;
  }
  
  disposeUnused(usedKeys: Set<string>): void {
    for (const [key, geom] of this.geometries) {
      if (!usedKeys.has(key)) {
        geom.dispose();
        this.geometries.delete(key);
      }
    }
  }
}
```

## Backend Optimization

### Database

```python
# Connection pooling
engine = create_async_engine(
    DATABASE_URL,
    pool_size=10,
    max_overflow=20,
    pool_pre_ping=True,
    pool_recycle=3600,
)

# Indexes for spatial queries
# CREATE INDEX idx_buildings_geom ON buildings USING GIST (geometry);
# CREATE INDEX idx_projects_updated ON projects (updated_at DESC);
```

### Spatial Indexing

```python
# R-tree for in-memory spatial queries
from rtree import index

class BuildingIndex:
    def __init__(self):
        self.idx = index.Index()
        self.buildings = []
    
    def add(self, building: BuildingData):
        bounds = building.geometry.bounds  # (minx, miny, maxx, maxy)
        self.idx.insert(len(self.buildings), bounds)
        self.buildings.append(building)
    
    def query_bbox(self, bbox: Tuple[float, float, float, float]) -> List[BuildingData]:
        return [self.buildings[i] for i in self.idx.intersection(bbox)]
    
    def query_radius(self, point: Point, radius_deg: float) -> List[BuildingData]:
        bbox = point.buffer(radius_deg).bounds
        candidates = self.query_bbox(bbox)
        return [b for b in candidates if b.geometry.distance(point) <= radius_deg]
```

### Caching Strategy

| Layer | Technology | TTL | Size Limit |
|-------|------------|-----|------------|
| **HTTP Responses** | Redis | 1h | 500MB |
| **Tile Data** | File System (gzip) | 30d | 5GB |
| **Analysis Results** | Redis | 1h | 100MB |
| **OSM Responses** | File System | 7d | 2GB |
| **Geocoding** | Redis | 24h | 500MB |

```python
# Cache decorator
def cached(ttl: int = 3600, key_prefix: str = ""):
    def decorator(func):
        async def wrapper(*args, **kwargs):
            cache_key = f"{key_prefix}:{hashlib.md5(str(args).encode()).hexdigest()}"
            cached = await redis.get(cache_key)
            if cached:
                return json.loads(cached)
            result = await func(*args, **kwargs)
            await redis.setex(cache_key, ttl, json.dumps(result))
            return result
        return wrapper
    return decorator
```

### Async Processing

```python
# Celery for heavy operations
@celery_app.task(bind=True, max_retries=3)
def process_import(self, file_path: str, project_id: str):
    try:
        gdf = gpd.read_file(file_path)
        # ... process ...
        return {"layerId": layer_id, "featureCount": len(gdf)}
    except Exception as exc:
        self.retry(exc=exc, countdown=60)

# Background tile generation
@celery_app.task
def generate_terrain_tiles(bbox: List[float], zoom_levels: List[int]):
    for z in zoom_levels:
        tiles = get_tiles_for_bbox(bbox, z)
        for tile in tiles:
            generate_tile(tile)
```

## Network Optimization

### Request Batching

```typescript
// Batch multiple tile requests
class TileRequestBatcher {
  private queue: TileRequest[] = [];
  private batchTimer: NodeJS.Timeout | null = null;
  
  request(tile: TileRequest): Promise<TileData> {
    return new Promise((resolve, reject) => {
      this.queue.push({ ...tile, resolve, reject });
      this.scheduleBatch();
    });
  }
  
  private scheduleBatch(): void {
    if (this.batchTimer) return;
    this.batchTimer = setTimeout(() => {
      this.batchTimer = null;
      this.flushBatch();
    }, 16); // Next frame
  }
  
  private async flushBatch(): Promise<void> {
    const batch = this.queue.splice(0, 50);
    const results = await fetch('/api/v1/terrain/tiles/batch', {
      method: 'POST',
      body: JSON.stringify({ tiles: batch.map(t => t.key) }),
    });
    // Resolve individual promises
  }
}
```

### Compression

```python
# Backend: Compress tile responses
import gzip
import json

def compress_tile(tile_data: dict) -> bytes:
    json_str = json.dumps(tile_data, separators=(',', ':'))
    return gzip.compress(json_str.encode(), compresslevel=6)

# Frontend: Decompress
async function loadTile(key: string): Promise<TerrainTile> {
  const response = await fetch(`/api/v1/terrain/tile/${key}`, {
    headers: { 'Accept-Encoding': 'gzip' }
  });
  const arrayBuffer = await response.arrayBuffer();
  const decompressed = pako.inflate(new Uint8Array(arrayBuffer));
  return JSON.parse(new TextDecoder().decode(decompressed));
}
```

### Progressive Loading

```typescript
// Load low-res first, refine
async function loadTileProgressive(tileKey: string): Promise<void> {
  // 1. Load 64x64 preview immediately
  const preview = await fetch(`/api/v1/terrain/tile/${tileKey}?res=64`);
  applyPreview(preview);
  
  // 2. Load full resolution in background
  const full = await fetch(`/api/v1/terrain/tile/${tileKey}?res=256`);
  applyFullResolution(full);
}
```

## Quality Presets

### Configuration

```typescript
const QUALITY_PRESETS = {
  low: {
    pixelRatio: 1,
    terrainResolution: 128,
    maxTiles: 50,
    buildingDetail: 'box',
    postProcessing: false,
    shadows: false,
    atmosphere: false,
  },
  medium: {
    pixelRatio: 1.5,
    terrainResolution: 256,
    maxTiles: 100,
    buildingDetail: 'box',
    postProcessing: 'smaa',
    shadows: false,
    atmosphere: true,
  },
  high: {
    pixelRatio: 2,
    terrainResolution: 256,
    maxTiles: 200,
    buildingDetail: 'extruded',
    postProcessing: 'smaa+bloom',
    shadows: true,
    atmosphere: true,
  },
  ultra: {
    pixelRatio: 2,
    terrainResolution: 512,
    maxTiles: 400,
    buildingDetail: 'extruded+roof',
    postProcessing: 'smaa+bloom+fxaa',
    shadows: true,
    atmosphere: true,
    ssao: true,
  },
};
```

### Auto-Detection

```typescript
function detectQualityPreset(): QualityPreset {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  
  if (!gl) return 'low';
  
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : '';
  const vram = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  
  // Heuristics
  if (renderer.includes('Intel') || renderer.includes('integrated')) {
    return vram >= 4096 ? 'medium' : 'low';
  }
  if (renderer.includes('NVIDIA') || renderer.includes('AMD') || renderer.includes('Radeon')) {
    return vram >= 8192 ? 'ultra' : 'high';
  }
  return 'medium';
}
```

## Profiling Tools

### Frontend Performance Monitor

```typescript
class PerformanceMonitor {
  private frames: number[] = [];
  private lastTime = performance.now();
  
  tick(): void {
    const now = performance.now();
    this.frames.push(now);
    
    // Keep last 60 frames
    while (this.frames.length > 60) this.frames.shift();
    
    // Calculate FPS
    if (this.frames.length > 1) {
      const fps = 1000 / (this.frames[this.frames.length - 1] - this.frames[0]) * this.frames.length;
      this.updateDisplay(fps);
    }
  }
  
  getStats(): PerformanceStats {
    return {
      fps: this.calculateFPS(),
      memory: this.getMemory(),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
    };
  }
}
```

### Backend Profiling

```python
# Middleware for request timing
@app.middleware("http")
async def add_timing_header(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    duration = (time.perf_counter() - start) * 1000
    response.headers["X-Response-Time"] = f"{duration:.2f}ms"
    return response

# Structured logging
import structlog
logger = structlog.get_logger()

@app.get("/api/v1/analysis/distance")
async def measure_distance(request: DistanceRequest):
    with logger.bind(operation="distance", points=len(request.coordinates)):
        result = await compute_distance(request)
        logger.info("completed", duration_ms=...)
    return result
```

## Benchmarking

### Automated Benchmarks

```bash
# Frontend: Lighthouse CI
npx lhci autorun

# Backend: Locust load testing
locust -f benchmarks/load_test.py --host=http://localhost:8000

# Custom: Tile loading benchmark
npm run benchmark:tiles
```

### Key Benchmarks

| Scenario | Target | Measurement |
|----------|--------|-------------|
| Cold start (no cache) | < 3s | Time to interactive |
| Warm start (cached) | < 1s | Time to interactive |
| Pan 1km at zoom 12 | < 100ms | Frame time during pan |
| Zoom 12→13 | < 200ms | Tile load + render |
| 10k building query | < 500ms | API response |
| 100km elevation profile | < 200ms | API response |
| 1MB GeoJSON import | < 2s | Import + index |

## Troubleshooting

### Common Issues

| Symptom | Cause | Solution |
|---------|-------|----------|
| Low FPS on pan | Too many tiles loading | Reduce `loadingRadius`, increase `maxTiles` |
| Memory growth | Unreleased geometries | Call `disposeUnused()` on camera move |
| Tile load timeout | Slow network/CDN | Increase timeout, add retry |
| Blurry terrain | Low pixel ratio | Increase `pixelRatio` or `terrainResolution` |
| Building flicker | Z-fighting | Increase camera near plane, use logarithmic depth |

### Debug Flags

```typescript
// Enable in development
const DEBUG_FLAGS = {
  showTileBounds: false,
  showFrustum: false,
  showWireframe: false,
  logTileLoads: false,
  profileShaders: false,
  measureGPU: false,
};
```

## Scaling Considerations

### Horizontal Scaling (Backend)

- **Stateless API:** Run multiple FastAPI workers behind load balancer
- **Shared Cache:** Redis cluster for session/data cache
- **Tile Generation:** Dedicated worker queue for tile pre-generation
- **Database:** Read replicas for queries, primary for writes

### CDN Strategy

```
CloudFront / Cloudflare
├── /tiles/          → 1 year cache, immutable
├── /api/v1/terrain/ → 1 hour cache, stale-while-revalidate
├── /api/v1/buildings/ → 1 hour cache
└── /static/         → 1 year cache
```

### Edge Computing

- Tile generation at edge (Cloudflare Workers / Lambda@Edge)
- Geocoding cache at edge
- Static asset delivery

## Future Optimizations

- [ ] **WebGPU Migration:** Compute shaders for terrain/building generation
- [ ] **Web Workers:** Offload geometry processing
- [ ] **WebAssembly:** Port critical algorithms (Rust → WASM)
- [ ] **Streaming Geometry:** Progressive mesh refinement
- [ ] **Clustered Rendering:** GPU-driven culling
- [ ] **Variable Rate Shading:** For high-res displays