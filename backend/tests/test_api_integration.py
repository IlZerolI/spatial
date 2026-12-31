"""Integration tests for API endpoints."""
import pytest
from httpx import AsyncClient


class TestTerrainAPI:
    """Tests for terrain API endpoints."""
    
    @pytest.mark.asyncio
    async def test_get_elevation_batch(self, client: AsyncClient):
        response = await client.post("/api/v1/terrain/elevation", json={
            "coordinates": [
                {"longitude": 18.4131, "latitude": 43.8563},
                {"longitude": 18.4200, "latitude": 43.8600},
            ],
            "dataset": "auto"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert "elevations" in data
        assert len(data["elevations"]) == 2
        assert data["dataset"] in ["copernicus_glo30", "srtm_30m", "procedural_fallback"]
        assert "sources" in data
        assert "confidences" in data
        assert len(data["sources"]) == 2
        assert len(data["confidences"]) == 2
    
    @pytest.mark.asyncio
    async def test_get_elevation_point(self, client: AsyncClient):
        response = await client.get("/api/v1/terrain/elevation/point", params={
            "lon": 18.4131,
            "lat": 43.8563,
            "dataset": "auto"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert data["longitude"] == 18.4131
        assert data["latitude"] == 43.8563
        assert "elevation" in data
        assert "dataset" in data
        assert "confidence" in data
        assert "units" in data
    
    @pytest.mark.asyncio
    async def test_get_elevation_profile(self, client: AsyncClient):
        response = await client.get("/api/v1/terrain/profile", params={
            "lon1": 18.4131,
            "lat1": 43.8563,
            "lon2": 18.4200,
            "lat2": 43.8600,
            "samples": 10,
            "dataset": "auto"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert "profile" in data
        assert len(data["profile"]) == 11  # samples + 1
        assert "statistics" in data
        assert "dataset" in data
        assert "units" in data
        
        # Check profile point structure
        point = data["profile"][0]
        assert "distance" in point
        assert "elevation" in point
        assert "coordinate" in point
        assert "source" in point
        assert "confidence" in point
    
    @pytest.mark.asyncio
    async def test_get_terrain_tile_info(self, client: AsyncClient):
        response = await client.get("/api/v1/terrain/tile/10/512/345")
        
        assert response.status_code == 200
        data = response.json()
        assert data["x"] == 512
        assert data["y"] == 345
        assert data["z"] == 10
        assert "bounds" in data
        assert "source" in data
        assert "dataUrl" in data
    
    @pytest.mark.asyncio
    async def test_get_terrain_tile_data(self, client: AsyncClient):
        response = await client.get("/api/v1/terrain/tile-data/10/512/345")
        
        assert response.status_code == 200
        data = response.json()
        assert data["x"] == 512
        assert data["y"] == 345
        assert data["z"] == 10
        assert "data" in data
        assert isinstance(data["data"], list)
        assert len(data["data"]) == 256
        assert len(data["data"][0]) == 256
        assert "source" in data
    
    @pytest.mark.asyncio
    async def test_get_terrain_providers(self, client: AsyncClient):
        response = await client.get("/api/v1/terrain/providers")
        
        assert response.status_code == 200
        data = response.json()
        assert "providers" in data
        assert len(data["providers"]) >= 3
        
        names = [p["name"] for p in data["providers"]]
        assert "Copernicus DEM GLO-30" in names
        assert "SRTM 30m" in names
        assert "Procedural Fallback Terrain" in names


class TestBuildingsAPI:
    """Tests for buildings API endpoints."""
    
    @pytest.mark.asyncio
    async def test_query_buildings_valid_bbox(self, client: AsyncClient):
        # Small bbox around Sarajevo
        response = await client.post("/api/v1/buildings/query", json={
            "bbox": [18.41, 43.85, 18.42, 43.86],
            "source": "osm",
            "use_cache": True
        })
        
        # May return 200 with empty list if no buildings, or 200 with buildings
        assert response.status_code in [200, 400]
        if response.status_code == 200:
            data = response.json()
            assert "buildings" in data
            assert "count" in data
            assert "source" in data
            assert "bbox" in data
            assert "queryTimeMs" in data
            assert "cacheHit" in data
    
    @pytest.mark.asyncio
    async def test_query_buildings_invalid_bbox(self, client: AsyncClient):
        response = await client.post("/api/v1/buildings/query", json={
            "bbox": [18.5, 43.85, 18.4, 43.86],  # min > max
            "source": "osm"
        })
        
        assert response.status_code == 400
    
    @pytest.mark.asyncio
    async def test_query_buildings_area_too_large(self, client: AsyncClient):
        response = await client.post("/api/v1/buildings/query", json={
            "bbox": [18.0, 43.0, 19.0, 44.0],  # 1 deg² > 0.25 limit
            "source": "osm"
        })
        
        assert response.status_code == 400
        assert "too large" in response.json()["detail"].lower()
    
    @pytest.mark.asyncio
    async def test_get_building_stats(self, client: AsyncClient):
        response = await client.get("/api/v1/buildings/stats/summary", params={
            "minLon": 18.41,
            "minLat": 43.85,
            "maxLon": 18.42,
            "maxLat": 43.86
        })
        
        # May return 200 or 404 depending on cache
        assert response.status_code in [200, 404]
        if response.status_code == 200:
            data = response.json()
            assert "totalCount" in data
            assert "byHeightSource" in data
            assert "byType" in data
    
    @pytest.mark.asyncio
    async def test_overpass_status(self, client: AsyncClient):
        response = await client.get("/api/v1/buildings/overpass/status")
        
        assert response.status_code == 200
        data = response.json()
        assert data["endpoint"] == "https://overpass-api.de/api/interpreter"
        assert "rateLimit" in data
        assert "maxQueryArea" in data


class TestAnalysisAPI:
    """Tests for spatial analysis endpoints."""
    
    @pytest.mark.asyncio
    async def test_measure_distance(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/distance", json={
            "coordinates": [
                {"longitude": 18.4131, "latitude": 43.8563},
                {"longitude": 18.4200, "latitude": 43.8600}
            ],
            "units": "metric"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert "distance" in data
        assert data["units"] == "km"
        assert data["distance"] > 0
    
    @pytest.mark.asyncio
    async def test_measure_distance_imperial(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/distance", json={
            "coordinates": [
                {"longitude": 0, "latitude": 0},
                {"longitude": 1, "latitude": 0}
            ],
            "units": "imperial"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert data["units"] == "mi"
        # ~111 km = ~69 miles
        assert 68 < data["distance"] < 70
    
    @pytest.mark.asyncio
    async def test_measure_area(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/area", json={
            "geometry": {
                "type": "Polygon",
                "coordinates": [[
                    [0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]
                ]]
            },
            "units": "metric"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert "area" in data
        assert "perimeter" in data
        assert data["areaUnit"] == "square_meters"
        assert data["area"] > 0
    
    @pytest.mark.asyncio
    async def test_point_in_polygon(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/point-in-polygon", json={
            "point": {"longitude": 5, "latitude": 5},
            "polygon": {
                "type": "Polygon",
                "coordinates": [[[0,0], [10,0], [10,10], [0,10], [0,0]]]
            }
        })
        
        assert response.status_code == 200
        data = response.json()
        assert data["inside"] is True
    
    @pytest.mark.asyncio
    async def test_buffer_geometry(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/buffer", json={
            "geometry": {"type": "Point", "coordinates": [0, 0]},
            "distance": 1000,
            "units": "meters"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert "geometry" in data
        assert data["geometry"]["type"] == "Polygon"


class TestGeocodingAPI:
    """Tests for geocoding endpoints."""
    
    @pytest.mark.asyncio
    async def test_search_locations(self, client: AsyncClient):
        response = await client.get("/api/v1/geocoding/search", params={
            "q": "Sarajevo",
            "limit": 5
        })
        
        assert response.status_code == 200
        data = response.json()
        assert "results" in data
        assert "attribution" in data
        assert "OpenStreetMap" in data["attribution"]
    
    @pytest.mark.asyncio
    async def test_reverse_geocode(self, client: AsyncClient):
        response = await client.get("/api/v1/geocoding/reverse", params={
            "lon": 18.4131,
            "lat": 43.8563
        })
        
        assert response.status_code == 200
        data = response.json()
        assert "results" in data
        assert len(data["results"]) > 0


class TestHealthCheck:
    """Tests for health check endpoint."""
    
    @pytest.mark.asyncio
    async def test_health_check(self, client: AsyncClient):
        response = await client.get("/health")
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert "version" in data
        assert data["service"] == "SPATIAL"