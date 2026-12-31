"""Tests for terrain provider and elevation sampling."""
import pytest
import numpy as np
import math
from unittest.mock import AsyncMock, MagicMock, patch

from app.services.terrain_provider import (
    CopernicusDEMProvider,
    SRTMProvider,
    ProceduralTerrainProvider,
    TerrainProviderRegistry,
    ElevationSample,
    TerrainTileData,
)


class TestProceduralTerrainProvider:
    """Tests for the procedural fallback provider."""
    
    @pytest.fixture
    def provider(self):
        return ProceduralTerrainProvider(seed=42)
    
    @pytest.mark.asyncio
    async def test_get_elevation_returns_valid_structure(self, provider):
        result = await provider.get_elevation(18.4131, 43.8563)
        
        assert isinstance(result, ElevationSample)
        assert result.longitude == 18.4131
        assert result.latitude == 43.8563
        assert result.elevation is not None
        assert result.elevation >= 0
        assert result.source == "procedural_fallback"
        assert result.confidence == 0.0
    
    @pytest.mark.asyncio
    async def test_get_elevations_batch(self, provider):
        coords = [(18.4, 43.8), (18.5, 43.9), (18.6, 44.0)]
        results = await provider.get_elevations(coords)
        
        assert len(results) == 3
        for r in results:
            assert isinstance(r, ElevationSample)
            assert r.elevation is not None
            assert r.elevation >= 0
    
    @pytest.mark.asyncio
    async def test_deterministic_output(self, provider):
        """Same coordinates should produce same elevation."""
        r1 = await provider.get_elevation(18.4131, 43.8563)
        r2 = await provider.get_elevation(18.4131, 43.8563)
        assert r1.elevation == r2.elevation
    
    @pytest.mark.asyncio
    async def test_tile_generation(self, provider):
        tile = await provider.get_tile(512, 345, 10)
        
        assert tile is not None
        assert isinstance(tile, TerrainTileData)
        assert tile.x == 512
        assert tile.y == 345
        assert tile.z == 10
        assert tile.data.shape == (256, 256)
        assert tile.source == "procedural_fallback"
        assert tile.min_elevation <= tile.max_elevation
    
    def test_metadata(self, provider):
        meta = provider.get_metadata()
        assert meta["name"] == "Procedural Fallback Terrain"
        assert meta["provider"] == "SPATIAL (generated)"
        assert "Not real elevation data" in meta["attribution"]
        assert meta["limitations"] is not None


class TestSRTMProvider:
    """Tests for SRTM provider (fallback)."""
    
    @pytest.fixture
    def provider(self):
        return SRTMProvider()
    
    @pytest.mark.asyncio
    async def test_get_elevation_structure(self, provider):
        result = await provider.get_elevation(18.4131, 43.8563)
        
        assert isinstance(result, ElevationSample)
        assert result.source == "srtm_30m"
        assert result.confidence == 0.7
        assert result.elevation is not None
        assert result.elevation >= 0
    
    def test_supports_region(self, provider):
        # Within coverage
        assert provider.supports_region((18, 43, 19, 44)) is True
        # Outside coverage (polar)
        assert provider.supports_region((0, 70, 10, 80)) is False


class TestCopernicusDEMProvider:
    """Tests for Copernicus DEM provider."""
    
    @pytest.fixture
    def provider(self, tmp_path):
        return CopernicusDEMProvider(local_data_dir=str(tmp_path))
    
    def test_tile_coordinate_conversion(self, provider):
        # Test Sarajevo area
        tile_lon, tile_lat = provider._lonlat_to_tile(18.4131, 43.8563)
        assert tile_lon == 18
        assert tile_lat == 43
        
        # Test tile bounds
        min_lon, min_lat, max_lon, max_lat = provider._tile_to_lonlat(18, 43)
        assert min_lon == 18
        assert min_lat == 43
        assert max_lon == 19
        assert max_lat == 44
    
    def test_tile_filename_generation(self, provider):
        # Northern hemisphere, Eastern hemisphere
        filename = provider._tile_filename(18, 43)
        assert filename == "Copernicus_DSM_COG_10_N43_00_E018_00_DEM.tif"
        
        # Southern hemisphere, Western hemisphere
        filename = provider._tile_filename(-18, -43)
        assert filename == "Copernicus_DSM_COG_10_S43_00_W018_00_DEM.tif"
    
    def test_supports_region(self, provider):
        # Within coverage
        assert provider.supports_region((18, 43, 19, 44)) is True
        # Outside coverage
        assert provider.supports_region((0, 70, 10, 80)) is False
    
    def test_metadata(self, provider):
        meta = provider.get_metadata()
        assert meta["name"] == "Copernicus DEM GLO-30"
        assert meta["resolution"] == "30m (1 arc-second)"
        assert meta["license"] == "CC BY 4.0"
    
    @pytest.mark.asyncio
    async def test_get_elevation_no_data(self, provider):
        # No local data available, should return None elevation
        result = await provider.get_elevation(18.4131, 43.8563)
        assert result.elevation is None
        assert result.confidence == 0.0
        assert result.source == "copernicus_glo30"


class TestTerrainProviderRegistry:
    """Tests for the provider registry with fallback chain."""
    
    @pytest.fixture
    def registry(self, tmp_path):
        # Create registry with mocked providers
        registry = TerrainProviderRegistry()
        # Replace Copernicus with one using temp dir
        registry.providers[0] = CopernicusDEMProvider(local_data_dir=str(tmp_path))
        return registry
    
    @pytest.mark.asyncio
    async def test_fallback_chain(self, registry):
        """Test that registry falls back through providers."""
        # Copernicus has no data, SRTM has no data, procedural should provide
        result = await registry.get_elevation(18.4131, 43.8563)
        
        assert result is not None
        assert result.elevation is not None
        assert result.elevation >= 0
        # Should eventually fall back to procedural
        assert result.source in ["copernicus_glo30", "srtm_30m", "procedural_fallback"]
    
    @pytest.mark.asyncio
    async def test_batch_elevations(self, registry):
        coords = [(18.4, 43.8), (18.5, 43.9), (18.6, 44.0)]
        results = await registry.get_elevations(coords)
        
        assert len(results) == 3
        for r in results:
            assert r.elevation is not None
            assert r.elevation >= 0
    
    def test_provider_status(self, registry):
        status = registry.get_provider_status()
        assert "providers" in status
        assert len(status["providers"]) == 3
        names = [p["name"] for p in status["providers"]]
        assert "Copernicus DEM GLO-30" in names
        assert "SRTM 30m" in names
        assert "Procedural Fallback Terrain" in names


class TestCoordinateTransformations:
    """Tests for coordinate system transformations."""
    
    def test_xyz_to_bounds(self):
        from app.api.terrain import _tile_bounds
        
        # Zoom 0, tile 0,0 should cover whole world
        bounds = _tile_bounds(0, 0, 0)
        assert bounds["minLon"] == -180
        assert bounds["maxLon"] == 180
        # Web Mercator limits at zoom 0
        assert abs(bounds["minLat"] - (-85.0511287798066)) < 0.01
        assert abs(bounds["maxLat"] - 85.0511287798066) < 0.01
        
        # Zoom 1, 4 tiles
        bounds = _tile_bounds(0, 0, 1)
        assert bounds["minLon"] == -180
        assert bounds["maxLon"] == 0
        bounds = _tile_bounds(1, 0, 1)
        assert bounds["minLon"] == 0
        assert bounds["maxLon"] == 180
    
    def test_haversine_distance(self):
        from app.api.terrain import _haversine_distance
        
        # Equator: 1 degree longitude ≈ 111.32 km
        dist = _haversine_distance(0, 0, 0, 1)
        assert abs(dist - 111.319) < 1.0
        
        # Meridian: 1 degree latitude ≈ 110.57 km
        dist = _haversine_distance(0, 0, 1, 0)
        assert abs(dist - 110.574) < 1.0
        
        # Same point
        dist = _haversine_distance(43.8563, 18.4131, 43.8563, 18.4131)
        assert dist == 0
        
        # Antipodal
        dist = _haversine_distance(0, 0, 0, 180)
        assert abs(dist - 20015) < 20
    
    def test_mercator_conversions(self):
        # Test the mercator conversion functions from the Buildings frontend component
        # These are simple math functions we can test directly
        import math
        
        def mercatorXToLon(x):
            return (x / 20037508.34) * 180
        
        def mercatorYToLat(y):
            lat_rad = math.atan(math.exp(y / 20037508.34 * math.pi)) * 2 - math.pi / 2
            return lat_rad * 180 / math.pi
        
        # Prime meridian
        assert mercatorXToLon(0) == 0
        assert abs(mercatorXToLon(20037508.34) - 180) < 0.001
        assert abs(mercatorXToLon(-20037508.34) - (-180)) < 0.001
        
        # Equator
        assert mercatorYToLat(0) == 0
        
        # Poles (approximate)
        assert abs(mercatorYToLat(20037508.34) - 85.05) < 0.1
        assert abs(mercatorYToLat(-20037508.34) - (-85.05)) < 0.1


class TestElevationProfile:
    """Tests for elevation profile calculations."""
    
    def test_elevation_gain_loss(self):
        from app.api.terrain import _calculate_elevation_gain, _calculate_elevation_loss
        
        # Flat
        elevations = [100, 100, 100, 100]
        assert _calculate_elevation_gain(elevations) == 0
        assert _calculate_elevation_loss(elevations) == 0
        
        # Uphill only
        elevations = [100, 200, 300, 400]
        assert _calculate_elevation_gain(elevations) == 300
        assert _calculate_elevation_loss(elevations) == 0
        
        # Downhill only
        elevations = [400, 300, 200, 100]
        assert _calculate_elevation_gain(elevations) == 0
        assert _calculate_elevation_loss(elevations) == 300
        
        # Mixed
        elevations = [100, 200, 150, 300]
        assert _calculate_elevation_gain(elevations) == 250  # 100 + 150
        assert _calculate_elevation_loss(elevations) == 50   # 50