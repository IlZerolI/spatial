from fastapi import APIRouter, Query, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import asyncio

from app.core.config import settings
from app.services.building_service import (
    BuildingService, BuildingFeature, BuildingQueryResult, get_building_service
)

router = APIRouter(prefix="/buildings", tags=["buildings"])


class BuildingQuery(BaseModel):
    bbox: List[float] = Field(..., min_length=4, max_length=4, description="[minLon, minLat, maxLon, maxLat]")
    source: str = Field("osm", description="Data source: osm or overture")
    use_cache: bool = Field(True, description="Use cached results if available")


class BuildingResponse(BaseModel):
    buildings: List[Dict[str, Any]]
    count: int
    source: str
    bbox: List[float]
    queryTimeMs: float
    cacheHit: bool
    rateLimited: bool = False


class BuildingDetail(BaseModel):
    id: str
    geometry: Dict[str, Any]
    height: Optional[float]
    minHeight: float
    levels: Optional[int]
    type: Optional[str]
    name: Optional[str]
    heightSource: str
    heightConfidence: float
    properties: Dict[str, Any]
    dataSource: Dict[str, Any]


class BuildingStats(BaseModel):
    totalCount: int
    withHeight: int
    heightStats: Optional[Dict[str, Optional[float]]]
    byHeightSource: Dict[str, int]
    byType: Dict[str, int]
    bbox: List[float]


@router.post("/query", response_model=BuildingResponse)
async def query_buildings(
    query: BuildingQuery,
    service: BuildingService = Depends(get_building_service)
):
    """
    Query buildings within a bounding box.
    Uses Overpass API for OSM data with caching and rate limiting.
    """
    min_lon, min_lat, max_lon, max_lat = query.bbox
    
    try:
        result = await service.query_buildings(
            min_lon, min_lat, max_lon, max_lat,
            source=query.source,
            use_cache=query.use_cache
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Query failed: {str(e)}")
    
    # Convert BuildingFeature to dict for JSON serialization
    buildings_data = []
    for b in result.buildings:
        buildings_data.append({
            "id": b.id,
            "geometry": b.geometry,
            "height": b.height,
            "minHeight": b.min_height,
            "levels": b.levels,
            "type": b.building_type,
            "name": b.name,
            "heightSource": b.height_source,
            "heightConfidence": b.height_confidence,
            "properties": b.properties,
            "dataSource": b.data_source,
            "retrievalDate": b.retrieval_date,
        })
    
    return BuildingResponse(
        buildings=buildings_data,
        count=result.count,
        source=result.source,
        bbox=result.bbox,
        queryTimeMs=result.query_time_ms,
        cacheHit=result.cache_hit,
        rateLimited=result.rate_limited
    )


@router.get("/{building_id}", response_model=BuildingDetail)
async def get_building(
    building_id: str,
    service: BuildingService = Depends(get_building_service)
):
    """
    Get detailed information about a specific building.
    """
    building = service.get_building_by_id(building_id)
    
    if not building:
        # Try to fetch from Overpass if it's an OSM ID
        if building_id.startswith("osm_"):
            try:
                osm_id = building_id[4:]
                # Would need a separate Overpass query for single element
                pass
            except Exception:
                pass
        
        raise HTTPException(status_code=404, detail="Building not found")
    
    return BuildingDetail(
        id=building.id,
        geometry=building.geometry,
        height=building.height,
        minHeight=building.min_height,
        levels=building.levels,
        type=building.building_type,
        name=building.name,
        heightSource=building.height_source,
        heightConfidence=building.height_confidence,
        properties=building.properties,
        dataSource={
            "provider": "OpenStreetMap" if building.data_source == "osm" else "Overture Maps",
            "dataset": "OSM Buildings" if building.data_source == "osm" else "Overture Buildings",
            "retrievalDate": building.retrieval_date,
            "license": "ODbL 1.0" if building.data_source == "osm" else "CDLA-Permissive-2.0",
        }
    )


@router.get("/stats/summary", response_model=BuildingStats)
async def get_building_stats(
    minLon: float = Query(..., ge=-180, le=180),
    minLat: float = Query(..., ge=-90, le=90),
    maxLon: float = Query(..., ge=-180, le=180),
    maxLat: float = Query(..., ge=-90, le=90),
    service: BuildingService = Depends(get_building_service)
):
    """
    Get building statistics for a bounding box.
    Uses cached data if available.
    """
    bbox = (minLon, minLat, maxLon, maxLat)
    stats = service.get_stats(bbox)
    
    if "error" in stats:
        # Try to fetch fresh data
        try:
            result = await service.query_buildings(minLon, minLat, maxLon, maxLat, use_cache=False)
            stats = service.get_stats(bbox)
        except Exception:
            raise HTTPException(status_code=404, detail="No building data available for this area")
    if "error" in stats:
        raise HTTPException(status_code=404, detail="No building data available for this area")
    
    return BuildingStats(**stats)


@router.post("/clear-cache")
async def clear_building_cache(
    service: BuildingService = Depends(get_building_service)
):
    """Clear expired building cache entries."""
    service.cache.clear_expired()
    return {"status": "cache cleared"}


@router.get("/overpass/status")
async def overpass_status():
    """Check Overpass API status and rate limit info."""
    return {
        "endpoint": settings.OVERPASS_URL,
        "rateLimit": "1 request/second",
        "maxQueryArea": "0.25 deg² (~25km x 25km)",
        "timeout": "30 seconds",
        "userAgent": settings.NOMINATIM_USER_AGENT,
    }