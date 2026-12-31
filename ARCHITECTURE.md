# SPATIAL — Architecture Document

## Overview

SPATIAL is a 3D geospatial intelligence and world-building platform built with a modular, provider-based architecture. The system separates concerns between 3D rendering, geospatial data processing, and user interaction.

## Technology Stack

### Frontend
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite 5
- **3D Rendering**: React Three Fiber (R3F) + Three.js
- **Geospatial**: MapLibre GL JS for 2D map overlays, custom terrain/building rendering
- **State Management**: Zustand
- **UI Components**: Custom component system with Tailwind CSS
- **Geospatial Libraries**: proj4js, @turf/turf for client-side operations

### Backend
- **Framework**: FastAPI (Python 3.11+)
- **Validation**: Pydantic v2
- **Database**: SQLAlchemy 2.0 with SQLite (development) / PostgreSQL (production)
- **Geospatial Processing**: GeoPandas, Shapely, PyProj, Rasterio
- **Task Queue**: Celery with Redis (for heavy processing)
- **File Storage**: Local filesystem with organized directory structure

### Data Formats
- **Vector**: GeoJSON, GeoPackage, KML, GPX, Shapefile (via conversion), CSV
- **Raster**: GeoTIFF (COG), DEM tiles
- **3D**: glTF/GLB for building models

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        SPATIAL Application                       │
├─────────────────────────────────────────────────────────────────┤
│  Frontend (React + R3F)          │  Backend (FastAPI)           │
│  ├─ 3D World Engine              │  ├─ Data Providers           │
│  ├─ Camera & Navigation          │  ├─ Geospatial Processing    │
│  ├─ Layer Manager                │  ├─ Import/Export Pipeline   │
│  ├─ Spatial Tools                │  ├─ Spatial Analysis         │
│  ├─ Location Explorer            │  ├─ Project Persistence      │
│  ├─ Annotation System            │  └─ Data Source Registry     │
│  └─ Project UI                   │                              │
└─────────────────────────────────────────────────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
            ┌─────────────┐      ┌─────────────┐
            │  Database   │      │  File Store │
            │  (SQLite)   │      │  (Local)    │
            └─────────────┘      └─────────────┘
```

## Module Architecture

### Core Modules

| Module | Frontend | Backend | Description |
|--------|----------|---------|-------------|
| World Engine | ✓ | | 3D scene, camera, rendering |
| Terrain | ✓ | ✓ | Elevation data, terrain tiles |
| Buildings | ✓ | ✓ | Building footprints, extrusion |
| Data Import | ✓ | ✓ | Format parsing, CRS handling |
| Layer Manager | ✓ | ✓ | Layer state, styling, persistence |
| Spatial Analysis | | ✓ | Measurements, queries, operations |
| Location Explorer | ✓ | ✓ | Geocoding, search, saved locations |
| Annotations | ✓ | ✓ | User-created markers, shapes |
| Projects | ✓ | ✓ | Save/load, export/import |
| Data Registry | | ✓ | Source tracking, provenance |

### Provider Architecture

Each external data source implements a provider interface:

```python
class DataProvider(ABC):
    @abstractmethod
    async def search(self, query: SearchQuery) -> SearchResults: ...
    @abstractmethod
    async def get_tile(self, tile_key: TileKey) -> TileData: ...
    @abstractmethod
    async def get_metadata(self) -> ProviderMetadata: ...
    @abstractmethod
    def supports_region(self, bbox: BoundingBox) -> bool: ...
```

Providers:
- **Terrain**: Copernicus DEM, OpenTopography, SRTM
- **Buildings**: OpenStreetMap (Overpass), Overture Maps
- **Imagery**: Various satellite/aerial providers (license-dependent)
- **Geocoding**: Nominatim, Photon
- **Environmental**: Copernicus, Open-Meteo, national datasets

## Data Flow

### Terrain Rendering
1. Camera position → visible tile coordinates
2. Request elevation tiles from provider
3. Backend processes/merges tiles → generates mesh data
4. Frontend renders terrain mesh with LOD

### Building Rendering
1. Viewport bounds → query building footprints
2. Backend fetches from OSM/Overture → extrudes geometries
3. Frontend receives simplified geometries → instanced rendering

### Data Import
1. User uploads file → backend validates format
2. Backend detects CRS → transforms to WGS84
3. Backend validates geometries → stores in project workspace
4. Frontend receives layer metadata → adds to layer manager

### Spatial Analysis
1. Frontend sends analysis request (measurement, query)
2. Backend performs computation using GeoPandas/Shapely
3. Results returned with units, precision, data source info

## Coordinate Reference Systems

- **Internal CRS**: WGS84 (EPSG:4326) for geographic, Web Mercator (EPSG:3857) for web tiles
- **Processing CRS**: UTM zone appropriate for region (e.g., EPSG:32633 for BiH)
- **Display**: Decimal degrees, DMS, UTM, MGRS

All imported data is transformed to WGS84 on ingestion. Original CRS is preserved in metadata.

## Data Provenance Model

Every data element carries provenance:

```typescript
interface Provenance {
  source: DataSource;
  retrievalDate: Date;
  processingSteps: ProcessingStep[];
  confidence: 'observed' | 'derived' | 'estimated' | 'generated';
  limitations: string[];
}
```

Categories:
1. **Observed** - Directly measured/surveyed
2. **Derived** - Computed from observed data
3. **Estimated** - Inferred with uncertainty
4. **Generated** - Procedurally created for visualization

## Performance Strategy

### Level of Detail (LOD)
- Terrain: Quad-tree tile hierarchy, screen-space error metric
- Buildings: Distance-based simplification, instanced rendering
- Layers: Viewport culling, zoom-level filtering

### Caching
- Tile cache: LRU in IndexedDB (frontend) + Redis (backend)
- Processed geometries: File-based cache with content-addressable keys
- Analysis results: Memoized with input hash

### Loading
- Progressive: Low-res first, refine on demand
- Priority: Viewport center → edges → background
- Cancellation: AbortController for superseded requests

## Security

- File upload: Type validation, size limits (100MB default), sandboxed processing
- Archive extraction: Safe paths, no symlinks, size limits
- CRS/Geometry: Validation against known exploits
- External URLs: Allowlist, timeout, no internal network access
- API: Input validation, rate limiting, CORS policy

## Deployment

### Development
```bash
# Frontend
cd frontend && npm install && npm run dev

# Backend
cd backend && pip install -r requirements.txt && uvicorn main:app --reload
```

### Production
- Frontend: Static build → nginx/CDN
- Backend: Gunicorn + Uvicorn workers → reverse proxy
- Database: PostgreSQL with PostGIS
- Cache: Redis cluster
- File storage: S3-compatible or network filesystem

## Extension Points

1. **New Data Provider**: Implement `DataProvider` interface, register in registry
2. **New Analysis Tool**: Add backend endpoint, frontend tool component
3. **New Layer Type**: Extend layer schema, add renderer component
4. **New Export Format**: Add serializer in export pipeline
5. **New Visualization Mode**: Add mode config, renderer pipeline

## Bosnia and Herzegovina Focus

Initial data priorities for BiH:
- **Terrain**: Copernicus DEM 30m (EU-DEM), SRTM 30m fallback
- **Buildings**: OSM building footprints (overpass-turbo), Overture Maps
- **Boundaries**: GADM, OSM administrative boundaries
- **Imagery**: Public WMS services where licensed
- **Environmental**: Copernicus land cover, national hydrological data

## Known Limitations

- Building heights: OSM often lacks height tags; estimates marked clearly
- Imagery: High-res satellite requires commercial licenses
- Real-time data: Weather/environmental near-real-time via APIs only
- Offline: Requires pre-cached tiles for full offline operation