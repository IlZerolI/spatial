# SPATIAL — Supported Geospatial Formats

This document details all geospatial formats supported by SPATIAL for import and export.

## Import Formats

### 1. GeoJSON (.geojson, .json)

**Specification:** [RFC 7946](https://tools.ietf.org/html/rfc7946)

**Support Level:** Full

| Feature | Support |
|---------|---------|
| Geometry Types | Point, LineString, Polygon, MultiPoint, MultiLineString, MultiPolygon, GeometryCollection |
| CRS | Auto-detect (CRS object, default WGS84) |
| Properties | All JSON types preserved |
| Bounding Box | Supported (bbox member) |
| Streaming | Large files via chunked parsing |

**Import Options:**
```json
{
  "targetCRS": "EPSG:4326",
  "validateGeometry": true,
  "fixInvalidGeometry": true,
  "propertyMapping": {}
}
```

**Limitations:**
- Single file size limit: 100MB
- Feature count limit: 1,000,000
- CRS transformation for non-WGS84 requires PROJ data

### 2. KML (.kml)

**Specification:** [OGC KML 2.2](https://www.ogc.org/standards/kml)

**Support Level:** Full (via GDAL/Fiona)

| Feature | Support |
|---------|---------|
| Geometry Types | Point, LineString, Polygon, MultiGeometry |
| Styles | Basic (color, width, opacity) imported as properties |
| Folders/Structure | Flattened to single layer |
| NetworkLinks | Not followed |
| Time/Animation | Not supported |
| ExtendedData | Imported as properties |

**Import Options:**
```json
{
  "targetCRS": "EPSG:4326",
  "includeStyles": true,
  "flattenFolders": true
}
```

**Limitations:**
- Complex styles simplified
- 3D models (COllada) not imported
- Large KML files may be slow

### 3. GPX (.gpx)

**Specification:** [GPX 1.1](https://www.topografix.com/GPX/1/1/)

**Support Level:** Tracks and Waypoints

| Feature | Support |
|---------|---------|
| Waypoints (wpt) | Point layer |
| Tracks (trk) | LineString layer (segments combined) |
| Routes (rte) | LineString layer |
| Metadata | Imported as layer properties |
| Extensions | Imported as properties (GPX Garmin, etc.) |

**Import Options:**
```json
{
  "targetCRS": "EPSG:4326",
  "splitTracks": false,
  "includeElevation": true,
  "includeTime": true
}
```

**Limitations:**
- Elevation from track points preserved
- Heart rate, cadence, power in extensions
- Multiple tracks imported as single layer (use splitTracks)

### 4. CSV with Coordinates (.csv)

**Specification:** Custom (latitude/longitude columns)

**Support Level:** Full

**Required Columns (auto-detected):**
| Column Types | Example Names |
|--------------|---------------|
| Latitude | lat, latitude, y, ycoord, lat_wgs84 |
| Longitude | lon, longitude, lng, long, x, xcoord, lon_wgs84 |
| Elevation (optional) | ele, elevation, alt, altitude, z |
| Name/ID (optional) | name, id, label, title |

**Import Options:**
```json
{
  "targetCRS": "EPSG:4326",
  "latColumn": "auto",
  "lonColumn": "auto",
  "elevationColumn": "auto",
  "delimiter": ",",
  "encoding": "utf-8",
  "hasHeader": true
}
```

**Coordinate Formats Supported:**
- Decimal degrees: `43.8563, 18.4131`
- DMS: `43°51'22.7"N 18°24'47.2"E`
- DDM: `43°51.378'N 18°24.787'E`
- UTM: `33T 456789 4856789`

**Limitations:**
- No native geometry types beyond Point
- Line/Polygon require WKT column
- Large files (>10MB) use chunked processing

### 5. GeoPackage (.gpkg, .geopackage)

**Specification:** [OGC GeoPackage 1.3](https://www.geopackage.org/spec130/)

**Support Level:** Full

| Feature | Support |
|---------|---------|
| Vector Features | All geometry types |
| Raster Tiles | Not imported (use terrain system) |
| Multiple Tables | Each table → separate layer |
| Spatial Index | Utilized for performance |
| Triggers/Views | Not executed |
| Extensions | Core only |

**Import Options:**
```json
{
  "targetCRS": "EPSG:4326",
  "tableName": "auto", // or specific table
  "validateGeometry": true
}
```

**Limitations:**
- Single table per import (repeat for multiple)
- Raster tiles not supported for import
- Large databases may require chunked reading

### 6. Shapefile (.zip containing .shp, .shx, .dbf, .prj, etc.)

**Specification:** ESRI Shapefile Technical Description

**Support Level:** Full (via GDAL/Fiona)

| Feature | Support |
|---------|---------|
| Geometry Types | Point, LineString, Polygon, MultiPatch (as Polygon) |
| Encoding | Auto-detect (.cpg) or UTF-8 default |
| CRS | From .prj file (WKT) |
| Attribute Types | String, Integer, Double, Date, Logical |
| MultiPatch | Converted to Polygon (extrusion lost) |

**Import Options:**
```json
{
  "targetCRS": "EPSG:4326",
  "encoding": "auto",
  "zipPassword": null
}
```

**Limitations:**
- Must be uploaded as .zip archive
- 2GB file size limit (shapefile spec)
- Field names truncated to 10 chars (dBase limit)
- No null geometry support

## Export Formats

### 1. GeoJSON (.geojson)

**Features:**
- RFC 7946 compliant
- WGS84 (EPSG:4326) output
- Bounding box included
- All properties preserved
- Pretty-printed or compact

### 2. GeoPackage (.gpkg)

**Features:**
- Single layer per export
- Spatial index created
- CRS metadata stored
- UTF-8 encoding

### 3. KML (.kml)

**Features:**
- Basic styling preserved
- Folder structure: single layer
- Altitude mode: clampToGround

### 4. CSV (.csv)

**Features:**
- Coordinates as lat/lon columns
- All properties as columns
- WKT geometry column optional
- UTF-8 with BOM for Excel compatibility

### 5. SPATIAL Project (.spatial.json)

**Features:**
- Complete project state
- Camera, layers, annotations, measurements
- Embedded data references (not full data)
- Versioned format

## Coordinate Reference System (CRS) Handling

### Supported CRS

| CRS | Code | Description |
|-----|------|-------------|
| WGS84 | EPSG:4326 | Geographic (lat/lon) - **Default** |
| Web Mercator | EPSG:3857 | Web mapping standard |
| UTM Zones | EPSG:326xx / 327xx | Universal Transverse Mercator |
| ETRS89 / LAEA | EPSG:3035 | European equal-area |
| National Grids | Various | Country-specific (OSGB, CH1903, etc.) |

### CRS Detection Priority

1. Explicit `targetCRS` parameter
2. File metadata (.prj, CRS object, GeoPackage metadata)
3. Bounds heuristic (Web Mercator vs WGS84)
4. Default: EPSG:4326

### Transformation

- Uses PROJ via PyProj (backend) / proj4js (frontend)
- Grid shift files for high-accuracy transformations
- Fallback: Helmert 7-parameter if grids unavailable
- Warning logged if transformation accuracy < 1m

## Geometry Validation

### Validation Rules

| Check | Action |
|-------|--------|
| Empty geometry | Removed with warning |
| Invalid topology | Fixed with `make_valid()` |
| Self-intersections | Fixed |
| Ring orientation | Corrected (exterior CCW, interior CW) |
| Duplicate vertices | Removed |
| Coordinate precision | Rounded to 7 decimal places (~1cm) |

### Validation Report

Each import returns:
```json
{
  "warnings": [
    {"code": "INVALID_GEOMETRY_FIXED", "count": 5, "featureIds": [...]},
    {"code": "CRS_ASSUMED_WGS84", "message": "No CRS found, assuming WGS84"}
  ],
  "errors": [
    {"code": "PARSE_ERROR", "message": "..."}
  ],
  "statistics": {
    "inputFeatures": 1000,
    "outputFeatures": 995,
    "removedFeatures": 5,
    "geometryTypes": {"Point": 500, "Polygon": 495}
  }
}
```

## Large File Handling

### Chunked Processing

| Format | Chunk Size | Memory Limit |
|--------|------------|--------------|
| GeoJSON | 10,000 features | 500MB |
| CSV | 50,000 rows | 500MB |
| GeoPackage | 10,000 features | 500MB |
| Shapefile | 10,000 features | 500MB |

### Streaming Import

For files > 50MB:
1. Upload to temporary storage
2. Background task processes in chunks
3. Progress reported via WebSocket
4. Result stored as GeoParquet
5. Layer registered in project

## Performance Guidelines

### Recommended Limits

| Operation | Limit |
|-----------|-------|
| Single layer features | 100,000 |
| Total project features | 500,000 |
| Import file size | 100MB |
| Export features | 50,000 |

### Optimization Tips

1. **Simplify before import:** Use `analysis/simplify` endpoint
2. **Filter attributes:** Only import needed properties
3. **Use GeoPackage:** Better than Shapefile for large data
4. **Tile large layers:** Split by geographic extent
5. **Index spatial data:** Backend auto-creates spatial indexes

## Format-Specific Notes

### GeoJSON Best Practices

```json
{
  "type": "FeatureCollection",
  "bbox": [minLon, minLat, maxLon, maxLat],
  "features": [
    {
      "type": "Feature",
      "id": "unique-id",
      "geometry": { "type": "Point", "coordinates": [lon, lat] },
      "properties": { "name": "Example", "value": 123 }
    }
  ]
}
```

### CSV Template

```csv
name,latitude,longitude,elevation,description,category
"Sarajevo City Hall",43.8591,18.4215,550,"Historic building","landmark"
"Mostar Old Bridge",43.3373,17.8119,400,"UNESCO site","bridge"
```

### Shapefile Packaging

```
mydata.zip
├── mydata.shp      (required)
├── mydata.shx      (required)
├── mydata.dbf      (required)
├── mydata.prj      (recommended - WKT CRS)
├── mydata.cpg      (optional - encoding)
└── mydata.qix      (optional - spatial index)
```

## Error Codes

| Code | Description | Resolution |
|------|-------------|------------|
| `PARSE_ERROR` | File format invalid | Check file integrity |
| `CRS_TRANSFORM_ERROR` | CRS conversion failed | Verify source CRS, install PROJ grids |
| `INVALID_GEOMETRY` | Geometry cannot be fixed | Manual repair needed |
| `MEMORY_EXCEEDED` | File too large for memory | Use chunked import |
| `UNSUPPORTED_GEOMETRY` | Geometry type not supported | Convert to supported type |
| `ENCODING_ERROR` | Character encoding issue | Specify encoding or convert to UTF-8 |
| `MISSING_COORDINATES` | CSV missing lat/lon columns | Add coordinate columns |

## Future Format Support

Planned:
- [ ] FlatGeobuf (.fgb)
- [ ] Parquet (GeoParquet) direct import
- [ ] TopoJSON
- [ ] Mapbox Vector Tiles (MVT) import
- [ ] CityGML / IFC (BIM)
- [ ] LAS/LAZ (LiDAR)
- [ ] NetCDF (climate data)