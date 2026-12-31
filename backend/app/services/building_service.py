"""
Building Data Service for SPATIAL

Handles real building data from OpenStreetMap (Overpass API) and Overture Maps.
Provides caching, rate limiting, geometry validation, and height classification.
"""
import os
import json
import hashlib
import asyncio
import time
from typing import List, Dict, Any, Optional, Tuple, Set
from dataclasses import dataclass, field
from pathlib import Path
from datetime import datetime, timedelta

import httpx
import numpy as np
from shapely.geometry import shape, Polygon, MultiPolygon, Point, box
from shapely.ops import transform
from shapely import is_valid, make_valid, buffer
import pyproj

from app.core.config import settings


@dataclass
class BuildingFeature:
    """Building with full metadata and height provenance."""
    id: str
    geometry: Dict[str, Any]  # GeoJSON Polygon/MultiPolygon
    height: Optional[float]
    min_height: float
    levels: Optional[int]
    building_type: Optional[str]
    name: Optional[str]
    # Height provenance
    height_source: str  # "explicit", "levels", "type_estimate", "unknown"
    height_confidence: float  # 0.0 - 1.0
    # Raw OSM tags
    properties: Dict[str, Any]
    # Data source info
    data_source: str  # "osm", "overture"
    retrieval_date: str


@dataclass
class BuildingQueryResult:
    """Result of a building query."""
    buildings: List[BuildingFeature]
    count: int
    bbox: List[float]
    source: str
    query_time_ms: float
    cache_hit: bool
    rate_limited: bool = False


class RateLimiter:
    """Token bucket rate limiter for API requests."""
    
    def __init__(self, rate: float, burst: int):
        self.rate = rate  # requests per second
        self.burst = burst
        self.tokens = float(burst)
        self.last_update = time.monotonic()
        self._lock = asyncio.Lock()
    
    async def acquire(self):
        async with self._lock:
            now = time.monotonic()
            elapsed = now - self.last_update
            self.tokens = min(self.burst, self.tokens + elapsed * self.rate)
            self.last_update = now
            
            if self.tokens >= 1:
                self.tokens -= 1
                return
            
            # Wait for token
            wait_time = (1 - self.tokens) / self.rate
            self.tokens = 0
        
        await asyncio.sleep(wait_time)


class BuildingCache:
    """File-based cache for building data with TTL."""
    
    def __init__(self, cache_dir: str, ttl_days: int = 7):
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.ttl = timedelta(days=ttl_days)
    
    def _cache_key(self, bbox: Tuple[float, float, float, float], source: str) -> str:
        key_str = f"{source}_{bbox[0]:.6f}_{bbox[1]:.6f}_{bbox[2]:.6f}_{bbox[3]:.6f}"
        return hashlib.sha256(key_str.encode()).hexdigest()[:32]
    
    def _cache_path(self, key: str) -> Path:
        return self.cache_dir / f"buildings_{key}.json"
    
    def _meta_path(self, key: str) -> Path:
        return self.cache_dir / f"buildings_{key}.meta.json"
    
    def get(self, bbox: Tuple[float, float, float, float], source: str) -> Optional[List[BuildingFeature]]:
        key = self._cache_key(bbox, source)
        path = self._cache_path(key)
        meta_path = self._meta_path(key)
        
        if not path.exists() or not meta_path.exists():
            return None
        
        # Check TTL
        try:
            with open(meta_path, 'r') as f:
                meta = json.load(f)
            cached_time = datetime.fromisoformat(meta['timestamp'])
            if datetime.now() - cached_time > self.ttl:
                return None
        except Exception:
            return None
        
        try:
            with open(path, 'r') as f:
                data = json.load(f)
            return [BuildingFeature(**b) for b in data]
        except Exception:
            return None
    
    def set(self, bbox: Tuple[float, float, float, float], source: str, buildings: List[BuildingFeature]):
        key = self._cache_key(bbox, source)
        path = self._cache_path(key)
        meta_path = self._meta_path(key)
        
        try:
            with open(path, 'w') as f:
                json.dump([b.__dict__ for b in buildings], f)
            with open(meta_path, 'w') as f:
                json.dump({"timestamp": datetime.now().isoformat()}, f)
        except Exception as e:
            print(f"Failed to cache buildings: {e}")
    
    def clear_expired(self):
        """Remove expired cache entries."""
        for meta_file in self.cache_dir.glob("buildings_*.meta.json"):
            try:
                with open(meta_file, 'r') as f:
                    meta = json.load(f)
                cached_time = datetime.fromisoformat(meta['timestamp'])
                if datetime.now() - cached_time > self.ttl:
                    key = meta_file.stem.replace("buildings_", "").replace(".meta", "")
                    data_file = self.cache_dir / f"buildings_{key}.json"
                    meta_file.unlink(missing_ok=True)
                    data_file.unlink(missing_ok=True)
            except Exception:
                pass


class BuildingService:
    """
    Service for fetching and processing real building data.
    
    Sources:
    - OpenStreetMap via Overpass API (primary)
    - Overture Maps (supplementary, future)
    
    Features:
    - Bounding box queries with area limits
    - Geometry validation and repair
    - Height extraction with provenance tracking
    - Request rate limiting (Overpass: 1 req/sec)
    - File-based caching with TTL
    - Duplicate detection and removal
    """
    
    # Overpass API limits
    OVERPASS_RATE_LIMIT = 1.0  # 1 request per second
    OVERPASS_BURST = 2
    MAX_QUERY_AREA_DEG2 = 0.25  # ~25km x 25km at equator
    MAX_FEATURES_PER_QUERY = 10000
    
    def __init__(self):
        self.rate_limiter = RateLimiter(self.OVERPASS_RATE_LIMIT, self.OVERPASS_BURST)
        self.cache = BuildingCache(settings.CACHE_DIR, ttl_days=7)
        self._seen_buildings: Set[str] = set()  # For duplicate detection within session
    
    def _bbox_key(self, bbox: Tuple[float, float, float, float]) -> str:
        return f"{bbox[0]:.6f},{bbox[1]:.6f},{bbox[2]:.6f},{bbox[3]:.6f}"
    
    async def query_buildings(
        self,
        min_lon: float,
        min_lat: float,
        max_lon: float,
        max_lat: float,
        source: str = "osm",
        use_cache: bool = True
    ) -> BuildingQueryResult:
        """
        Query buildings within a bounding box.
        
        Args:
            min_lon, min_lat, max_lon, max_lat: Bounding box in WGS84
            source: "osm" or "overture"
            use_cache: Whether to use cached results
            
        Returns:
            BuildingQueryResult with buildings and metadata
        """
        start_time = time.perf_counter()
        bbox = (min_lon, min_lat, max_lon, max_lat)
        
        # Validate bbox
        if min_lon >= max_lon or min_lat >= max_lat:
            raise ValueError("Invalid bounding box: min >= max")
        
        # Check area limit
        area_deg2 = (max_lon - min_lon) * (max_lat - min_lat)
        if area_deg2 > self.MAX_QUERY_AREA_DEG2:
            raise ValueError(f"Query area too large: {area_deg2:.4f} deg² (max {self.MAX_QUERY_AREA_DEG2} deg²)")
        
        # Try cache first
        cache_hit = False
        if use_cache:
            cached = self.cache.get(bbox, source)
            if cached:
                elapsed = (time.perf_counter() - start_time) * 1000
                return BuildingQueryResult(
                    buildings=cached,
                    count=len(cached),
                    bbox=list(bbox),
                    source=source,
                    query_time_ms=elapsed,
                    cache_hit=True
                )
        
        # Fetch from source
        if source == "osm":
            buildings = await self._fetch_osm_buildings(min_lon, min_lat, max_lon, max_lat)
        elif source == "overture":
            buildings = await self._fetch_overture_buildings(min_lon, min_lat, max_lon, max_lat)
        else:
            raise ValueError(f"Unknown source: {source}")
        
        # Cache results
        if use_cache and buildings:
            self.cache.set(bbox, source, buildings)
        
        elapsed = (time.perf_counter() - start_time) * 1000
        return BuildingQueryResult(
            buildings=buildings,
            count=len(buildings),
            bbox=list(bbox),
            source=source,
            query_time_ms=elapsed,
            cache_hit=False
        )
    
    async def _fetch_osm_buildings(
        self,
        min_lon: float,
        min_lat: float,
        max_lon: float,
        max_lat: float
    ) -> List[BuildingFeature]:
        """Fetch buildings from Overpass API."""
        await self.rate_limiter.acquire()
        
        query = f"""
        [out:json][timeout:30];
        (
          way["building"]({min_lat},{min_lon},{max_lat},{max_lon});
          relation["building"]({min_lat},{min_lon},{max_lat},{max_lon});
        );
        out body;
        >;
        out skel qt;
        """
        
        url = settings.OVERPASS_URL
        headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}
        
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(url, data={"data": query}, headers=headers)
                response.raise_for_status()
                data = response.json()
        except httpx.HTTPError as e:
            print(f"Overpass API error: {e}")
            # Return empty list on error - let caller handle fallback
            return []
        
        return self._parse_osm_response(data, min_lon, min_lat, max_lon, max_lat)
    
    def _parse_osm_response(
        self,
        data: dict,
        min_lon: float,
        min_lat: float,
        max_lon: float,
        max_lat: float
    ) -> List[BuildingFeature]:
        """Parse Overpass API response into BuildingFeature objects."""
        buildings = []
        nodes = {
            elem["id"]: (elem["lon"], elem["lat"]) 
            for elem in data.get("elements", []) 
            if elem["type"] == "node"
        }
        
        seen_ids = set()
        
        for elem in data.get("elements", []):
            if elem["type"] not in ("way", "relation"):
                continue
            
            tags = elem.get("tags", {})
            if "building" not in tags:
                continue
            
            # Handle relations (multipolygons)
            if elem["type"] == "relation":
                buildings_from_rel = self._parse_relation(elem, nodes, tags)
                for b in buildings_from_rel:
                    if b.id not in seen_ids:
                        seen_ids.add(b.id)
                        buildings.append(b)
                continue
            
            # Get geometry for ways
            coords = []
            for node_id in elem.get("nodes", []):
                if node_id in nodes:
                    coords.append(list(nodes[node_id]))
            
            if len(coords) < 4:
                continue
            
            # Close the ring
            if coords[0] != coords[-1]:
                coords.append(coords[0])
            
            # Validate geometry
            try:
                geom = Polygon(coords)
                if not is_valid(geom):
                    geom = make_valid(geom)
                if geom.is_empty or geom.area < 1.0:  # Less than 1 m² at equator
                    continue
                
                # Convert back to coordinates
                if geom.geom_type == "Polygon":
                    final_coords = [list(geom.exterior.coords)]
                    for interior in geom.interiors:
                        final_coords.append(list(interior.coords))
                elif geom.geom_type == "MultiPolygon":
                    final_coords = []
                    for poly in geom.geoms:
                        final_coords.append(list(poly.exterior.coords))
                        for interior in poly.interiors:
                            final_coords.append(list(interior.coords))
                else:
                    continue
            except Exception:
                continue
            
            # Extract height with provenance
            height, height_source, confidence = self._extract_height(tags)
            
            # Extract levels
            levels = None
            if "building:levels" in tags:
                try:
                    levels = int(tags["building:levels"])
                except ValueError:
                    pass
            
            building_type = tags.get("building")
            name = tags.get("name")
            
            building = BuildingFeature(
                id=f"osm_{elem['id']}",
                geometry={"type": geom.geom_type, "coordinates": final_coords},
                height=height,
                min_height=float(tags.get("min_height", 0)),
                levels=levels,
                building_type=building_type,
                name=name,
                height_source=height_source,
                height_confidence=confidence,
                properties=tags,
                data_source="osm",
                retrieval_date=datetime.utcnow().isoformat()
            )
            
            if building.id not in seen_ids:
                seen_ids.add(building.id)
                buildings.append(building)
        
        return buildings
    
    def _parse_relation(
        self,
        elem: dict,
        nodes: Dict[int, Tuple[float, float]],
        tags: Dict[str, str]
    ) -> List[BuildingFeature]:
        """Parse OSM relation (multipolygon) into building features."""
        buildings = []
        # Simplified - would need full relation member processing
        # For now, skip relations to avoid complexity
        return buildings
    
    def _extract_height(self, tags: Dict[str, str]) -> Tuple[Optional[float], str, float]:
        """
        Extract height with provenance tracking.
        
        Returns:
            (height_in_meters, source, confidence)
            
        Sources:
        - "explicit": height= tag present
        - "levels": building:levels * 3m
        - "type_estimate": based on building type
        - "unknown": no height information
        """
        # 1. Explicit height tag
        if "height" in tags:
            try:
                h = float(tags["height"])
                if h > 0 and h < 1000:  # Sanity check
                    return h, "explicit", 0.95
            except ValueError:
                pass
        
        # 2. Levels-based height
        if "building:levels" in tags:
            try:
                levels = int(tags["building:levels"])
                if levels > 0 and levels < 200:
                    return levels * 3.0, "levels", 0.7
            except ValueError:
                pass
        
        # 3. Type-based estimate
        btype = tags.get("building", "yes")
        estimated_height = self._estimate_height_by_type(btype)
        if estimated_height > 0:
            return estimated_height, "type_estimate", 0.4
        
        # 4. Unknown
        return None, "unknown", 0.0
    
    def _estimate_height_by_type(self, building_type: str) -> float:
        """Estimate height based on building type (in meters)."""
        estimates = {
            "house": 6.0, "residential": 9.0, "apartments": 15.0,
            "commercial": 12.0, "industrial": 8.0, "warehouse": 10.0,
            "office": 15.0, "retail": 6.0, "school": 9.0,
            "hospital": 20.0, "university": 12.0, "hotel": 18.0,
            "church": 15.0, "cathedral": 40.0, "mosque": 15.0,
            "tower": 50.0, "skyscraper": 100.0, "bunker": 5.0,
            "garage": 3.0, "shed": 2.5, "greenhouse": 3.0,
            "roof": 3.0, "carport": 2.5, "detached": 8.0,
            "terrace": 7.0, "semidetached_house": 8.0,
            "yes": 8.0,  # Generic building
        }
        return estimates.get(building_type, 8.0)
    
    async def _fetch_overture_buildings(
        self,
        min_lon: float,
        min_lat: float,
        max_lon: float,
        max_lat: float
    ) -> List[BuildingFeature]:
        """
        Fetch buildings from Overture Maps.
        Currently a placeholder - would require Parquet reading from S3.
        """
        # Overture Maps buildings are in Parquet format on S3
        # Implementation would use pyarrow to read relevant partitions
        # For now, return empty list
        return []
    
    def get_building_by_id(self, building_id: str) -> Optional[BuildingFeature]:
        """Get a specific building by ID (would query cache/database)."""
        # Not implemented - would require persistent storage
        return None
    
    def get_stats(self, bbox: Tuple[float, float, float, float]) -> Dict[str, Any]:
        """Get building statistics for a bounding box (uses cached data)."""
        cached = self.cache.get(bbox, "osm")
        if not cached:
            return {"error": "No cached data for this area"}
        
        buildings = cached
        heights = [b.height for b in buildings if b.height is not None]
        sources = {"explicit": 0, "levels": 0, "type_estimate": 0, "unknown": 0}
        types = {}
        
        for b in buildings:
            sources[b.height_source] = sources.get(b.height_source, 0) + 1
            t = b.building_type or "unknown"
            types[t] = types.get(t, 0) + 1
        
        return {
            "total_count": len(buildings),
            "with_height": len(heights),
            "height_stats": {
                "min": min(heights) if heights else None,
                "max": max(heights) if heights else None,
                "mean": sum(heights) / len(heights) if heights else None,
            },
            "by_height_source": sources,
            "by_type": types,
            "bbox": list(bbox),
        }


# Global service instance
building_service = BuildingService()


async def get_building_service() -> BuildingService:
    """Dependency injection for building service."""
    return building_service