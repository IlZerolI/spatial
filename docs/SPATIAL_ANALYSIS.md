# SPATIAL — Spatial Analysis Engine

## Overview

The spatial analysis engine provides server-side geospatial computation using GeoPandas, Shapely, and PyProj. All operations are projection-aware and return results with explicit units and precision information.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                   Spatial Analysis API                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  POST /api/v1/analysis/distance    → Distance/Path length   │
│  POST /api/v1/analysis/area        → Polygon area/perimeter │
│  POST /api/v1/analysis/elevation   → Point/Profile elevation│
│  POST /api/v1/analysis/point-in-polygon → Containment test  │
│  POST /api/v1/analysis/intersection → Geometry intersection │
│  POST /api/v1/analysis/buffer      → Buffer generation      │
│  POST /api/v1/analysis/simplify    → Geometry simplification│
│  POST /api/v1/analysis/bbox        → Bounding box           │
│  POST /api/v1/analysis/nearby      → Radius search          │
│  POST /api/v1/analysis/union       → Geometry union         │
│  POST /api/v1/analysis/difference  → Geometry difference    │
│  POST /api/v1/analysis/sym-difference → Symmetric difference│
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Coordinate Reference System Handling

### Internal Processing CRS

All measurements use **equal-area or equidistant projections** appropriate to the geometry location:

| Operation | Projection Strategy |
|-----------|---------------------|
| Distance | Geodesic (WGS84 ellipsoid) via `pyproj.Geod` |
| Area | UTM zone equal-area (EPSG:326xx/327xx) or LAEA |
| Buffer | UTM zone (meters) or azimuthal equidistant |
| Intersection | Native CRS (transform to common CRS first) |

### CRS Transformation Pipeline

```python
def get_utm_crs(geometry: BaseGeometry) -> str:
    """Determine optimal UTM zone for a geometry."""
    centroid = geometry.centroid
    zone = int((centroid.x + 180) / 6) + 1
    hemisphere = 'north' if centroid.y >= 0 else 'south'
    return f"EPSG:326{zone:02d}" if hemisphere == 'north' else f"EPSG:327{zone:02d}"

def transform_to_crs(geometry: BaseGeometry, target_crs: str) -> BaseGeometry:
    """Transform geometry to target CRS with optimal accuracy."""
    source_crs = "EPSG:4326"  # Internal storage
    transformer = pyproj.Transformer.from_crs(source_crs, target_crs, always_xy=True)
    return transform(transformer.transform, geometry)
```

## Distance Measurement

### Geodesic Distance

```python
from pyproj import Geod

geod = Geod(ellps="WGS84")

def geodesic_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate geodesic distance in meters."""
    _, _, distance = geod.inv(lon1, lat1, lon2, lat2)
    return distance

def path_distance(coordinates: List[Dict[str, float]]) -> float:
    """Calculate total path distance through coordinate sequence."""
    total = 0.0
    for i in range(1, len(coordinates)):
        c1, c2 = coordinates[i-1], coordinates[i]
        total += geodesic_distance(c1['latitude'], c1['longitude'], 
                                   c2['latitude'], c2['longitude'])
    return total
```

### Response Format

```json
{
  "distance": 1234.56,
  "units": "meters",
  "coordinates": [
    {"longitude": 18.4131, "latitude": 43.8563},
    {"longitude": 18.4200, "latitude": 43.8600}
  ],
  "method": "geodesic_wgs84",
  "precision": "millimeter"
}
```

## Area Measurement

### Projection-Aware Area

```python
def calculate_area(geometry: BaseGeometry, units: str = "metric") -> Dict:
    """Calculate area using appropriate equal-area projection."""
    # Get optimal UTM zone
    utm_crs = get_utm_crs(geometry)
    
    # Transform and calculate
    transformer = pyproj.Transformer.from_crs("EPSG:4326", utm_crs, always_xy=True)
    geom_projected = transform(transformer.transform, geometry)
    
    area_sq_m = geom_projected.area
    perimeter_m = geom_projected.length
    
    if units == "imperial":
        area_sq_m *= 0.000247105  # acres
        perimeter_m *= 3.28084    # feet
        area_unit = "acres"
        perimeter_unit = "feet"
    else:
        area_unit = "square_meters"
        perimeter_unit = "meters"
    
    return {
        "area": area_sq_m,
        "perimeter": perimeter_m,
        "areaUnit": area_unit,
        "perimeterUnit": perimeter_unit,
        "method": f"projected_{utm_crs}"
    }
```

### Response Format

```json
{
  "area": 123456.78,
  "perimeter": 1234.56,
  "units": "metric",
  "areaUnit": "square_meters",
  "perimeterUnit": "meters",
  "method": "projected_epsg_32633"
}
```

## Elevation Analysis

### Point Elevation

```python
async def get_point_elevation(lon: float, lat: float, dataset: str = "copernicus") -> float:
    """Query elevation at a single point."""
    # Implementation in terrain engine
    pass
```

### Elevation Profile

```python
def calculate_elevation_profile(points: List[ElevationPoint]) -> ElevationProfile:
    """Calculate profile statistics from elevation points."""
    elevations = [p.elevation for p in points if p.elevation is not None]
    
    if not elevations:
        return ElevationProfile(points=points, statistics=None)
    
    gain = 0.0
    loss = 0.0
    for i in range(1, len(elevations)):
        diff = elevations[i] - elevations[i-1]
        if diff > 0:
            gain += diff
        else:
            loss += abs(diff)
    
    return ElevationProfile(
        points=points,
        statistics={
            "min": min(elevations),
            "max": max(elevations),
            "mean": sum(elevations) / len(elevations),
            "gain": gain,
            "loss": loss,
            "range": max(elevations) - min(elevations)
        }
    )
```

## Spatial Queries

### Point in Polygon

```python
def point_in_polygon(point: Point, polygon: Polygon) -> bool:
    """Test if point is within polygon (including boundary)."""
    return polygon.contains(point) or polygon.touches(point)
```

### Intersection

```python
def geometry_intersection(geom1: BaseGeometry, geom2: BaseGeometry) -> IntersectionResult:
    """Compute intersection of two geometries."""
    if not geom1.intersects(geom2):
        return IntersectionResult(intersects=False, geometry=None, area=None)
    
    intersection_geom = geom1.intersection(geom2)
    
    if intersection_geom.is_empty:
        return IntersectionResult(intersects=True, geometry=None, area=0)
    
    # Calculate area in square meters
    utm_crs = get_utm_crs(intersection_geom)
    transformer = pyproj.Transformer.from_crs("EPSG:4326", utm_crs, always_xy=True)
    projected = transform(transformer.transform, intersection_geom)
    
    return IntersectionResult(
        intersects=True,
        geometry=mapping(intersection_geom),
        area=projected.area
    )
```

### Buffer Generation

```python
def create_buffer(geometry: BaseGeometry, distance: float, 
                  units: str = "meters", resolution: int = 16) -> BaseGeometry:
    """Create buffer around geometry in specified units."""
    # Convert distance to degrees for geographic CRS
    if units == "meters":
        distance_deg = distance / 111000.0
    elif units == "kilometers":
        distance_deg = distance * 1000 / 111000.0
    elif units == "feet":
        distance_deg = distance * 0.3048 / 111000.0
    elif units == "miles":
        distance_deg = distance * 1609.34 / 111000.0
    else:
        raise ValueError(f"Unknown units: {units}")
    
    buffered = geometry.buffer(distance_deg, resolution=resolution)
    return buffered
```

### Geometry Simplification

```python
def simplify_geometry(geometry: BaseGeometry, tolerance: float, 
                      preserve_topology: bool = True) -> SimplifyResult:
    """Simplify geometry using Douglas-Peucker algorithm."""
    original_vertices = count_vertices(geometry)
    
    simplified = geometry.simplify(tolerance, preserve_topology=preserve_topology)
    simplified_vertices = count_vertices(simplified)
    
    reduction = (1 - simplified_vertices / original_vertices) * 100
    
    return SimplifyResult(
        geometry=mapping(simplified),
        originalVertices=original_vertices,
        simplifiedVertices=simplified_vertices,
        reductionPercent=reduction
    )
```

### Bounding Box

```python
def compute_bbox(geometries: List[BaseGeometry]) -> BoundingBoxResult:
    """Compute bounding box of multiple geometries."""
    min_lon, min_lat = 180.0, 90.0
    max_lon, max_lat = -180.0, -90.0
    
    for geom in geometries:
        bounds = geom.bounds
        min_lon = min(min_lon, bounds[0])
        min_lat = min(min_lat, bounds[1])
        max_lon = max(max_lon, bounds[2])
        max_lat = max(max_lat, bounds[3])
    
    return BoundingBoxResult(
        bbox=[min_lon, min_lat, max_lon, max_lat],
        center={"longitude": (min_lon + max_lon) / 2, "latitude": (min_lat + max_lat) / 2}
    )
```

### Nearby Search

```python
def nearby_search(features: List[Feature], point: Point, 
                  radius: float, units: str = "meters") -> List[Feature]:
    """Find features within radius of a point."""
    # Convert radius to degrees
    if units == "meters":
        radius_deg = radius / 111000.0
    elif units == "kilometers":
        radius_deg = radius * 1000 / 111000.0
    else:
        raise ValueError(f"Unsupported units: {units}")
    
    # Create search circle
    search_circle = point.buffer(radius_deg)
    
    results = []
    for feature in features:
        geom = shape(feature.geometry)
        if geom.intersects(search_circle):
            # Calculate exact distance
            dist = geom.distance(point) * 111000.0  # approximate
            feature.properties["_distance"] = dist
            results.append(feature)
    
    # Sort by distance
    results.sort(key=lambda f: f.properties.get("_distance", float('inf')))
    return results
```

## Geometry Operations

### Boolean Operations

```python
def geometry_union(geom1: BaseGeometry, geom2: BaseGeometry) -> BaseGeometry:
    """Union of two geometries."""
    return geom1.union(geom2)

def geometry_difference(geom1: BaseGeometry, geom2: BaseGeometry) -> BaseGeometry:
    """Difference (geom1 - geom2)."""
    return geom1.difference(geom2)

def geometry_symmetric_difference(geom1: BaseGeometry, geom2: BaseGeometry) -> BaseGeometry:
    """Symmetric difference (XOR)."""
    return geom1.symmetric_difference(geom2)
```

## Error Handling & Validation

### Input Validation

```python
def validate_geometry_input(geom_dict: Dict) -> BaseGeometry:
    """Validate and convert GeoJSON geometry to Shapely."""
    try:
        geom = shape(geom_dict)
        if not geom.is_valid:
            geom = make_valid(geom)
        if geom.is_empty:
            raise ValueError("Geometry is empty")
        return geom
    except Exception as e:
        raise ValidationError(f"Invalid geometry: {str(e)}")
```

### Precision & Accuracy

| Operation | Method | Expected Accuracy |
|-----------|--------|-------------------|
| Distance | Geodesic (Vincenty) | < 1mm |
| Area | UTM projected | < 0.1% |
| Buffer | UTM projected | < 1m |
| Intersection | UTM projected | < 0.1% |
| Simplification | Douglas-Peucker | User-defined tolerance |

### Result Metadata

Every analysis response includes:

```json
{
  "result": { ... },
  "metadata": {
    "executionTimeMs": 12,
    "method": "geodesic_wgs84",
    "crsUsed": "EPSG:4326 / EPSG:32633",
    "precision": "millimeter",
    "warnings": []
  }
}
```

## Performance Optimization

### Spatial Indexing

```python
# Backend: R-tree index for feature collections
from rtree import index

class SpatialIndex:
    def __init__(self, features: List[Feature]):
        self.idx = index.Index()
        self.features = features
        for i, feat in enumerate(features):
            geom = shape(feat.geometry)
            self.idx.insert(i, geom.bounds)
    
    def query_bbox(self, bbox: Tuple[float, float, float, float]) -> List[Feature]:
        return [self.features[i] for i in self.idx.intersection(bbox)]
    
    def query_radius(self, point: Point, radius_deg: float) -> List[Feature]:
        # Approximate with bbox first
        bbox = point.buffer(radius_deg).bounds
        candidates = self.query_bbox(bbox)
        # Filter by exact distance
        return [f for f in candidates if shape(f.geometry).distance(point) <= radius_deg]
```

### Caching

| Operation | Cache Key | TTL |
|-----------|-----------|-----|
| Distance | Hash of coordinates | 1 hour |
| Area | Hash of geometry | 1 hour |
| Profile | Hash of path + dataset | 1 hour |
| Intersection | Hash of both geometries | 1 hour |

### Async Processing

```python
# Heavy operations use Celery
@celery_app.task
def compute_large_intersection(geom1_wkt: str, geom2_wkt: str) -> dict:
    geom1 = wkt.loads(geom1_wkt)
    geom2 = wkt.loads(geom2_wkt)
    return geometry_intersection(geom1, geom2).model_dump()
```

## Testing

### Reference Test Cases

```python
# Distance tests
assert abs(geodesic_distance(0, 0, 0, 1) - 111319.5) < 1  # 1° at equator
assert abs(geodesic_distance(0, 0, 1, 0) - 110574.4) < 1  # 1° meridian

# Area tests
square = Polygon([(0,0), (0.01,0), (0.01,0.01), (0,0.01)])
area_result = calculate_area(square)
# ~111km × 111km = ~12,321 km² at equator
assert abs(area_result["area"] - 12321000000) < 1000000

# Buffer tests
point = Point(0, 0)
buffer_1km = create_buffer(point, 1000, "meters")
# Should be ~0.009° radius
assert abs(buffer_1km.centroid.x) < 0.0001

# Point in polygon
poly = Polygon([(0,0), (10,0), (10,10), (0,10)])
assert point_in_polygon(Point(5,5), poly) == True
assert point_in_polygon(Point(15,5), poly) == False
```

### Property-Based Tests

Using Hypothesis for geometry property testing:
- Area invariance under translation
- Buffer commutativity
- Union associativity
- Simplification idempotence

## Future Extensions

- [ ] **3D Analysis:** Volumes, viewsheds, skyline
- [ ] **Network Analysis:** Routing, isochrones, centrality
- [ ] **Raster Analysis:** Zonal statistics, cost surfaces
- [ ] **Time Series:** Change detection, animation
- [ ] **Statistical:** Hotspot analysis, clustering
- [ ] **Hydrology:** Flow accumulation, watersheds
- [ ] **Visibility:** Line-of-sight, viewshed