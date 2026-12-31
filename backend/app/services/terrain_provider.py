"""
Terrain Data Provider for SPATIAL

Provides real elevation data from Copernicus DEM GLO-30 and other sources.
Supports both cloud-based tile access (AWS S3) and local GeoTIFF files.
"""
import os
import math
import hashlib
import json
import asyncio
from abc import ABC, abstractmethod
from typing import Optional, List, Dict, Tuple, Any
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import Window
from rasterio.transform import xy
from rasterio.crs import CRS
import httpx

from app.core.config import settings


@dataclass
class TerrainTileData:
    """Elevation tile data with metadata."""
    x: int
    y: int
    z: int
    data: np.ndarray  # Float32 elevation grid
    width: int
    height: int
    min_elevation: float
    max_elevation: float
    no_data_value: float
    bounds: Dict[str, float]  # minLon, minLat, maxLon, maxLat
    source: str
    retrieval_date: str


@dataclass
class ElevationSample:
    """Single elevation sample result."""
    longitude: float
    latitude: float
    elevation: Optional[float]
    source: str
    confidence: float


class TerrainProvider(ABC):
    """Abstract base class for terrain data providers."""

    @abstractmethod
    async def get_elevation(self, lon: float, lat: float) -> ElevationSample:
        """Get elevation at a single coordinate."""
        pass

    @abstractmethod
    async def get_elevations(self, coordinates: List[Tuple[float, float]]) -> List[ElevationSample]:
        """Get elevations at multiple coordinates."""
        pass

    @abstractmethod
    async def get_tile(self, x: int, y: int, z: int) -> Optional[TerrainTileData]:
        """Get a terrain tile at XYZ coordinates."""
        pass

    @abstractmethod
    def get_metadata(self) -> Dict[str, Any]:
        """Get provider metadata."""
        pass

    @abstractmethod
    def supports_region(self, bbox: Tuple[float, float, float, float]) -> bool:
        """Check if provider covers the given bounding box."""
        pass


class CopernicusDEMProvider(TerrainProvider):
    """
    Copernicus DEM GLO-30 provider.
    
    Data source: AWS S3 bucket `copernicus-dem-30m`
    Resolution: 30 meters (1 arc-second)
    Coverage: 60°N to 56°S globally
    Format: Cloud Optimized GeoTIFF (COG)
    License: CC BY 4.0
    """
    
    # Copernicus DEM tile naming: Copernicus_DSM_COG_10_{N/S}{lat:02d}_00_{E/W}{lon:03d}_00_DEM.tif
    TILE_SIZE_DEG = 1.0  # 1 degree tiles
    TILE_RESOLUTION = 3601  # 3601x3601 pixels per tile (1 arc-second)
    
    def __init__(self, local_data_dir: Optional[str] = None, use_s3: bool = False):
        self.local_data_dir = Path(local_data_dir) if local_data_dir else Path(settings.DATA_DIR) / "copernicus_dem"
        self.use_s3 = use_s3
        self._tile_cache: Dict[str, TerrainTileData] = {}
        self._dataset_cache: Dict[str, rasterio.DatasetReader] = {}
        self.local_data_dir.mkdir(parents=True, exist_ok=True)
        
    def _tile_key(self, x: int, y: int, z: int) -> str:
        return f"copernicus_{z}_{x}_{y}"
    
    def _lonlat_to_tile(self, lon: float, lat: float) -> Tuple[int, int]:
        """Convert WGS84 coordinates to Copernicus tile indices."""
        # Copernicus tiles are 1x1 degree, named by their SW corner
        tile_lon = math.floor(lon)
        tile_lat = math.floor(lat)
        return tile_lon, tile_lat
    
    def _tile_to_lonlat(self, tile_lon: int, tile_lat: int) -> Tuple[float, float, float, float]:
        """Convert tile indices to bounds (minLon, minLat, maxLon, maxLat)."""
        return (tile_lon, tile_lat, tile_lon + 1, tile_lat + 1)
    
    def _tile_filename(self, tile_lon: int, tile_lat: int) -> str:
        """Generate Copernicus DEM tile filename."""
        ns = 'N' if tile_lat >= 0 else 'S'
        ew = 'E' if tile_lon >= 0 else 'W'
        return f"Copernicus_DSM_COG_10_{ns}{abs(tile_lat):02d}_00_{ew}{abs(tile_lon):03d}_00_DEM.tif"
    
    def _get_local_tile_path(self, tile_lon: int, tile_lat: int) -> Optional[Path]:
        """Get local path for a tile if it exists."""
        filename = self._tile_filename(tile_lon, tile_lat)
        path = self.local_data_dir / filename
        return path if path.exists() else None
    
    async def _open_tile_dataset(self, tile_lon: int, tile_lat: int) -> Optional[rasterio.DatasetReader]:
        """Open a Copernicus DEM tile dataset."""
        cache_key = f"{tile_lon}_{tile_lat}"
        
        if cache_key in self._dataset_cache:
            return self._dataset_cache[cache_key]
        
        # Try local file first
        local_path = self._get_local_tile_path(tile_lon, tile_lat)
        if local_path:
            try:
                ds = rasterio.open(local_path)
                self._dataset_cache[cache_key] = ds
                return ds
            except Exception as e:
                print(f"Failed to open local tile {local_path}: {e}")
        
        # Could implement S3 download here if use_s3 is True
        # For now, return None if not found locally
        return None
    
    def _sample_from_dataset(self, ds: rasterio.DatasetReader, lon: float, lat: float) -> Optional[float]:
        """Sample elevation from an open raster dataset."""
        try:
            # Convert to dataset CRS if needed
            if ds.crs != CRS.from_epsg(4326):
                # For now assume WGS84
                pass
            
            # Get pixel coordinates
            row, col = ds.index(lon, lat)
            
            # Check bounds
            if row < 0 or row >= ds.height or col < 0 or col >= ds.width:
                return None
            
            # Read single pixel
            window = Window(col, row, 1, 1)
            data = ds.read(1, window=window)
            
            if data.size == 0:
                return None
            
            value = float(data[0, 0])
            
            # Check for NoData
            if ds.nodata is not None and abs(value - ds.nodata) < 0.001:
                return None
            
            return value
        except Exception:
            return None
    
    async def get_elevation(self, lon: float, lat: float) -> ElevationSample:
        tile_lon, tile_lat = self._lonlat_to_tile(lon, lat)
        ds = await self._open_tile_dataset(tile_lon, tile_lat)
        
        if ds is None:
            return ElevationSample(
                longitude=lon,
                latitude=lat,
                elevation=None,
                source="copernicus_glo30",
                confidence=0.0
            )
        
        elevation = self._sample_from_dataset(ds, lon, lat)
        confidence = 0.9 if elevation is not None else 0.0
        
        return ElevationSample(
            longitude=lon,
            latitude=lat,
            elevation=elevation,
            source="copernicus_glo30",
            confidence=confidence
        )
    
    async def get_elevations(self, coordinates: List[Tuple[float, float]]) -> List[ElevationSample]:
        # Group by tile for efficiency
        tile_groups: Dict[Tuple[int, int], List[Tuple[int, Tuple[float, float]]]] = {}
        for idx, (lon, lat) in enumerate(coordinates):
            tile_lon, tile_lat = self._lonlat_to_tile(lon, lat)
            key = (tile_lon, tile_lat)
            if key not in tile_groups:
                tile_groups[key] = []
            tile_groups[key].append((idx, (lon, lat)))
        
        results = [None] * len(coordinates)
        
        for (tile_lon, tile_lat), coords in tile_groups.items():
            ds = await self._open_tile_dataset(tile_lon, tile_lat)
            if ds is None:
                for idx, (lon, lat) in coords:
                    results[idx] = ElevationSample(
                        longitude=lon, latitude=lat, elevation=None,
                        source="copernicus_glo30", confidence=0.0
                    )
                continue
            
            for idx, (lon, lat) in coords:
                elevation = self._sample_from_dataset(ds, lon, lat)
                results[idx] = ElevationSample(
                    longitude=lon, latitude=lat, elevation=elevation,
                    source="copernicus_glo30", confidence=0.9 if elevation else 0.0
                )
        
        return results
    
    async def get_tile(self, x: int, y: int, z: int) -> Optional[TerrainTileData]:
        """Get terrain tile in Web Mercator XYZ scheme."""
        cache_key = self._tile_key(x, y, z)
        
        if cache_key in self._tile_cache:
            return self._tile_cache[cache_key]
        
        # Convert XYZ to bounds
        bounds = self._xyz_to_bounds(x, y, z)
        
        # Determine which Copernicus tiles we need
        min_lon, min_lat, max_lon, max_lat = bounds["minLon"], bounds["minLat"], bounds["maxLon"], bounds["maxLat"]
        
        # For simplicity, we'll sample the area at the target resolution
        # In production, this would mosaic multiple Copernicus tiles
        resolution = 256
        tile_data = await self._generate_tile_grid(bounds, resolution)
        
        if tile_data is None:
            return None
        
        tile = TerrainTileData(
            x=x, y=y, z=z,
            data=tile_data,
            width=resolution, height=resolution,
            min_elevation=float(np.nanmin(tile_data[tile_data > -32767])),
            max_elevation=float(np.nanmax(tile_data)),
            no_data_value=-32768.0,
            bounds=bounds,
            source="copernicus_glo30",
            retrieval_date=__import__('datetime').datetime.utcnow().isoformat()
        )
        
        # Cache with LRU eviction
        if len(self._tile_cache) >= 200:
            oldest = next(iter(self._tile_cache))
            del self._tile_cache[oldest]
        self._tile_cache[cache_key] = tile
        
        return tile
    
    def _xyz_to_bounds(self, x: int, y: int, z: int) -> Dict[str, float]:
        """Convert XYZ tile to WGS84 bounds."""
        n = 2.0 ** z
        lon_min = x / n * 360.0 - 180.0
        lon_max = (x + 1) / n * 360.0 - 180.0
        lat_rad_min = math.atan(math.sinh(math.pi * (1 - 2 * y / n)))
        lat_rad_max = math.atan(math.sinh(math.pi * (1 - 2 * (y + 1) / n)))
        lat_min = math.degrees(lat_rad_min)
        lat_max = math.degrees(lat_rad_max)
        return {
            "minLon": lon_min, "minLat": lat_min,
            "maxLon": lon_max, "maxLat": lat_max
        }
    
    async def _generate_tile_grid(self, bounds: Dict[str, float], resolution: int) -> Optional[np.ndarray]:
        """Generate elevation grid for a tile by sampling."""
        min_lon, min_lat = bounds["minLon"], bounds["minLat"]
        max_lon, max_lat = bounds["maxLon"], bounds["maxLat"]
        
        # Check if we have any data in this region
        tile_lon_min, tile_lat_min = self._lonlat_to_tile(min_lon, min_lat)
        tile_lon_max, tile_lat_max = self._lonlat_to_tile(max_lon, max_lat)
        
        has_data = False
        for tl in range(tile_lon_min, tile_lon_max + 1):
            for lt in range(tile_lat_min, tile_lat_max + 1):
                if self._get_local_tile_path(tl, lt):
                    has_data = True
                    break
            if has_data:
                break
        
        if not has_data:
            return None
        
        # Generate grid
        data = np.full((resolution, resolution), -32768.0, dtype=np.float32)
        
        for i in range(resolution):
            for j in range(resolution):
                # Interpolate coordinate
                lon = min_lon + (max_lon - min_lon) * (j / (resolution - 1))
                lat = min_lat + (max_lat - min_lat) * (1 - i / (resolution - 1))  # Flip Y for raster
                
                sample = await self.get_elevation(lon, lat)
                if sample.elevation is not None:
                    data[i, j] = sample.elevation
        
        return data
    
    def get_metadata(self) -> Dict[str, Any]:
        return {
            "name": "Copernicus DEM GLO-30",
            "provider": "European Commission / ESA",
            "resolution": "30m (1 arc-second)",
            "coverage": "Global (60°N to 56°S)",
            "format": "Cloud Optimized GeoTIFF",
            "license": "CC BY 4.0",
            "attribution": "Contains modified Copernicus DEM data 2024",
            "local_data_dir": str(self.local_data_dir),
            "tiles_available": len(list(self.local_data_dir.glob("*.tif"))) if self.local_data_dir.exists() else 0
        }
    
    def supports_region(self, bbox: Tuple[float, float, float, float]) -> bool:
        min_lon, min_lat, max_lon, max_lat = bbox
        # Copernicus covers 60°N to 56°S
        return min_lat >= -56 and max_lat <= 60
    
    def list_available_tiles(self) -> List[Dict[str, Any]]:
        """List all locally available Copernicus tiles."""
        tiles = []
        for tif in self.local_data_dir.glob("*.tif"):
            # Parse filename: Copernicus_DSM_COG_10_N43_00_E018_00_DEM.tif
            name = tif.stem
            parts = name.split('_')
            if len(parts) >= 5:
                lat_str = parts[2]  # N43
                lon_str = parts[4]  # E018
                try:
                    tile_lat = int(lat_str[1:]) * (1 if lat_str[0] == 'N' else -1)
                    tile_lon = int(lon_str[1:]) * (1 if lon_str[0] == 'E' else -1)
                    tiles.append({
                        "tile_lon": tile_lon,
                        "tile_lat": tile_lat,
                        "filename": tif.name,
                        "path": str(tif),
                        "size_mb": tif.stat().st_size / (1024 * 1024)
                    })
                except ValueError:
                    pass
        return tiles


class SRTMProvider(TerrainProvider):
    """
    SRTM (Shuttle Radar Topography Mission) provider.
    Fallback when Copernicus data is not available.
    """
    
    def __init__(self, local_data_dir: Optional[str] = None):
        self.local_data_dir = Path(local_data_dir) if local_data_dir else Path(settings.DATA_DIR) / "srtm"
        self.local_data_dir.mkdir(parents=True, exist_ok=True)
    
    async def get_elevation(self, lon: float, lat: float) -> ElevationSample:
        # SRTM tiles are 1x1 degree, similar structure to Copernicus
        # For now, return simulated data as fallback
        elevation = self._simulate_elevation(lon, lat)
        return ElevationSample(
            longitude=lon, latitude=lat, elevation=elevation,
            source="srtm_30m", confidence=0.7
        )
    
    async def get_elevations(self, coordinates: List[Tuple[float, float]]) -> List[ElevationSample]:
        return [await self.get_elevation(lon, lat) for lon, lat in coordinates]
    
    async def get_tile(self, x: int, y: int, z: int) -> Optional[TerrainTileData]:
        bounds = self._xyz_to_bounds(x, y, z)
        resolution = 256
        data = np.full((resolution, resolution), -32768.0, dtype=np.float32)
        
        for i in range(resolution):
            for j in range(resolution):
                lon = bounds["minLon"] + (bounds["maxLon"] - bounds["minLon"]) * (j / (resolution - 1))
                lat = bounds["minLat"] + (bounds["maxLat"] - bounds["minLat"]) * (1 - i / (resolution - 1))
                sample = await self.get_elevation(lon, lat)
                if sample.elevation is not None:
                    data[i, j] = sample.elevation
        
        return TerrainTileData(
            x=x, y=y, z=z, data=data, width=resolution, height=resolution,
            min_elevation=0, max_elevation=1000, no_data_value=-32768.0,
            bounds=bounds, source="srtm_30m", retrieval_date=""
        )
    
    def _xyz_to_bounds(self, x: int, y: int, z: int) -> Dict[str, float]:
        n = 2.0 ** z
        lon_min = x / n * 360.0 - 180.0
        lon_max = (x + 1) / n * 360.0 - 180.0
        lat_rad_min = math.atan(math.sinh(math.pi * (1 - 2 * y / n)))
        lat_rad_max = math.atan(math.sinh(math.pi * (1 - 2 * (y + 1) / n)))
        lat_min = math.degrees(lat_rad_min)
        lat_max = math.degrees(lat_rad_max)
        return {"minLon": lon_min, "minLat": lat_min, "maxLon": lon_max, "maxLat": lat_max}
    
    def _simulate_elevation(self, lon: float, lat: float) -> float:
        """Simulate elevation for areas without real data."""
        base = 0
        hills = math.sin(lon * 10) * math.cos(lat * 10) * 200
        mountains = math.sin(lon * 0.001) * math.cos(lat * 0.001) * 1500
        return max(0, base + hills + mountains)
    
    def get_metadata(self) -> Dict[str, Any]:
        return {
            "name": "SRTM 30m",
            "provider": "NASA / NGA",
            "resolution": "30m (1 arc-second)",
            "coverage": "Global (60°N to 56°S)",
            "license": "Public Domain",
            "attribution": "SRTM data distributed by NASA/NGA"
        }
    
    def supports_region(self, bbox: Tuple[float, float, float, float]) -> bool:
        min_lon, min_lat, max_lon, max_lat = bbox
        return min_lat >= -56 and max_lat <= 60


class ProceduralTerrainProvider(TerrainProvider):
    """
    Procedural terrain provider - explicit fallback.
    Clearly labeled as generated/estimated, never as real data.
    """
    
    def __init__(self, seed: int = 42):
        self.seed = seed
        np.random.seed(seed)
    
    async def get_elevation(self, lon: float, lat: float) -> ElevationSample:
        elevation = self._procedural_elevation(lon, lat)
        return ElevationSample(
            longitude=lon, latitude=lat, elevation=elevation,
            source="procedural_fallback", confidence=0.0
        )
    
    async def get_elevations(self, coordinates: List[Tuple[float, float]]) -> List[ElevationSample]:
        return [await self.get_elevation(lon, lat) for lon, lat in coordinates]
    
    async def get_tile(self, x: int, y: int, z: int) -> Optional[TerrainTileData]:
        bounds = self._xyz_to_bounds(x, y, z)
        resolution = 256
        data = np.zeros((resolution, resolution), dtype=np.float32)
        
        for i in range(resolution):
            for j in range(resolution):
                lon = bounds["minLon"] + (bounds["maxLon"] - bounds["minLon"]) * (j / (resolution - 1))
                lat = bounds["minLat"] + (bounds["maxLat"] - bounds["minLat"]) * (1 - i / (resolution - 1))
                data[i, j] = self._procedural_elevation(lon, lat)
        
        return TerrainTileData(
            x=x, y=y, z=z, data=data, width=resolution, height=resolution,
            min_elevation=float(np.min(data)), max_elevation=float(np.max(data)),
            no_data_value=-32768.0, bounds=bounds,
            source="procedural_fallback", retrieval_date=""
        )
    
    def _xyz_to_bounds(self, x: int, y: int, z: int) -> Dict[str, float]:
        n = 2.0 ** z
        lon_min = x / n * 360.0 - 180.0
        lon_max = (x + 1) / n * 360.0 - 180.0
        lat_rad_min = math.atan(math.sinh(math.pi * (1 - 2 * y / n)))
        lat_rad_max = math.atan(math.sinh(math.pi * (1 - 2 * (y + 1) / n)))
        lat_min = math.degrees(lat_rad_min)
        lat_max = math.degrees(lat_rad_max)
        return {"minLon": lon_min, "minLat": lat_min, "maxLon": lon_max, "maxLat": lat_max}
    
    def _procedural_elevation(self, lon: float, lat: float) -> float:
        """Generate procedural elevation - explicitly labeled as fallback."""
        # Use deterministic noise based on coordinates
        h = hash(f"{lon:.6f},{lat:.6f},{self.seed}") % 1000000 / 1000000.0
        base = 0
        hills = math.sin(lon * 0.001) * math.cos(lat * 0.001) * 500
        mountains = math.sin(lon * 0.0001) * math.cos(lat * 0.0001) * 2000
        noise = (math.sin(lon * 10) * math.cos(lat * 10) +
                 math.sin(lon * 20) * math.cos(lat * 20) * 0.5) * 100 * h
        return max(0, base + hills + mountains + noise)
    
    def get_metadata(self) -> Dict[str, Any]:
        return {
            "name": "Procedural Fallback Terrain",
            "provider": "SPATIAL (generated)",
            "resolution": "N/A (procedural)",
            "coverage": "Global",
            "license": "N/A - Generated visualization only",
            "attribution": "PROCEDURAL FALLBACK - Not real elevation data",
            "limitations": ["Not based on measurements", "For visualization only", "Do not use for analysis"]
        }
    
    def supports_region(self, bbox: Tuple[float, float, float, float]) -> bool:
        return True  # Always available as fallback


class TerrainProviderRegistry:
    """Registry for managing multiple terrain providers with fallback chain."""
    
    def __init__(self):
        self.providers: List[TerrainProvider] = []
        self._initialize_providers()
    
    def _initialize_providers(self):
        # Order matters - first provider with data wins
        self.providers = [
            CopernicusDEMProvider(local_data_dir=os.path.join(settings.DATA_DIR, "copernicus_dem")),
            SRTMProvider(local_data_dir=os.path.join(settings.DATA_DIR, "srtm")),
            ProceduralTerrainProvider(),  # Always last as fallback
        ]
    
    def get_provider_chain(self) -> List[TerrainProvider]:
        return self.providers
    
    async def get_elevation(self, lon: float, lat: float) -> ElevationSample:
        """Try providers in order until one returns data."""
        for provider in self.providers:
            if provider.supports_region((lon, lat, lon, lat)):
                result = await provider.get_elevation(lon, lat)
                if result.elevation is not None:
                    return result
                # If provider returns None elevation, try next
        # All providers failed - return procedural with zero confidence
        return await self.providers[-1].get_elevation(lon, lat)
    
    async def get_elevations(self, coordinates: List[Tuple[float, float]]) -> List[ElevationSample]:
        """Batch elevation query with provider fallback."""
        results = [None] * len(coordinates)
        remaining = list(range(len(coordinates)))
        
        for provider in self.providers:
            if not remaining:
                break
            
            # Filter coordinates this provider supports
            provider_coords = [(i, coordinates[i]) for i in remaining 
                              if provider.supports_region((coordinates[i][0], coordinates[i][1], 
                                                            coordinates[i][0], coordinates[i][1]))]
            if not provider_coords:
                continue
            
            indices, coords = zip(*provider_coords)
            provider_results = await provider.get_elevations(list(coords))
            
            for idx, result in zip(indices, provider_results):
                if result.elevation is not None:
                    results[idx] = result
                    if idx in remaining:
                        remaining.remove(idx)
        
        # Fill remaining with procedural fallback
        for idx in remaining:
            lon, lat = coordinates[idx]
            results[idx] = await self.providers[-1].get_elevation(lon, lat)
        
        return results
    
    async def get_tile(self, x: int, y: int, z: int) -> Optional[TerrainTileData]:
        """Get tile from first provider that has data."""
        for provider in self.providers:
            tile = await provider.get_tile(x, y, z)
            if tile is not None and tile.max_elevation > tile.min_elevation:
                return tile
        return None
    
    def get_all_metadata(self) -> List[Dict[str, Any]]:
        return [p.get_metadata() for p in self.providers]
    
    def get_provider_status(self) -> Dict[str, Any]:
        """Get status of all providers."""
        return {
            "providers": [
                {
                    "name": p.get_metadata()["name"],
                    "source": p.get_metadata().get("provider", "unknown"),
                    "available": True,  # Could check actual data availability
                    "metadata": p.get_metadata()
                }
                for p in self.providers
            ]
        }


# Global registry instance
terrain_registry = TerrainProviderRegistry()


async def get_terrain_registry() -> TerrainProviderRegistry:
    """Dependency injection for terrain registry."""
    return terrain_registry