from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any, Literal
import math
from shapely.geometry import shape, Point, LineString, Polygon, MultiPolygon, box
from shapely.ops import transform
from shapely import buffer, intersection, union, difference, symmetric_difference
import pyproj

router = APIRouter(prefix="/analysis", tags=["analysis"])


# Request/Response Models
class DistanceRequest(BaseModel):
    coordinates: List[Dict[str, float]] = Field(..., min_length=2)
    units: Literal["metric", "imperial"] = "metric"


class DistanceResponse(BaseModel):
    distance: float
    units: str
    coordinates: List[Dict[str, float]]


class AreaRequest(BaseModel):
    geometry: Dict[str, Any]
    units: Literal["metric", "imperial"] = "metric"


class AreaResponse(BaseModel):
    area: float
    perimeter: float
    units: str
    areaUnit: str


class PointInPolygonRequest(BaseModel):
    point: Dict[str, float]
    polygon: Dict[str, Any]


class PointInPolygonResponse(BaseModel):
    inside: bool
    point: Dict[str, float]


class IntersectionRequest(BaseModel):
    geometry1: Dict[str, Any]
    geometry2: Dict[str, Any]


class IntersectionResponse(BaseModel):
    intersects: bool
    geometry: Optional[Dict[str, Any]] = None
    area: Optional[float] = None


class BufferRequest(BaseModel):
    geometry: Dict[str, Any]
    distance: float = Field(..., gt=0)
    units: Literal["meters", "kilometers", "feet", "miles"] = "meters"
    resolution: int = 16


class BufferResponse(BaseModel):
    geometry: Dict[str, Any]
    distance: float
    units: str


class BoundingBoxRequest(BaseModel):
    geometries: List[Dict[str, Any]]


class BoundingBoxResponse(BaseModel):
    bbox: List[float]  # [minLon, minLat, maxLon, maxLat]
    center: Dict[str, float]


class SimplifyRequest(BaseModel):
    geometry: Dict[str, Any]
    tolerance: float = Field(..., gt=0)
    preserve_topology: bool = True


class SimplifyResponse(BaseModel):
    geometry: Dict[str, Any]
    original_vertices: int
    simplified_vertices: int


class NearbySearchRequest(BaseModel):
    point: Dict[str, float]
    radius: float = Field(..., gt=0)
    units: Literal["meters", "kilometers", "feet", "miles"] = "meters"
    layer_id: Optional[str] = None


class NearbySearchResponse(BaseModel):
    features: List[Dict[str, Any]]
    count: int


# Distance measurement
@router.post("/distance", response_model=DistanceResponse)
async def measure_distance(request: DistanceRequest):
    """
    Calculate distance between coordinates (point-to-point or path).
    """
    if len(request.coordinates) < 2:
        raise HTTPException(status_code=400, detail="At least 2 coordinates required")

    total_distance = 0.0
    coords = [(c["latitude"], c["longitude"]) for c in request.coordinates]

    for i in range(1, len(coords)):
        total_distance += _haversine_distance(coords[i-1][0], coords[i-1][1], coords[i][0], coords[i][1])

    if request.units == "imperial":
        total_distance *= 0.621371

    return DistanceResponse(
        distance=round(total_distance, 3),
        units="km" if request.units == "metric" else "mi",
        coordinates=request.coordinates,
    )


# Area measurement
@router.post("/area", response_model=AreaResponse)
async def measure_area(request: AreaRequest):
    """
    Calculate area and perimeter of a polygon.
    """
    try:
        geom = shape(request.geometry)
        if geom.geom_type not in ["Polygon", "MultiPolygon"]:
            raise HTTPException(status_code=400, detail="Geometry must be a Polygon or MultiPolygon")

        # Transform to equal-area projection for accurate area calculation
        # Use UTM zone based on centroid
        centroid = geom.centroid
        utm_zone = int((centroid.x + 180) / 6) + 1
        hemisphere = "north" if centroid.y >= 0 else "south"
        utm_crs = f"EPSG:326{utm_zone:02d}" if hemisphere == "north" else f"EPSG:327{utm_zone:02d}"

        transformer = pyproj.Transformer.from_crs("EPSG:4326", utm_crs, always_xy=True)
        geom_projected = transform(transformer.transform, geom)

        area_sq_m = geom_projected.area
        perimeter_m = geom_projected.length

        if request.units == "imperial":
            area_sq_m *= 0.000247105  # acres
            perimeter_m *= 3.28084  # feet

        return AreaResponse(
            area=round(area_sq_m, 3),
            perimeter=round(perimeter_m, 3),
            units="km²" if request.units == "metric" else "acres",
            areaUnit="square_meters" if request.units == "metric" else "square_feet",
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


# Point in polygon
@router.post("/point-in-polygon", response_model=PointInPolygonResponse)
async def point_in_polygon(request: PointInPolygonRequest):
    """
    Test if a point is inside a polygon.
    """
    try:
        point = Point(request.point["longitude"], request.point["latitude"])
        polygon = shape(request.polygon)

        if polygon.geom_type not in ["Polygon", "MultiPolygon"]:
            raise HTTPException(status_code=400, detail="Geometry must be a Polygon or MultiPolygon")

        inside = polygon.contains(point)

        return PointInPolygonResponse(inside=inside, point=request.point)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


# Intersection
@router.post("/intersection", response_model=IntersectionResponse)
async def check_intersection(request: IntersectionRequest):
    """
    Check if two geometries intersect and return intersection geometry.
    """
    try:
        geom1 = shape(request.geometry1)
        geom2 = shape(request.geometry2)

        intersects = geom1.intersects(geom2)

        result_geom = None
        area = None

        if intersects:
            intersection_geom = geom1.intersection(geom2)
            if not intersection_geom.is_empty:
                result_geom = intersection_geom.__geo_interface__
                # Calculate area in square meters
                centroid = intersection_geom.centroid
                utm_zone = int((centroid.x + 180) / 6) + 1
                hemisphere = "north" if centroid.y >= 0 else "south"
                utm_crs = f"EPSG:326{utm_zone:02d}" if hemisphere == "north" else f"EPSG:327{utm_zone:02d}"
                transformer = pyproj.Transformer.from_crs("EPSG:4326", utm_crs, always_xy=True)
                projected = transform(transformer.transform, intersection_geom)
                area = projected.area

        return IntersectionResponse(
            intersects=intersects,
            geometry=result_geom,
            area=area,
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


# Buffer
@router.post("/buffer", response_model=BufferResponse)
async def create_buffer(request: BufferRequest):
    """
    Create a buffer around a geometry.
    """
    try:
        geom = shape(request.geometry)

        # Convert distance to degrees (approximate)
        # 1 degree ≈ 111km at equator
        distance_deg = request.distance / 111000.0

        if request.units == "kilometers":
            distance_deg = request.distance * 1000 / 111000.0
        elif request.units == "feet":
            distance_deg = request.distance * 0.3048 / 111000.0
        elif request.units == "miles":
            distance_deg = request.distance * 1609.34 / 111000.0

        buffered = geom.buffer(distance_deg, resolution=request.resolution)

        return BufferResponse(
            geometry=buffered.__geo_interface__,
            distance=request.distance,
            units=request.units,
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


# Bounding box
@router.post("/bbox", response_model=BoundingBoxResponse)
async def compute_bbox(request: BoundingBoxRequest):
    """
    Compute bounding box of multiple geometries.
    """
    try:
        min_lon, min_lat = 180, 90
        max_lon, max_lat = -180, -90

        for geom_dict in request.geometries:
            geom = shape(geom_dict)
            bounds = geom.bounds
            min_lon = min(min_lon, bounds[0])
            min_lat = min(min_lat, bounds[1])
            max_lon = max(max_lon, bounds[2])
            max_lat = max(max_lat, bounds[3])

        return BoundingBoxResponse(
            bbox=[min_lon, min_lat, max_lon, max_lat],
            center={"longitude": (min_lon + max_lon) / 2, "latitude": (min_lat + max_lat) / 2},
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


# Simplify
@router.post("/simplify", response_model=SimplifyResponse)
async def simplify_geometry(request: SimplifyRequest):
    """
    Simplify a geometry using Douglas-Peucker algorithm.
    """
    try:
        geom = shape(request.geometry)
        original_vertices = _count_vertices(geom)

        simplified = geom.simplify(request.tolerance, preserve_topology=request.preserve_topology)
        simplified_vertices = _count_vertices(simplified)

        return SimplifyResponse(
            geometry=simplified.__geo_interface__,
            original_vertices=original_vertices,
            simplified_vertices=simplified_vertices,
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


# Geometry operations
@router.post("/union")
async def geometry_union(request: IntersectionRequest):
    """Union of two geometries."""
    try:
        geom1 = shape(request.geometry1)
        geom2 = shape(request.geometry2)
        result = geom1.union(geom2)
        return {"geometry": result.__geo_interface__}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


@router.post("/difference")
async def geometry_difference(request: IntersectionRequest):
    """Difference of two geometries (geom1 - geom2)."""
    try:
        geom1 = shape(request.geometry1)
        geom2 = shape(request.geometry2)
        result = geom1.difference(geom2)
        return {"geometry": result.__geo_interface__}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


@router.post("/sym-difference")
async def geometry_symmetric_difference(request: IntersectionRequest):
    """Symmetric difference of two geometries."""
    try:
        geom1 = shape(request.geometry1)
        geom2 = shape(request.geometry2)
        result = geom1.symmetric_difference(geom2)
        return {"geometry": result.__geo_interface__}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {str(e)}")


# Helper functions
def _haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) *
         math.sin(dlon / 2) ** 2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


def _count_vertices(geom) -> int:
    if geom.geom_type == "Point":
        return 1
    elif geom.geom_type == "LineString":
        return len(geom.coords)
    elif geom.geom_type == "Polygon":
        return len(geom.exterior.coords) + sum(len(interior.coords) for interior in geom.interiors)
    elif geom.geom_type in ["MultiPoint", "MultiLineString", "MultiPolygon", "GeometryCollection"]:
        return sum(_count_vertices(g) for g in geom.geoms)
    return 0