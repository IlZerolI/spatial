from fastapi import APIRouter, Query, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional
import httpx
import urllib.parse

from app.core.config import settings

router = APIRouter(prefix="/geocoding", tags=["geocoding"])


class LocationResult(BaseModel):
    id: str
    name: str
    displayName: str
    coordinate: dict
    type: str
    importance: float
    bbox: Optional[dict] = None
    address: Optional[dict] = None
    adminLevel: Optional[int] = None


class GeocodeResponse(BaseModel):
    results: List[LocationResult]
    attribution: str


class ReverseGeocodeResponse(BaseModel):
    results: List[LocationResult]
    attribution: str


@router.get("/search", response_model=GeocodeResponse)
async def search_locations(
    q: str = Query(..., min_length=1, description="Search query"),
    limit: int = Query(10, ge=1, le=50),
    bbox: Optional[str] = Query(None, description="Bounding box as minLon,minLat,maxLon,maxLat"),
    language: str = Query("en", description="Language code"),
):
    params = {
        "q": q,
        "format": "json",
        "limit": limit,
        "addressdetails": 1,
        "extratags": 1,
        "namedetails": 1,
        "accept-language": language,
    }

    if bbox:
        try:
            min_lon, min_lat, max_lon, max_lat = map(float, bbox.split(","))
            params["viewbox"] = f"{min_lon},{min_lat},{max_lon},{max_lat}"
            params["bounded"] = 1
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid bbox format. Use minLon,minLat,maxLon,maxLat")

    url = f"{settings.NOMINATIM_URL}/search"
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            response = await client.get(url, params=params, headers=headers)
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPError as e:
            raise HTTPException(status_code=502, detail=f"Geocoding service error: {str(e)}")

    results = []
    for item in data:
        results.append(LocationResult(
            id=f"nominatim_{item.get('place_id', '')}",
            name=item.get("display_name", "").split(",")[0],
            displayName=item.get("display_name", ""),
            coordinate={
                "longitude": float(item["lon"]),
                "latitude": float(item["lat"]),
            },
            type=item.get("type", "unknown"),
            importance=float(item.get("importance", 0)),
            bbox={
                "minLon": float(item["boundingbox"][2]),
                "minLat": float(item["boundingbox"][0]),
                "maxLon": float(item["boundingbox"][3]),
                "maxLat": float(item["boundingbox"][1]),
            } if item.get("boundingbox") else None,
            address=item.get("address"),
            adminLevel=_get_admin_level(item.get("type", "")),
        ))

    return GeocodeResponse(
        results=results,
        attribution="© OpenStreetMap contributors. Data provided by Nominatim."
    )


@router.get("/reverse", response_model=ReverseGeocodeResponse)
async def reverse_geocode(
    lon: float = Query(..., ge=-180, le=180),
    lat: float = Query(..., ge=-90, le=90),
    language: str = Query("en"),
    zoom: int = Query(18, ge=0, le=18),
):
    params = {
        "lon": lon,
        "lat": lat,
        "format": "json",
        "addressdetails": 1,
        "extratags": 1,
        "namedetails": 1,
        "accept-language": language,
        "zoom": zoom,
    }

    url = f"{settings.NOMINATIM_URL}/reverse"
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            response = await client.get(url, params=params, headers=headers)
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPError as e:
            raise HTTPException(status_code=502, detail=f"Geocoding service error: {str(e)}")

    if not data:
        return ReverseGeocodeResponse(results=[], attribution="© OpenStreetMap contributors")

    item = data
    results = [LocationResult(
        id=f"nominatim_{item.get('place_id', '')}",
        name=item.get("display_name", "").split(",")[0],
        displayName=item.get("display_name", ""),
        coordinate={"longitude": lon, "latitude": lat},
        type=item.get("type", "unknown"),
        importance=float(item.get("importance", 0)),
        address=item.get("address"),
        adminLevel=_get_admin_level(item.get("type", "")),
    )]

    return ReverseGeocodeResponse(
        results=results,
        attribution="© OpenStreetMap contributors. Data provided by Nominatim."
    )


@router.get("/structured", response_model=GeocodeResponse)
async def structured_search(
    street: Optional[str] = None,
    city: Optional[str] = None,
    county: Optional[str] = None,
    state: Optional[str] = None,
    country: Optional[str] = None,
    postalcode: Optional[str] = None,
    limit: int = Query(10, ge=1, le=50),
    language: str = Query("en"),
):
    params = {
        "format": "json",
        "limit": limit,
        "addressdetails": 1,
        "accept-language": language,
    }

    if street:
        params["street"] = street
    if city:
        params["city"] = city
    if county:
        params["county"] = county
    if state:
        params["state"] = state
    if country:
        params["country"] = country
    if postalcode:
        params["postalcode"] = postalcode

    url = f"{settings.NOMINATIM_URL}/search"
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            response = await client.get(url, params=params, headers=headers)
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPError as e:
            raise HTTPException(status_code=502, detail=f"Geocoding service error: {str(e)}")

    results = []
    for item in data:
        results.append(LocationResult(
            id=f"nominatim_{item.get('place_id', '')}",
            name=item.get("display_name", "").split(",")[0],
            displayName=item.get("display_name", ""),
            coordinate={
                "longitude": float(item["lon"]),
                "latitude": float(item["lat"]),
            },
            type=item.get("type", "unknown"),
            importance=float(item.get("importance", 0)),
            bbox={
                "minLon": float(item["boundingbox"][2]),
                "minLat": float(item["boundingbox"][0]),
                "maxLon": float(item["boundingbox"][3]),
                "maxLat": float(item["boundingbox"][1]),
            } if item.get("boundingbox") else None,
            address=item.get("address"),
            adminLevel=_get_admin_level(item.get("type", "")),
        ))

    return GeocodeResponse(
        results=results,
        attribution="© OpenStreetMap contributors. Data provided by Nominatim."
    )


def _get_admin_level(place_type: str) -> Optional[int]:
    admin_levels = {
        "country": 0,
        "state": 4,
        "region": 4,
        "county": 6,
        "city": 8,
        "town": 8,
        "village": 8,
        "municipality": 8,
        "suburb": 9,
        "neighbourhood": 10,
    }
    return admin_levels.get(place_type.lower())