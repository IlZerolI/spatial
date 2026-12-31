# SPATIAL — Data Sources Reference

This document catalogs all external data sources used by SPATIAL, their licenses, access methods, and integration details.

## Primary Data Sources

### 1. Copernicus DEM (Digital Elevation Model)

| Property | Details |
|----------|---------|
| **Provider** | European Commission / ESA |
| **Dataset** | Copernicus DEM 30m (GLO-30) |
| **Resolution** | 30 meters (1 arc-second) |
| **Coverage** | Global (60°N to 56°S) |
| **Format** | Cloud Optimized GeoTIFF (COG) |
| **License** | CC BY 4.0 |
| **Attribution** | "Contains modified Copernicus DEM data 2024" |
| **Access** | AWS S3: `s3://copernicus-dem-30m/` |
| **API** | STAC catalog, direct S3 access |
| **Limitations** | Void-filled, not survey-grade; artifacts in steep terrain |

**Integration:**
- Tile access via XYZ scheme from AWS S3
- Cached locally in `data/tiles/copernicus/`
- Used for terrain rendering and elevation queries

### 2. SRTM (Shuttle Radar Topography Mission)

| Property | Details |
|----------|---------|
| **Provider** | NASA / NGA |
| **Dataset** | SRTM 1 Arc-Second (30m) / 3 Arc-Second (90m) |
| **Resolution** | 30m (US) / 90m (Global) |
| **Coverage** | 60°N to 56°S |
| **Format** | GeoTIFF (hgt) |
| **License** | Public Domain |
| **Attribution** | "SRTM data distributed by NASA/NGA" |
| **Access** | EarthData, OpenTopography, direct download |
| **Limitations** | Void areas in high relief; older dataset (2000) |

**Integration:**
- Fallback when Copernicus unavailable
- Accessed via OpenTopography API
- Cached in `data/tiles/srtm/`

### 3. OpenStreetMap (OSM)

| Property | Details |
|----------|---------|
| **Provider** | OpenStreetMap Foundation |
| **Datasets** | Building footprints, roads, boundaries, POIs, landuse |
| **Resolution** | Variable (survey-grade to approximate) |
| **Coverage** | Global |
| **Format** | PBF, GeoJSON, Vector Tiles |
| **License** | ODbL 1.0 (Open Database License) |
| **Attribution** | "© OpenStreetMap contributors" |
| **Access** | Overpass API, Planet dumps, Geofabrik extracts |
| **Limitations** | Variable completeness; building heights often missing; volunteer data |

**Integration:**
- **Buildings:** Overpass API queries for bbox
- **Roads/POIs:** Vector tiles or Overpass
- **Boundaries:** Admin level extracts
- **Caching:** 7-day cache in `data/cache/osm/`

### 4. Overture Maps Foundation

| Property | Details |
|----------|---------|
| **Provider** | Overture Maps Foundation (Meta, Microsoft, Amazon, TomTom) |
| **Datasets** | Buildings, places, transportation, base |
| **Resolution** | Variable |
| **Coverage** | Global |
| **Format** | Parquet (columnar), GeoJSON |
| **License** | CDLA-Permissive-2.0 |
| **Attribution** | "© Overture Maps Foundation" |
| **Access** | AWS S3: `s3://overturemaps-west-2/` |
| **Limitations** | Newer dataset; building heights still sparse; schema evolving |

**Integration:**
- Buildings as supplement to OSM
- Direct Parquet reads for large areas
- Cached in `data/cache/overture/`

### 5. Nominatim (Geocoding)

| Property | Details |
|----------|---------|
| **Provider** | OpenStreetMap / Nominatim Community |
| **Service** | Forward & reverse geocoding |
| **Coverage** | Global (OSM-based) |
| **Format** | JSON |
| **License** | ODbL 1.0 (data), AGPL (software) |
| **Attribution** | "© OpenStreetMap contributors. Data provided by Nominatim." |
| **Access** | `https://nominatim.openstreetmap.org` |
| **Rate Limit** | 1 req/sec (public), respect `Retry-After` header |
| **Limitations** | Public instance shared; no bulk geocoding; address interpolation approximate |

**Integration:**
- Proxy through backend with caching
- User-Agent: `SPATIAL/0.1.0`
- Results cached 24h in `data/cache/geocoding/`

### 6. GADM (Global Administrative Areas)

| Property | Details |
|----------|---------|
| **Provider** | GADM / UC Davis |
| **Dataset** | Administrative boundaries (levels 0-5) |
| **Resolution** | High (survey-derived) |
| **Coverage** | Global |
| **Format** | GeoPackage, Shapefile, GeoJSON |
| **License** | Free for non-commercial use |
| **Attribution** | "GADM data version X.Y" |
| **Access** | `https://gadm.org/download_country.html` |
| **Limitations** | Non-commercial only; periodic updates; large files |

**Integration:**
- Pre-downloaded for BiH and neighbors
- Stored in `data/boundaries/gadm/`
- Used for admin boundary layers

### 7. Copernicus Land Cover (CLC)

| Property | Details |
|----------|---------|
| **Provider** | European Environment Agency / Copernicus |
| **Dataset** | CORINE Land Cover 2018, High Resolution Layers |
| **Resolution** | 100m (CLC), 10-20m (HRL) |
| **Coverage** | Europe (EEA39) |
| **Format** | GeoTIFF, GeoPackage |
| **License** | CC BY 4.0 |
| **Attribution** | "© European Union, Copernicus Land Monitoring Service" |
| **Access** | Copernicus Land Monitoring Service portal |
| **Limitations** | Europe only; 2018 reference year; minimum mapping unit 25ha |

**Integration:**
- Environmental visualization layers
- Cached in `data/environmental/clc/`

### 8. Open-Meteo

| Property | Details |
|----------|---------|
| **Provider** | Open-Meteo.com |
| **Datasets** | Weather forecasts, historical, climate |
| **Resolution** | 11km (ERA5), 1km (high-res) |
| **Coverage** | Global |
| **Format** | JSON |
| **License** | CC BY 4.0 (non-commercial), Commercial available |
| **Attribution** | "Weather data by Open-Meteo.com" |
| **Access** | `https://api.open-meteo.com` |
| **Rate Limit** | 10,000 req/day (free) |
| **Limitations** | Forecast only; no real-time observations; non-commercial free tier |

**Integration:**
- Weather overlay (temperature, precipitation, wind)
- Cached 1h in `data/cache/weather/`

## Bosnia and Herzegovina Specific Sources

### 1. BiH Geoportal (Agencija za geodetsku radnju)

| Property | Details |
|----------|---------|
| **Provider** | BiH Geodetic Authority |
| **Datasets** | Cadastre, orthophoto, DTM, admin units |
| **Access** | WMS/WFS services, download portal |
| **License** | National license (verify per dataset) |
| **Note** | Some datasets require registration/approval |

### 2. Federal Administration for Geodetic and Real Property Affairs (FUGA)

| Property | Details |
|----------|---------|
| **Provider** | FUGA (Federation BiH) |
| **Datasets** | Cadastre, topography, orthophoto |
| **Access** | Geoportal FBiH |
| **License** | CC BY 4.0 for open data |

### 3. Republic Administration for Geodetic and Real Property Affairs (RUGA)

| Property | Details |
|----------|---------|
| **Provider** | RUGA (Republika Srpska) |
| **Datasets** | Cadastre, topography, orthophoto |
| **Access** | Geoportal RS |
| **License** | CC BY 4.0 for open data |

### 4. Hydrographic Data (Agencija za vodno područje)

| Property | Details |
|----------|---------|
| **Provider** | Water Agency BiH |
| **Datasets** | River networks, basins, flood zones |
| **Access** | Geoportal, WMS |
| **License** | Open data (verify) |

## Data Provenance Model

Every data element in SPATIAL carries provenance metadata:

```json
{
  "source": {
    "provider": "Copernicus",
    "dataset": "DEM 30m",
    "url": "https://copernicus-dem-30m.s3.amazonaws.com/",
    "license": "CC BY 4.0",
    "attribution": "Contains modified Copernicus DEM data 2024"
  },
  "retrievalDate": "2024-01-15T10:30:00Z",
  "spatialCoverage": { "minLon": 15.7, "minLat": 42.5, "maxLon": 19.6, "maxLat": 45.3 },
  "resolution": "30m",
  "crs": "EPSG:4326",
  "confidence": "observed",
  "limitations": ["Void-filled", "Not survey-grade", "Artifacts in steep terrain"]
}
```

## Confidence Categories

| Category | Description | Examples |
|----------|-------------|----------|
| **observed** | Directly measured/surveyed | GPS surveyed points, LiDAR DEM, cadastral boundaries |
| **derived** | Computed from observed data | Slope from DEM, building height from levels × 3m |
| **estimated** | Inferred with uncertainty | Building height from type, interpolated elevation |
| **generated** | Procedurally created for visualization | Terrain mesh triangles, building extrusion geometry |

## License Compliance

### Required Attributions (Displayed in App)

1. **OpenStreetMap:** "© OpenStreetMap contributors"
2. **Copernicus:** "Contains modified Copernicus data [year]"
3. **SRTM:** "SRTM data distributed by NASA/NGA"
4. **Overture Maps:** "© Overture Maps Foundation"
5. **GADM:** "GADM data version X.Y"
6. **Open-Meteo:** "Weather data by Open-Meteo.com"

### License Restrictions

| License | Restriction | SPATIAL Compliance |
|---------|-------------|-------------------|
| ODbL 1.0 | Share-alike for derived databases | Only visualize, don't redistribute derived DB |
| CC BY 4.0 | Attribution required | Attribution in UI and exports |
| CDLA-Permissive-2.0 | Attribution, no endorsement | Attribution in UI |
| Public Domain | None | Free use |
| GADM Non-commercial | Non-commercial only | Internal/educational use only |

## Cache Strategy

| Data Type | Cache Location | TTL | Max Size |
|-----------|----------------|-----|----------|
| Terrain tiles | `data/tiles/` | 30 days | 5 GB |
| OSM buildings | `data/cache/osm/` | 7 days | 2 GB |
| Overture buildings | `data/cache/overture/` | 7 days | 2 GB |
| Geocoding | `data/cache/geocoding/` | 24 hours | 500 MB |
| Weather | `data/cache/weather/` | 1 hour | 100 MB |
| Boundaries | `data/boundaries/` | Permanent | 1 GB |

## Implemented Provider Architecture

### Terrain Provider Registry
The `TerrainProviderRegistry` (`backend/app/services/terrain_provider.py`) implements a fallback chain:

1. **CopernicusDEMProvider** - Primary, reads local COG files from `data/copernicus_dem/`
2. **SRTMProvider** - Fallback, reads local SRTM files from `data/srtm/`
3. **ProceduralTerrainProvider** - Explicit fallback, clearly labeled as generated

Each provider implements:
- `get_elevation(lon, lat)` - Single point sampling
- `get_elevations(coordinates)` - Batch sampling with tile grouping
- `get_tile(x, y, z)` - Web Mercator XYZ tile generation
- `supports_region(bbox)` - Coverage checking
- `get_metadata()` - Provider info and limitations

### Building Service
The `BuildingService` (`backend/app/services/building_service.py`) provides:

- **Overpass API integration** with rate limiting (1 req/sec, burst 2)
- **File-based caching** with 7-day TTL in `data/cache/`
- **Height provenance tracking**:
  - `explicit` - OSM `height=` tag (confidence 0.95)
  - `levels` - `building:levels` × 3m (confidence 0.6)
  - `type_estimate` - Building type defaults (confidence 0.4)
  - `unknown` - No height data (confidence 0.0)
- **Geometry validation** with `shapely.make_valid()`
- **Duplicate prevention** via ID tracking
- **Area limits** (0.25 deg² max per query)

### API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/terrain/elevation` | POST | Batch elevation queries with source attribution |
| `/terrain/elevation/point` | GET | Single point elevation |
| `/terrain/profile` | GET | Elevation profile along line |
| `/terrain/tile/{z}/{x}/{y}` | GET | Tile metadata |
| `/terrain/tile-data/{z}/{x}/{y}` | GET | 256x256 elevation grid |
| `/terrain/providers` | GET | Provider status and metadata |
| `/buildings/query` | POST | Bounding box building query |
| `/buildings/{id}` | GET | Building detail with provenance |
| `/buildings/stats/summary` | GET | Statistics by height source/type |
| `/buildings/overpass/status` | GET | Overpass API status |

## Adding a New Data Source

1. **Evaluate License:** Ensure compatible with SPATIAL's use case
2. **Document Source:** Add entry to this file
3. **Create Provider:** Implement `DataProvider` interface in `backend/app/services/providers/`
4. **Register:** Add to provider registry
5. **Configure:** Add API keys/endpoints to config
6. **Test:** Verify data quality and attribution
7. **Monitor:** Set up usage tracking and error alerting

## Data Quality Notes

### Known Issues

1. **OSM Building Heights:** ~60% missing in BiH; estimates marked as `estimated` with 0.4 confidence
2. **Copernicus DEM Voids:** Filled but may have artifacts >45° slopes
3. **Nominatim Rate Limits:** Public instance limited; consider self-hosted for production
4. **Boundary Disputes:** Admin boundaries may not reflect political reality
5. **Coordinate Precision:** CSV imports assumed WGS84; verify CRS before import

### Quality Indicators

Each layer displays:
- Source and retrieval date
- Resolution/accuracy
- Confidence level
- Known limitations
- License link