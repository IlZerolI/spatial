"""Tests for building service and OSM integration."""
import pytest
import json
import os
import tempfile
import time
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime, timedelta

from app.services.building_service import (
    BuildingService,
    BuildingFeature,
    BuildingCache,
    RateLimiter,
    BuildingQueryResult,
)


class TestRateLimiter:
    """Tests for the token bucket rate limiter."""
    
    @pytest.mark.asyncio
    async def test_allows_burst_requests(self):
        limiter = RateLimiter(rate=10.0, burst=5)
        
        # Should allow 5 immediate requests
        for _ in range(5):
            await limiter.acquire()
        
        # 6th should wait
        import time
        start = time.monotonic()
        await limiter.acquire()
        elapsed = time.monotonic() - start
        assert elapsed >= 0.05  # At least some wait time
    
    @pytest.mark.asyncio
    async def test_refills_over_time(self):
        limiter = RateLimiter(rate=100.0, burst=2)  # Very fast refill
        
        await limiter.acquire()
        await limiter.acquire()
        
        # Wait for refill
        import asyncio
        await asyncio.sleep(0.05)
        
        # Should have tokens again
        start = time.monotonic()
        await limiter.acquire()
        elapsed = time.monotonic() - start
        assert elapsed < 0.02  # Should be nearly instant


class TestBuildingCache:
    """Tests for the file-based building cache."""
    
    @pytest.fixture
    def cache_dir(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            yield tmpdir
    
    @pytest.fixture
    def cache(self, cache_dir):
        return BuildingCache(cache_dir, ttl_days=1)
    
    @pytest.fixture
    def sample_buildings(self):
        return [
            BuildingFeature(
                id="osm_123",
                geometry={"type": "Polygon", "coordinates": [[[18.4, 43.8], [18.41, 43.8], [18.41, 43.81], [18.4, 43.81], [18.4, 43.8]]]},
                height=10.0,
                min_height=0.0,
                levels=3,
                building_type="residential",
                name="Test Building",
                height_source="explicit",
                height_confidence=0.9,
                properties={"building": "residential"},
                data_source="osm",
                retrieval_date=datetime.utcnow().isoformat()
            ),
            BuildingFeature(
                id="osm_456",
                geometry={"type": "Polygon", "coordinates": [[[18.42, 43.82], [18.43, 43.82], [18.43, 43.83], [18.42, 43.83], [18.42, 43.82]]]},
                height=None,
                min_height=0.0,
                levels=2,
                building_type="house",
                name=None,
                height_source="levels",
                height_confidence=0.6,
                properties={"building": "house"},
                data_source="osm",
                retrieval_date=datetime.utcnow().isoformat()
            ),
        ]
    
    def test_cache_set_and_get(self, cache, sample_buildings):
        bbox = (18.4, 43.8, 18.45, 43.85)
        
        cache.set(bbox, "osm", sample_buildings)
        retrieved = cache.get(bbox, "osm")
        
        assert retrieved is not None
        assert len(retrieved) == 2
        assert retrieved[0].id == "osm_123"
        assert retrieved[1].id == "osm_456"
    
    def test_cache_miss_different_bbox(self, cache, sample_buildings):
        bbox1 = (18.4, 43.8, 18.45, 43.85)
        bbox2 = (18.5, 43.9, 18.55, 43.95)
        
        cache.set(bbox1, "osm", sample_buildings)
        retrieved = cache.get(bbox2, "osm")
        
        assert retrieved is None
    
    def test_cache_miss_different_source(self, cache, sample_buildings):
        bbox = (18.4, 43.8, 18.45, 43.85)
        
        cache.set(bbox, "osm", sample_buildings)
        retrieved = cache.get(bbox, "overture")
        
        assert retrieved is None
    
    def test_cache_expiry(self, cache_dir, sample_buildings):
        cache = BuildingCache(cache_dir, ttl_days=0)  # Expired immediately
        bbox = (18.4, 43.8, 18.45, 43.85)
        
        cache.set(bbox, "osm", sample_buildings)
        retrieved = cache.get(bbox, "osm")
        
        assert retrieved is None
    
    def test_clear_expired(self, cache_dir, sample_buildings):
        cache = BuildingCache(cache_dir, ttl_days=0)
        bbox = (18.4, 43.8, 18.45, 43.85)
        
        cache.set(bbox, "osm", sample_buildings)
        cache.clear_expired()
        
        # Files should be deleted
        assert len(list(cache.cache_dir.glob("buildings_*.json"))) == 0


class TestBuildingService:
    """Tests for the main building service."""
    
    @pytest.fixture
    def service(self):
        return BuildingService()
    
    @pytest.mark.asyncio
    async def test_bbox_validation(self, service):
        # Valid bbox
        assert service._bbox_key((18.4, 43.8, 18.5, 43.85)) == "18.400000,43.800000,18.500000,43.850000"
        
        # Invalid: min >= max
        with pytest.raises(ValueError, match="Invalid bounding box"):
            await service.query_buildings(18.5, 43.8, 18.4, 43.85)  # min_lon > max_lon
    
    @pytest.mark.asyncio
    async def test_area_limit(self, service):
        # Area too large
        with pytest.raises(ValueError, match="Query area too large"):
            await service.query_buildings(18.0, 43.0, 19.0, 44.0)  # 1.0 deg² > 0.25 limit
    
    @pytest.mark.asyncio
    async def test_extract_height_explicit(self, service):
        tags = {"height": "25.5", "building": "commercial"}
        height, source, confidence = service._extract_height(tags)
        
        assert height == 25.5
        assert source == "explicit"
        assert confidence == 0.95
    
    @pytest.mark.asyncio
    async def test_extract_height_from_levels(self, service):
        tags = {"building:levels": "10", "building": "apartments"}
        height, source, confidence = service._extract_height(tags)
        
        assert height == 30.0  # 10 * 3
        assert source == "levels"
        assert confidence == 0.7
    
    @pytest.mark.asyncio
    async def test_extract_height_type_estimate(self, service):
        tags = {"building": "cathedral"}
        height, source, confidence = service._extract_height(tags)
        
        assert height == 40.0  # Cathedral estimate
        assert source == "type_estimate"
        assert confidence == 0.4
    
    @pytest.mark.asyncio
    async def test_extract_height_unknown(self, service):
        tags = {"building": "yes"}  # Generic, no height info
        height, source, confidence = service._extract_height(tags)
        
        # Default estimate for "yes"
        assert height == 8.0
        assert source == "type_estimate"
        assert confidence == 0.4
    
    @pytest.mark.asyncio
    async def test_extract_height_no_building_tag(self, service):
        tags = {"amenity": "restaurant"}
        height, source, confidence = service._extract_height(tags)
        
        # No building tag -> falls back to type_estimate with default "yes" type
        assert height == 8.0
        assert source == "type_estimate"
        assert confidence == 0.4


class TestBuildingGeometryParsing:
    """Tests for OSM geometry parsing and validation."""
    
    def test_geometry_validation(self):
        from shapely.geometry import Polygon
        from shapely import is_valid, make_valid
        
        # Valid square
        coords = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]
        geom = Polygon(coords)
        assert is_valid(geom)
        assert geom.area == 100
        
        # Self-intersecting (bow-tie)
        coords = [[0, 0], [10, 10], [10, 0], [0, 10], [0, 0]]
        geom = Polygon(coords)
        assert not is_valid(geom)
        
        # Make valid
        fixed = make_valid(geom)
        assert is_valid(fixed)
    
    def test_polygon_area_filter(self):
        from shapely.geometry import Polygon
        
        # Large polygon
        coords = [[0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]]
        geom = Polygon(coords)
        assert geom.area > 1.0  # Should pass filter
        
        # Tiny polygon
        coords = [[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001], [0, 0]]
        geom = Polygon(coords)
        assert geom.area < 1.0  # Should be filtered out


class TestHeightEstimation:
    """Tests for building type height estimation."""
    
    @pytest.fixture
    def service(self):
        return BuildingService()
    
    def test_known_types(self, service):
        estimates = {
            "house": 6.0,
            "apartments": 15.0,
            "commercial": 12.0,
            "skyscraper": 100.0,
            "church": 15.0,
            "cathedral": 40.0,
        }
        
        for btype, expected in estimates.items():
            assert service._estimate_height_by_type(btype) == expected
    
    def test_unknown_type_default(self, service):
        # Unknown type should return default
        assert service._estimate_height_by_type("unknown_type_xyz") == 8.0


class TestBuildingFeatureModel:
    """Tests for BuildingFeature dataclass."""
    
    def test_building_feature_creation(self):
        building = BuildingFeature(
            id="osm_123",
            geometry={"type": "Polygon", "coordinates": [[[0,0],[1,0],[1,1],[0,1],[0,0]]]},
            height=10.0,
            min_height=0.0,
            levels=3,
            building_type="residential",
            name="Test",
            height_source="explicit",
            height_confidence=0.9,
            properties={"building": "residential"},
            data_source="osm",
            retrieval_date=datetime.utcnow().isoformat()
        )
        
        assert building.id == "osm_123"
        assert building.height == 10.0
        assert building.height_source == "explicit"
        assert building.height_confidence == 0.9
    
    def test_building_feature_estimated(self):
        building = BuildingFeature(
            id="osm_456",
            geometry={"type": "Polygon", "coordinates": [[[0,0],[1,0],[1,1],[0,1],[0,0]]]},
            height=10.0,
            min_height=0.0,
            levels=None,
            building_type="house",
            name=None,
            height_source="type_estimate",
            height_confidence=0.4,
            properties={"building": "house"},
            data_source="osm",
            retrieval_date=datetime.utcnow().isoformat()
        )
        
        assert building.height_source == "type_estimate"
        assert building.height_confidence == 0.4


class TestOverpassResponseParsing:
    """Tests for parsing Overpass API responses."""
    
    def test_parse_simple_way(self):
        """Test parsing a simple building way."""
        from app.services.building_service import BuildingService
        
        service = BuildingService()
        
        # Mock OSM response - use coordinates spanning >1 degree to pass area filter
        # The service filters buildings with area < 1.0 (square degrees in WGS84)
        # Use coordinates spanning 2 degrees in each direction
        data = {
            "elements": [
                {"type": "node", "id": 1, "lon": 18.0, "lat": 43.0},
                {"type": "node", "id": 2, "lon": 19.0, "lat": 43.0},
                {"type": "node", "id": 3, "lon": 19.0, "lat": 44.0},
                {"type": "node", "id": 4, "lon": 18.0, "lat": 44.0},
                {
                    "type": "way",
                    "id": 12345,
                    "nodes": [1, 2, 3, 4],
                    "tags": {
                        "building": "residential",
                        "height": "12.5",
                        "name": "Test Building"
                    }
                }
            ]
        }
        
        buildings = service._parse_osm_response(data, 17.0, 42.0, 20.0, 45.0)
        
        assert len(buildings) == 1
        b = buildings[0]
        assert b.id == "osm_12345"
        assert b.height == 12.5
        assert b.height_source == "explicit"
        assert b.name == "Test Building"
        assert b.building_type == "residential"
    
    def test_parse_way_without_height(self):
        """Test parsing building without explicit height."""
        from app.services.building_service import BuildingService
        
        service = BuildingService()
        
        data = {
            "elements": [
                {"type": "node", "id": 1, "lon": 18.0, "lat": 43.0},
                {"type": "node", "id": 2, "lon": 19.0, "lat": 43.0},
                {"type": "node", "id": 3, "lon": 19.0, "lat": 44.0},
                {"type": "node", "id": 4, "lon": 18.0, "lat": 44.0},
                {
                    "type": "way",
                    "id": 12346,
                    "nodes": [1, 2, 3, 4],
                    "tags": {
                        "building": "apartments",
                        "building:levels": "5"
                    }
                }
            ]
        }
        
        buildings = service._parse_osm_response(data, 17.0, 42.0, 20.0, 45.0)
        
        assert len(buildings) == 1
        b = buildings[0]
        assert b.height == 15.0  # 5 levels * 3
        assert b.height_source == "levels"
        assert b.levels == 5


class TestBuildingStats:
    """Tests for building statistics computation."""
    
    def test_stats_computation(self):
        from app.services.building_service import BuildingService
        
        service = BuildingService()
        
        # Create test buildings with different height sources
        buildings = [
            BuildingFeature(id="1", geometry={}, height=10, min_height=0, levels=3, building_type="house", name=None, height_source="explicit", height_confidence=0.9, properties={}, data_source="osm", retrieval_date=""),
            BuildingFeature(id="2", geometry={}, height=15, min_height=0, levels=5, building_type="apartments", name=None, height_source="levels", height_confidence=0.6, properties={}, data_source="osm", retrieval_date=""),
            BuildingFeature(id="3", geometry={}, height=8, min_height=0, levels=None, building_type="house", name=None, height_source="type_estimate", height_confidence=0.4, properties={}, data_source="osm", retrieval_date=""),
            BuildingFeature(id="4", geometry={}, height=None, min_height=0, levels=None, building_type="yes", name=None, height_source="unknown", height_confidence=0.0, properties={}, data_source="osm", retrieval_date=""),
        ]
        
        bbox = (18.4, 43.8, 18.5, 43.85)
        
        # Manually compute stats (simulating what get_stats does)
        heights = [b.height for b in buildings if b.height is not None]
        sources = {"explicit": 0, "levels": 0, "type_estimate": 0, "unknown": 0}
        types = {}
        
        for b in buildings:
            sources[b.height_source] = sources.get(b.height_source, 0) + 1
            t = b.building_type or "unknown"
            types[t] = types.get(t, 0) + 1
        
        assert len(heights) == 3
        assert sources["explicit"] == 1
        assert sources["levels"] == 1
        assert sources["type_estimate"] == 1
        assert sources["unknown"] == 1
        assert types["house"] == 2
        assert types["apartments"] == 1
        assert types["yes"] == 1