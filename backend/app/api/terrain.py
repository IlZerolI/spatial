from fastapi import APIRouter, Query, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import math
import os
import hashlib
import json
from datetime import datetime

from app.core.config import settings
from app.services.terrain_provider import (
    TerrainProviderRegistry, TerrainTileData, get_terrain_registry,
    CopernicusDEMProvider, ElevationSample
)

router = APIRouter(prefix="/terrain", tags=["terrain"])


class ElevationQuery(BaseModel):
    coordinates: List[Dict[str, float]] = Field(..., description="List of {longitude, latitude} objects")
    dataset: Optional[str] = "auto"  # auto, copernicus, srtm, procedural


class ElevationResponse(BaseModel):
    elevations: List[Optional[float]]
    dataset: str
    resolution: float
    units: str = "meters"
    sources: List[str]  # Source for each elevation point
    confidences: List[float]  # Confidence for each point


class TileInfo(BaseModel):
    x: int
    y: int
    z: int
    url: str
    bounds: dict
    source: str
    minElevation: float
    maxElevation: float


class ProviderStatusResponse(BaseModel):
    providers: List[Dict[str, Any]]


@router.post("/elevation", response_model=ElevationResponse)
async def get_elevation(
    query: ElevationQuery,
    registry: TerrainProviderRegistry = Depends(get_terrain_registry)
):
    """
    Get elevation for a list of coordinates.
    Uses Copernicus DEM GLO-30 where available, falls back to SRTM, then procedural.
    """
    coordinates = [(c.get("longitude", 0), c.get("latitude", 0)) for c in query.coordinates]
    
    # Select provider based on dataset parameter
    if query.dataset == "copernicus":
        provider = next((p for p in registry.providers if isinstance(p, CopernicusDEMProvider)), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    elif query.dataset == "srtm":
        provider = next((p for p in registry.providers if p.get_metadata()["name"] == "SRTM 30m"), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    elif query.dataset == "procedural":
        provider = next((p for p in registry.providers if p.get_metadata()["name"] == "Procedural Fallback Terrain"), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    else:
        # Auto: use registry fallback chain
        results = await registry.get_elevations(coordinates)
    
    elevations = [r.elevation for r in results]
    sources = [r.source for r in results]
    confidences = [r.confidence for r in results]
    
    # Determine primary dataset used
    used_sources = set(s for s in sources if s != "procedural_fallback")
    primary_dataset = used_sources.pop() if used_sources else "procedural_fallback"
    
    return ElevationResponse(
        elevations=elevations,
        dataset=primary_dataset,
        resolution=30.0,
        units="meters",
        sources=sources,
        confidences=confidences
    )


@router.get("/elevation/point")
async def get_point_elevation(
    lon: float = Query(..., ge=-180, le=180),
    lat: float = Query(..., ge=-90, le=90),
    dataset: str = Query("auto"),
    registry: TerrainProviderRegistry = Depends(get_terrain_registry)
):
    coordinates = [(lon, lat)]
    
    if dataset == "copernicus":
        provider = next((p for p in registry.providers if isinstance(p, CopernicusDEMProvider)), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    elif dataset == "srtm":
        provider = next((p for p in registry.providers if p.get_metadata()["name"] == "SRTM 30m"), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    elif dataset == "procedural":
        provider = next((p for p in registry.providers if p.get_metadata()["name"] == "Procedural Fallback Terrain"), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    else:
        results = await registry.get_elevations(coordinates)
    
    result = results[0]
    return {
        "longitude": lon,
        "latitude": lat,
        "elevation": result.elevation,
        "dataset": result.source,
        "confidence": result.confidence,
        "units": "meters",
    }


@router.get("/profile")
async def get_elevation_profile(
    lon1: float = Query(..., ge=-180, le=180),
    lat1: float = Query(..., ge=-90, le=90),
    lon2: float = Query(..., ge=-180, le=180),
    lat2: float = Query(..., ge=-90, le=90),
    samples: int = Query(100, ge=10, le=1000),
    dataset: str = Query("auto"),
    registry: TerrainProviderRegistry = Depends(get_terrain_registry)
):
    """
    Get elevation profile along a line between two points.
    """
    points = []
    coordinates = []
    
    for i in range(samples + 1):
        t = i / samples
        lon = lon1 + (lon2 - lon1) * t
        lat = lat1 + (lat2 - lat1) * t
        coordinates.append((lon, lat))
    
    if dataset == "copernicus":
        provider = next((p for p in registry.providers if isinstance(p, CopernicusDEMProvider)), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    elif dataset == "srtm":
        provider = next((p for p in registry.providers if p.get_metadata()["name"] == "SRTM 30m"), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    elif dataset == "procedural":
        provider = next((p for p in registry.providers if p.get_metadata()["name"] == "Procedural Fallback Terrain"), None)
        if provider:
            results = await provider.get_elevations(coordinates)
        else:
            results = await registry.get_elevations(coordinates)
    else:
        results = await registry.get_elevations(coordinates)
    
    for i, (lon, lat) in enumerate(coordinates):
        result = results[i]
        dist = _haversine_distance(lat1, lon1, lat, lon) * 1000  # meters
        points.append({
            "distance": dist,
            "elevation": result.elevation,
            "coordinate": {"longitude": lon, "latitude": lat},
            "source": result.source,
            "confidence": result.confidence,
        })
    
    elevations = [p["elevation"] for p in points]
    valid_elevations = [e for e in elevations if e is not None]
    
    stats = {}
    if valid_elevations:
        stats = {
            "min": min(valid_elevations),
            "max": max(valid_elevations),
            "mean": sum(valid_elevations) / len(valid_elevations),
            "gain": _calculate_elevation_gain(valid_elevations),
            "loss": _calculate_elevation_loss(valid_elevations),
        }
    
    used_sources = set(p["source"] for p in points if p["source"] != "procedural_fallback")
    primary_dataset = used_sources.pop() if used_sources else "procedural_fallback"
    
    return {
        "profile": points,
        "statistics": stats,
        "dataset": primary_dataset,
        "units": "meters",
    }


@router.get("/tile/{z}/{x}/{y}")
async def get_terrain_tile(z: int, x: int, y: int, registry: TerrainProviderRegistry = Depends(get_terrain_registry)):
    """
    Get terrain tile info for a given XYZ tile coordinate.
    """
    if z < 0 or z > 14:
        raise HTTPException(status_code=400, detail="Zoom level must be between 0 and 14")
    
    max_tile = 2 ** z
    if x < 0 or x >= max_tile or y < 0 or y >= max_tile:
        raise HTTPException(status_code=404, detail="Tile not found")
    
    bounds = _tile_bounds(x, y, z)
    
    # Try to get real tile data
    tile_data = await registry.get_tile(x, y, z)
    
    if tile_data:
        source = tile_data.source
        min_elev = tile_data.min_elevation
        max_elev = tile_data.max_elevation
    else:
        # Fallback to procedural info
        source = "procedural_fallback"
        min_elev = 0
        max_elev = 1000
    
    tile_info = {
        "x": x,
        "y": y,
        "z": z,
        "bounds": bounds,
        "source": source,
        "minElevation": min_elev,
        "maxElevation": max_elev,
        "dataUrl": f"/api/v1/terrain/tile-data/{z}/{x}/{y}",
    }
    
    return tile_info


@router.get("/tile-data/{z}/{x}/{y}")
async def get_terrain_tile_data(z: int, x: int, y: int, registry: TerrainProviderRegistry = Depends(get_terrain_registry)):
    """
    Get actual terrain tile elevation data as a grid.
    Returns a 2D array of elevation values from real DEM data where available.
    """
    if z < 0 or z > 14:
        raise HTTPException(status_code=400, detail="Zoom level must be between 0 and 14")
    
    max_tile = 2 ** z
    if x < 0 or x >= max_tile or y < 0 or y >= max_tile:
        raise HTTPException(status_code=404, detail="Tile not found")
    
    tile_data = await registry.get_tile(x, y, z)
    
    if tile_data is None:
        # Generate procedural fallback
        bounds = _tile_bounds(x, y, z)
        resolution = 256
        min_lon, min_lat = bounds["minLon"], bounds["minLat"]
        max_lon, max_lat = bounds["maxLon"], bounds["maxLat"]
        
        data = []
        for i in range(resolution):
            row = []
            for j in range(resolution):
                lon = min_lon + (max_lon - min_lon) * (j / (resolution - 1))
                lat = min_lat + (max_lat - min_lat) * (i / (resolution - 1))
                elevation = _sample_procedural_elevation(lon, lat)
                row.append(elevation)
            data.append(row)
        
        return {
            "x": x, "y": y, "z": z,
            "width": resolution, "height": resolution,
            "data": data,
            "minElevation": min(min(row) for row in data),
            "maxElevation": max(max(row) for row in data),
            "noDataValue": -32768,
            "units": "meters",
            "source": "procedural_fallback",
            "warning": "No real elevation data available for this tile. Using procedural fallback."
        }
    
    # Convert numpy array to list
    data_list = tile_data.data.tolist()
    
    return {
        "x": tile_data.x,
        "y": tile_data.y,
        "z": tile_data.z,
        "width": tile_data.width,
        "height": tile_data.height,
        "data": data_list,
        "minElevation": tile_data.min_elevation,
        "maxElevation": tile_data.max_elevation,
        "noDataValue": tile_data.no_data_value,
        "units": "meters",
        "source": tile_data.source,
        "retrievalDate": tile_data.retrieval_date,
    }


@router.get("/providers", response_model=ProviderStatusResponse)
async def get_provider_status(registry: TerrainProviderRegistry = Depends(get_terrain_registry)):
    """Get status of all terrain data providers."""
    return ProviderStatusResponse(providers=registry.get_provider_status()["providers"])


@router.get("/providers/{provider_name}/tiles")
async def list_provider_tiles(provider_name: str):
    """List available tiles for a specific provider."""
    if provider_name == "copernicus":
        provider = CopernicusDEMProvider()
        tiles = provider.list_available_tiles()
        return {"provider": "copernicus", "tiles": tiles, "count": len(tiles)}
    else:
        raise HTTPException(status_code=404, detail=f"Provider {provider_name} not found or doesn't support tile listing")


@router.post("/providers/copernicus/download-tile")
async def download_copernicus_tile(
    tile_lon: int = Query(..., description="Tile longitude (e.g., 18 for Sarajevo)"),
    tile_lat: int = Query(..., description="Tile latitude (e.g., 43 for Sarajevo)")
):
    """
    Download a Copernicus DEM tile from AWS S3.
    Requires AWS credentials configured.
    """
    import boto3
    from botocore.exceptions import ClientError
    
    provider = CopernicusDEMProvider()
    filename = provider._tile_filename(tile_lon, tile_lat)
    local_path = provider.local_data_dir / filename
    
    if local_path.exists():
        return {"status": "already_exists", "path": str(local_path), "filename": filename}
    
    # S3 path for Copernicus DEM
    s3_key = f"Copernicus_DSM_COG_10_{filename}"
    bucket = "copernicus-dem-30m"
    
    try:
        s3 = boto3.client('s3', region_name='us-east-1')
        # Note: This requires AWS credentials and the bucket to be accessible
        # For public access, use unsigned requests or the requester pays bucket
        await asyncio.get_event_loop().run_in_executor(
            None, 
            lambda: s3.download_file(bucket, s3_key, str(local_path))
        )
        return {"status": "downloaded", "path": str(local_path), "filename": filename}
    except ClientError as e:
        error_code = e.response['Error']['Code']
        if error_code == '404':
            raise HTTPException(status_code=404, detail=f"Tile not found in S3: {filename}")
        elif error_code == '403':
            raise HTTPException(status_code=403, detail="Access denied. Check AWS credentials and bucket permissions.")
        else:
            raise HTTPException(status_code=500, detail=f"S3 error: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Download failed: {str(e)}")


def _tile_bounds(x: int, y: int, z: int) -> dict:
    """Calculate tile bounds in WGS84."""
    n = 2.0 ** z
    lon_min = x / n * 360.0 - 180.0
    lon_max = (x + 1) / n * 360.0 - 180.0
    # Web Mercator: y=0 is top (North), so lat_max corresponds to y, lat_min to y+1
    lat_rad_max = math.atan(math.sinh(math.pi * (1 - 2 * y / n)))
    lat_rad_min = math.atan(math.sinh(math.pi * (1 - 2 * (y + 1) / n)))
    lat_min = math.degrees(lat_rad_min)
    lat_max = math.degrees(lat_rad_max)
    return {
        "minLon": lon_min,
        "minLat": lat_min,
        "maxLon": lon_max,
        "maxLat": lat_max,
    }


def _haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate distance between two points in kilometers."""
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) *
         math.sin(dlon / 2) ** 2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


def _calculate_elevation_gain(elevations: List[float]) -> float:
    gain = 0.0
    for i in range(1, len(elevations)):
        diff = elevations[i] - elevations[i - 1]
        if diff > 0:
            gain += diff
    return gain


def _calculate_elevation_loss(elevations: List[float]) -> float:
    loss = 0.0
    for i in range(1, len(elevations)):
        diff = elevations[i] - elevations[i - 1]
        if diff < 0:
            loss += abs(diff)
    return loss


def _sample_procedural_elevation(lon: float, lat: float) -> float:
    """Procedural elevation fallback - explicitly not real data."""
    base = 0
    hills = math.sin(lon * 10) * math.cos(lat * 10) * 200
    mountains = math.sin(lon * 0.001) * math.cos(lat * 0.001) * 1500
    noise = (math.sin(lon * 50) * math.cos(lat * 50) +
             math.sin(lon * 100) * math.cos(lat * 100) * 0.5) * 50
    return max(0, base + hills + mountains + noise)