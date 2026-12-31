# SPATIAL — Building Visualization System

## Overview

The building visualization system renders 3D buildings from real geographic data sources (OpenStreetMap, Overture Maps) with responsible height handling, level-of-detail management, and interactive selection.

## Data Sources

### OpenStreetMap (Primary)

| Aspect | Details |
|--------|---------|
| **Access** | Overpass API (`https://overpass-api.de/api/interpreter`) |
| **Query** | `way["building"](bbox);` + `relation["building"](bbox);` |
| **Attributes** | `building`, `building:levels`, `height`, `min_height`, `name`, `addr:*` |
| **Coverage** | Global, variable completeness |
| **License** | ODbL 1.0 |
| **Update Frequency** | Real-time (live API) |

### Overture Maps (Supplementary)

| Aspect | Details |
|--------|---------|
| **Access** | AWS S3 Parquet (`s3://overturemaps-west-2/`) |
| **Schema** | Buildings theme with `height`, `levels`, `subtype`, `names` |
| **Coverage** | Global, newer than OSM in some areas |
| **License** | CDLA-Permissive-2.0 |
| **Update Frequency** | Monthly releases |

## Building Data Model

```typescript
interface BuildingData {
  id: string;                    // "osm_123456" or "overture_abc"
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  height: number;                // Meters (roof height)
  minHeight: number;             // Meters (ground level)
  levels?: number;               // Number of floors
  type?: string;                 // OSM building=* value
  name?: string;                 // Building name
  source: 'observed' | 'estimated'; // Height source
  confidence: number;            // 0.0 - 1.0
  properties: Record<string, any>; // All OSM/Overture tags
}
```

## Height Handling Philosophy

### Core Principle: **Never silently invent exact heights**

| Height Source | Confidence | Visual Indicator |
|---------------|------------|------------------|
| `height` tag (surveyed) | 0.9 | Solid color, "Measured" badge |
| `building:levels` × 3m | 0.6 | Subtle pattern, "Estimated from levels" |
| Type-based estimate | 0.4 | Dashed outline, "Type estimate" |
| Regional average | 0.2 | Wireframe, "Regional average" |

### Height Estimation Rules

```python
def estimate_height(building: OSMBuilding) -> tuple[float, str, float]:
    """
    Returns: (height_meters, source, confidence)
    """
    tags = building.tags
    
    # 1. Explicit height tag (highest confidence)
    if 'height' in tags:
        try:
            return float(tags['height']), 'observed', 0.9
        except ValueError:
            pass
    
    # 2. Building levels
    if 'building:levels' in tags:
        try:
            levels = int(tags['building:levels'])
            return levels * 3.0, 'estimated', 0.6
        except ValueError:
            pass
    
    # 3. Building type averages (meters)
    type_heights = {
        'skyscraper': 150.0, 'highrise': 60.0, 'apartments': 15.0,
        'commercial': 12.0, 'office': 15.0, 'retail': 6.0,
        'industrial': 8.0, 'warehouse': 10.0, 'house': 6.0,
        'residential': 9.0, 'detached': 8.0, 'terrace': 7.0,
        'school': 9.0, 'hospital': 20.0, 'university': 12.0,
        'hotel': 18.0, 'church': 15.0, 'cathedral': 40.0,
        'mosque': 15.0, 'tower': 50.0, 'bunker': 5.0,
        'garage': 3.0, 'shed': 2.5, 'greenhouse': 3.0,
    }
    
    btype = tags.get('building', 'yes')
    if btype in type_heights:
        return type_heights[btype], 'estimated', 0.4
    
    # 4. Regional default
    return 8.0, 'estimated', 0.2
```

### Visual Differentiation

```typescript
// Material assignment based on height source
function getBuildingMaterial(building: BuildingData): THREE.Material {
  const baseColor = new THREE.Color(0x8b7d6b);
  
  if (building.source === 'observed') {
    return new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.8,
      metalness: 0.1,
      flatShading: true,
    });
  } else {
    // Estimated: slightly different hue, semi-transparent outline
    return new THREE.MeshStandardMaterial({
      color: baseColor.offsetHSL(0.02, 0.1, -0.05),
      roughness: 0.85,
      metalness: 0.05,
      flatShading: true,
      transparent: true,
      opacity: 0.9,
    });
  }
}
```

## Rendering Architecture

### Instanced Rendering

```typescript
class BuildingLayer {
  private instancedMesh: THREE.InstancedMesh;
  private dummy: THREE.Object3D = new THREE.Object3D();
  private buildings: BuildingData[] = [];
  
  constructor(maxBuildings: number = 50000) {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0); // Pivot at base
    
    const material = new THREE.MeshStandardMaterial({
      color: 0x8b7d6b,
      roughness: 0.8,
      flatShading: true,
    });
    
    this.instancedMesh = new THREE.InstancedMesh(geometry, material, maxBuildings);
    this.instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(maxBuildings * 3), 3
    );
    this.instancedMesh.frustumCulled = true;
    this.instancedMesh.castShadow = true;
    this.instancedMesh.receiveShadow = true;
  }
  
  updateBuildings(buildings: BuildingData[]): void {
    this.buildings = buildings;
    const count = buildings.length;
    
    // Resize if needed
    if (count > this.instancedMesh.count) {
      this.resizeInstancedMesh(count * 2);
    }
    
    // Update instance matrices and colors
    for (let i = 0; i < count; i++) {
      const b = buildings[i];
      const bounds = this.getBounds(b.geometry);
      
      this.dummy.position.set(
        (bounds.minX + bounds.maxX) / 2,
        0,
        (bounds.minY + bounds.maxY) / 2
      );
      this.dummy.scale.set(
        bounds.maxX - bounds.minX,
        b.height,
        bounds.maxY - bounds.minY
      );
      this.dummy.updateMatrix();
      this.instancedMesh.setMatrixAt(i, this.dummy.matrix);
      
      // Color by source
      const color = b.source === 'observed' 
        ? new THREE.Color(0x8b7d6b)
        : new THREE.Color(0x8b7d6b).offsetHSL(0.02, 0.1, -0.05);
      this.instancedMesh.setColorAt(i, color);
    }
    
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }
    this.instancedMesh.count = count;
  }
}
```

### Tile-Based Loading

```
World divided into 5km × 5km tiles
├── Tile (0,0): 0-5000 buildings
├── Tile (1,0): ...
└── ...
```

```typescript
const BUILDING_TILE_SIZE = 5000; // meters
const MAX_BUILDINGS_PER_TILE = 5000;

function getTileKey(lon: number, lat: number): string {
  const x = Math.floor(lonToMercatorX(lon) / BUILDING_TILE_SIZE);
  const y = Math.floor(latToMercatorY(lat) / BUILDING_TILE_SIZE);
  return `${x},${y}`;
}
```

### Level of Detail

| Distance | Technique |
|----------|-----------|
| < 500m | Full geometry, individual materials |
| 500m - 2km | Instanced boxes, simplified footprints |
| 2km - 10km | Aggregated blocks, color by density |
| > 10km | Heatmap / point cloud representation |

## Interactive Features

### Building Selection

```typescript
function onPointerMove(event: PointerEvent): void {
  const mouse = new THREE.Vector2();
  mouse.x = (event.clientX / width) * 2 - 1;
  mouse.y = -(event.clientY / height) * 2 + 1;
  
  raycaster.setFromCamera(mouse, camera);
  
  const intersects = raycaster.intersectObject(buildingInstancedMesh);
  
  if (intersects.length > 0) {
    const instanceId = intersects[0].instanceId;
    const building = buildings[instanceId];
    showBuildingTooltip(building, intersects[0].point);
  }
}
```

### Building Info Panel

```typescript
interface BuildingInfoPanelProps {
  building: BuildingData | null;
}

function BuildingInfoPanel({ building }: BuildingInfoPanelProps) {
  if (!building) return <div>Select a building</div>;
  
  return (
    <Panel title="Building Information">
      <dl className="space-y-2">
        <div><dt>Name</dt><dd>{building.name || 'Unnamed'}</dd></div>
        <div><dt>Type</dt><dd>{building.type || 'Unknown'}</dd></div>
        <div><dt>Height</dt><dd>
          {building.height.toFixed(1)}m
          <Badge variant={building.source === 'observed' ? 'success' : 'warning'}>
            {building.source === 'observed' ? 'Measured' : 'Estimated'}
          </Badge>
        </dd></div>
        {building.levels && <div><dt>Levels</dt><dd>{building.levels}</dd></div>}
        <div><dt>Confidence</dt><dd>{(building.confidence * 100).toFixed(0)}%</dd></div>
        <div><dt>Source</dt><dd>{building.id.startsWith('osm') ? 'OpenStreetMap' : 'Overture Maps'}</dd></div>
        <div><dt>Coordinates</dt><dd>
          {building.geometry.coordinates[0][0][0].toFixed(6)}, 
          {building.geometry.coordinates[0][0][1].toFixed(6)}
        </dd></div>
      </dl>
      
      <PropertyTable properties={building.properties} />
    </Panel>
  );
}
```

## Performance Optimization

### Geometry Batching

- **InstancedMesh** for repeated box geometries
- **Shared index/vertex buffers** across tiles
- **Dynamic draw usage** for frequent updates

### Spatial Indexing

```python
# Backend: R-tree index for fast bbox queries
from rtree import index

idx = index.Index()
for i, building in enumerate(buildings):
    bounds = building.geometry.bounds
    idx.insert(i, bounds)

def query_bbox(bbox):
    return [buildings[i] for i in idx.intersection(bbox)]
```

### Caching

| Cache Layer | Storage | TTL | Invalidation |
|-------------|---------|-----|--------------|
| Overpass Response | File (JSON) | 7 days | Manual/version |
| Parsed Buildings | File (Parquet) | 7 days | Source update |
| Rendered Instances | GPU Memory | Session | Camera move |

### Request Management

```typescript
class BuildingTileLoader {
  private loading = new Set<string>();
  private queue: TileRequest[] = [];
  private maxConcurrent = 4;
  
  async loadTile(tileKey: string): Promise<BuildingData[]> {
    if (this.loading.has(tileKey)) return this.waitForTile(tileKey);
    
    this.loading.add(tileKey);
    try {
      const data = await this.fetchTile(tileKey);
      this.cache.set(tileKey, data);
      return data;
    } finally {
      this.loading.delete(tileKey);
      this.processQueue();
    }
  }
}
```

## Implemented Integration

### Backend Building Service (`backend/app/services/building_service.py`)

The `BuildingService` class provides:

- **Overpass API integration** with token bucket rate limiting (1 req/sec, burst 2)
- **File-based caching** with 7-day TTL in `data/cache/buildings_*.json`
- **Height provenance tracking**:
  - `explicit` - OSM `height=` tag (confidence 0.95)
  - `levels` - `building:levels` × 3m (confidence 0.6)
  - `type_estimate` - Building type defaults (confidence 0.4)
  - `unknown` - No height data (confidence 0.0)
- **Geometry validation** with `shapely.make_valid()` and area filtering (<1m² filtered)
- **Duplicate prevention** via ID tracking within session
- **Area limits** (0.25 deg² max per query ≈ 25km × 25km)
- **Request/response caching** with automatic expiry

### API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/buildings/query` | POST | Bounding box query with caching |
| `/buildings/{id}` | GET | Building detail with provenance |
| `/buildings/stats/summary` | GET | Statistics by height source/type |
| `/buildings/overpass/status` | GET | Overpass API status |

### Frontend Integration (`frontend/src/components/world/Buildings.tsx`)

```typescript
// Fetch buildings for a tile
const fetchTileBuildings = useCallback(async (tileX: number, tileY: number) => {
  // Check memory cache (Zustand store)
  const cached = useWorldStore.getState().getBuildingData(cacheKey);
  if (cached) return cached;
  
  // Convert tile to WGS84 bounds
  const bounds = tileToBounds(tileX, tileY);
  
  // Request from backend
  const response = await fetch('/api/v1/buildings/query', {
    method: 'POST',
    body: JSON.stringify({ bbox: bounds, source: 'osm', use_cache: true }),
  });
  
  // Convert and cache
  const buildings: BuildingData[] = result.buildings.map(b => ({
    id: b.id,
    geometry: b.geometry,
    height: b.height ?? 10,
    minHeight: b.minHeight,
    levels: b.levels,
    type: b.type,
    name: b.name,
    source: b.heightSource === 'explicit' || b.heightSource === 'levels' ? 'observed' : 'estimated',
    confidence: b.heightConfidence,
  }));
  
  useWorldStore.getState().setBuildingData(cacheKey, buildings);
}, []);
```

### Instanced Rendering with Height Source Colors

The component uses `THREE.InstancedMesh` with vertex colors to differentiate height sources:

```typescript
// Color by height source
if (building.source === 'observed') {
  color.setHSL(0.08, 0.25, 0.45);  // Warmer brown = measured
} else {
  color.setHSL(0.1, 0.15, 0.4);    // Cooler gray-brown = estimated
}
mesh.setColorAt(i, color);
```

### Tile-Based Loading

- **Tile size:** 5km × 5km in Web Mercator meters
- **Max buildings per tile:** 2000 (configurable)
- **Loading radius:** Dynamic (100km default)
- **Concurrent loads:** Max 3 simultaneous
- **Request cancellation:** AbortController for superseded requests
- **Coordinate conversion:** Web Mercator tile → WGS84 bounds for API queries

**Response:**
```json
{
  "buildings": [
    {
      "id": "osm_123456",
      "geometry": {"type": "Polygon", "coordinates": [...]},
      "height": 25.5,
      "minHeight": 0,
      "levels": 7,
      "type": "commercial",
      "name": "City Center Tower",
      "source": "observed",
      "confidence": 0.9,
      "properties": {"building": "commercial", "addr:street": "Main St"}
    }
  ],
  "count": 1,
  "source": "osm",
  "bbox": [18.3, 43.8, 18.5, 44.0]
}
```

### Building Statistics

```http
GET /api/v1/buildings/stats/summary?minLon=18.3&minLat=43.8&maxLon=18.5&maxLat=44.0
```

**Response:**
```json
{
  "totalCount": 1247,
  "withHeight": 423,
  "heightStats": {"min": 2.5, "max": 85.0, "mean": 12.3},
  "byType": {"residential": 523, "commercial": 189, "house": 312},
  "bySource": {"observed": 423, "estimated": 824},
  "areaKm2": 4.2
}
```

## Quality & Limitations

### Known Issues

1. **Height Completeness:** ~60% of OSM buildings in BiH lack height data
2. **Geometry Accuracy:** Footprint precision varies (GPS vs. traced from imagery)
3. **Duplicate Buildings:** Overpass may return overlapping ways/relations
4. **Outdated Data:** OSM reflects last edit, not necessarily current reality
5. **Indoor Mapping:** Not supported (building:part relations ignored)

### Data Quality Indicators

Each building displays:
- **Source badge:** OSM / Overture
- **Confidence:** Measured / Estimated / Type-based
- **Last verified:** From OSM `timestamp` tag
- **Completeness:** % of buildings with measured height in viewport

### Validation Rules

```python
def validate_building(building: BuildingData) -> ValidationResult:
    errors = []
    warnings = []
    
    # Geometry
    if building.geometry.area < 10:  # m²
        warnings.append("Very small footprint (<10m²)")
    if building.geometry.area > 100000:  # 10ha
        warnings.append("Very large footprint (>10ha)")
    
    # Height
    if building.height > 500:
        errors.append("Height exceeds 500m (likely error)")
    if building.height < 0:
        errors.append("Negative height")
    if building.minHeight > building.height:
        errors.append("minHeight > height")
    
    # Levels consistency
    if building.levels and building.height:
        implied_height = building.levels * 3.0
        if abs(implied_height - building.height) > 10:
            warnings.append(f"Levels ({building.levels}) inconsistent with height ({building.height}m)")
    
    return ValidationResult(errors, warnings)
```

## Future Improvements

- [ ] **3D Models:** glTF models for landmark buildings
- [ ] **Roof Geometry:** Hip/gable/flat roof types from `roof:shape`
- [ ] **Facade Textures:** Procedural or real facade textures
- [ ] **Indoor Navigation:** Building:part support
- [ ] **Temporal Visualization:** Construction/demolition timeline
- [ ] **Energy Analysis:** Solar potential, insulation estimates
- [ ] **Procedural Generation:** Fill gaps with contextual buildings
- [ ] **LOD Meshes:** Pre-computed simplified meshes per tile