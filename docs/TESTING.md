# SPATIAL — Testing Guide

## Testing Strategy

SPATIAL follows a multi-layered testing approach:

```
┌─────────────────────────────────────────────────────────────┐
│                    Testing Pyramid                           │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│      ┌─────────────┐                                        │
│      │   E2E (5%)  │  Cypress/Playwright                    │
│     ┌───────────────┐                                       │
│     │ Integration(15%)│  API + DB tests                     │
│    ┌───────────────────┐                                      │
│    │   Unit (80%)    │  pytest / Vitest                      │
│   └─────────────────────┘                                     │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Backend Testing (pytest)

### Test Structure (Implemented)

```
backend/tests/
├── conftest.py                      # Fixtures, configuration
├── test_terrain_provider.py         # Terrain provider unit tests
├── test_building_service.py         # Building service unit tests
├── test_api_integration.py          # API integration tests
├── unit/                            # Additional unit tests
├── integration/                     # Additional integration tests
├── fixtures/                        # Test data
└── performance/                     # Performance benchmarks
```

### Configuration (conftest.py)

```python
# backend/tests/conftest.py
import pytest
import asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.core.database import Base, get_db
from app.core.config import settings

# Test database
TEST_DATABASE_URL = "sqlite+aiosqlite:///./test.db"

@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()

@pytest.fixture(scope="session")
async def test_engine():
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()

@pytest.fixture
async def db_session(test_engine):
    async_session = sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)
    async with async_session() as session:
        yield session
        await session.rollback()

@pytest.fixture
async def client(db_session):
    async def override_get_db():
        yield db_session
    
    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(app=app, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()

@pytest.fixture
def sample_geojson():
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [18.4131, 43.8563]},
                "properties": {"name": "Sarajevo"}
            }
        ]
    }
```

### Unit Tests

```python
# backend/tests/unit/test_geometry.py
import pytest
from shapely.geometry import Point, Polygon, LineString
from shapely.ops import transform
import pyproj

from app.api.analysis import (
    _haversine_distance,
    _calculate_elevation_gain,
    _count_vertices,
)

class TestDistanceCalculations:
    """Test geodesic distance calculations."""
    
    def test_equator_degree(self):
        """1 degree at equator ≈ 111.32 km"""
        dist = _haversine_distance(0, 0, 0, 1)
        assert abs(dist - 111.319) < 0.1
    
    def test_meridian_degree(self):
        """1 degree meridian ≈ 110.57 km"""
        dist = _haversine_distance(0, 0, 1, 0)
        assert abs(dist - 110.574) < 0.1
    
    def test_same_point(self):
        """Distance from point to itself is 0"""
        dist = _haversine_distance(43.8563, 18.4131, 43.8563, 18.4131)
        assert dist == 0
    
    def test_antipodal(self):
        """Antipodal points ~20000 km"""
        dist = _haversine_distance(0, 0, 0, 180)
        assert abs(dist - 20015) < 10

class TestElevationProfile:
    """Test elevation profile statistics."""
    
    def test_flat_profile(self):
        elevations = [100, 100, 100, 100]
        gain = _calculate_elevation_gain(elevations)
        loss = _calculate_elevation_loss(elevations)
        assert gain == 0
        assert loss == 0
    
    def test_uphill_only(self):
        elevations = [100, 200, 300, 400]
        gain = _calculate_elevation_gain(elevations)
        loss = _calculate_elevation_loss(elevations)
        assert gain == 300
        assert loss == 0
    
    def test_downhill_only(self):
        elevations = [400, 300, 200, 100]
        gain = _calculate_elevation_gain(elevations)
        loss = _calculate_elevation_loss(elevations)
        assert gain == 0
        assert loss == 300
    
    def test_mixed(self):
        elevations = [100, 200, 150, 300]
        gain = _calculate_elevation_gain(elevations)
        loss = _calculate_elevation_loss(elevations)
        assert gain == 250  # 100 + 150
        assert loss == 50   # 50

class TestVertexCounting:
    """Test vertex counting for various geometries."""
    
    def test_point(self):
        geom = Point(0, 0)
        assert _count_vertices(geom) == 1
    
    def test_linestring(self):
        geom = LineString([(0,0), (1,1), (2,2)])
        assert _count_vertices(geom) == 3
    
    def test_polygon(self):
        geom = Polygon([(0,0), (10,0), (10,10), (0,10), (0,0)])
        assert _count_vertices(geom) == 5
    
    def test_polygon_with_hole(self):
        exterior = [(0,0), (10,0), (10,10), (0,10), (0,0)]
        interior = [(2,2), (8,2), (8,8), (2,8), (2,2)]
        geom = Polygon(exterior, [interior])
        assert _count_vertices(geom) == 10  # 5 + 5
```

### Integration Tests

```python
# backend/tests/integration/test_api_analysis.py
import pytest
from httpx import AsyncClient

class TestDistanceEndpoint:
    """Test /api/v1/analysis/distance endpoint."""
    
    @pytest.mark.asyncio
    async def test_point_to_point_distance(self, client: AsyncClient):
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
    async def test_path_distance(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/distance", json={
            "coordinates": [
                {"longitude": 18.4131, "latitude": 43.8563},
                {"longitude": 18.4150, "latitude": 43.8570},
                {"longitude": 18.4200, "latitude": 43.8600}
            ],
            "units": "metric"
        })
        assert response.status_code == 200
        data = response.json()
        assert data["distance"] > 0
    
    @pytest.mark.asyncio
    async def test_imperial_units(self, client: AsyncClient):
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
        # ~111km = ~69 miles
        assert 68 < data["distance"] < 70
    
    @pytest.mark.asyncio
    async def test_insufficient_coordinates(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/distance", json={
            "coordinates": [{"longitude": 0, "latitude": 0}],
            "units": "metric"
        })
        assert response.status_code == 400

class TestAreaEndpoint:
    """Test /api/v1/analysis/area endpoint."""
    
    @pytest.mark.asyncio
    async def test_square_area(self, client: AsyncClient):
        # 0.01° ≈ 1.11km at equator
        geom = {
            "type": "Polygon",
            "coordinates": [[
                [0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]
            ]]
        }
        response = await client.post("/api/v1/analysis/area", json={
            "geometry": geom,
            "units": "metric"
        })
        assert response.status_code == 200
        data = response.json()
        # Area ≈ 1.11km × 1.11km ≈ 1.23 km² = 1,230,000 m²
        assert 1_000_000 < data["area"] < 1_500_000
        assert data["areaUnit"] == "square_meters"
    
    @pytest.mark.asyncio
    async def test_invalid_geometry_type(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/area", json={
            "geometry": {"type": "Point", "coordinates": [0, 0]},
            "units": "metric"
        })
        assert response.status_code == 400

class TestPointInPolygonEndpoint:
    """Test /api/v1/analysis/point-in-polygon endpoint."""
    
    @pytest.mark.asyncio
    async def test_point_inside(self, client: AsyncClient):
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
    async def test_point_outside(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/point-in-polygon", json={
            "point": {"longitude": 15, "latitude": 15},
            "polygon": {
                "type": "Polygon",
                "coordinates": [[[0,0], [10,0], [10,10], [0,10], [0,0]]]
            }
        })
        assert response.status_code == 200
        data = response.json()
        assert data["inside"] is False

class TestBufferEndpoint:
    """Test /api/v1/analysis/buffer endpoint."""
    
    @pytest.mark.asyncio
    async def test_point_buffer(self, client: AsyncClient):
        response = await client.post("/api/v1/analysis/buffer", json={
            "geometry": {"type": "Point", "coordinates": [0, 0]},
            "distance": 1000,
            "units": "meters"
        })
        assert response.status_code == 200
        data = response.json()
        assert data["geometry"]["type"] == "Polygon"
        # Buffer should have ~0.009° radius
        coords = data["geometry"]["coordinates"][0]
        lons = [c[0] for c in coords]
        assert max(lons) - min(lons) > 0.01
```

### Fixtures

```python
# backend/tests/fixtures/sample.geojson
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "id": "test_1",
      "geometry": {
        "type": "Point",
        "coordinates": [18.4131, 43.8563]
      },
      "properties": {
        "name": "Sarajevo City Hall",
        "type": "landmark"
      }
    },
    {
      "type": "Feature",
      "id": "test_2",
      "geometry": {
        "type": "Polygon",
        "coordinates": [[
          [18.41, 43.85], [18.42, 43.85], [18.42, 43.86], [18.41, 43.86], [18.41, 43.85]
        ]]
      },
      "properties": {
        "name": "Test Area",
        "area_type": "urban"
      }
    }
  ]
}
```

## Frontend Testing (Vitest)

### Test Structure

```
frontend/tests/
├── setup.ts                 # Global setup
├── unit/
│   ├── stores/
│   │   └── worldStore.test.ts
│   ├── components/
│   │   ├── ui/
│   │   │   ├── Button.test.tsx
│   │   │   ├── Input.test.tsx
│   │   │   └── Panel.test.tsx
│   │   └── world/
│   │       └── Terrain.test.tsx
│   ├── hooks/
│   │   └── useCoordinateFormat.test.ts
│   └── utils/
│       └── coordinateFormat.test.ts
├── integration/
│   └── App.test.tsx
└── e2e/
    └── app.cy.ts
```

### Configuration

```typescript
// frontend/vitest.config.ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 60,
        statements: 70,
      },
    },
  },
})
```

```typescript
// frontend/tests/setup.ts
import '@testing-library/jest-dom'
import { vi } from 'vitest'

// Mock Three.js
vi.mock('three', () => ({
  Vector3: vi.fn().mockImplementation((x, y, z) => ({
    x, y, z,
    clone: () => ({ x, y, z }),
    distanceTo: vi.fn(),
    applyMatrix4: vi.fn(),
  })),
  Matrix4: vi.fn(),
  Quaternion: vi.fn(),
  Euler: vi.fn(),
  Box3: vi.fn().mockImplementation(() => ({
    setFromCenterAndSize: vi.fn(),
    intersectsBox: vi.fn(),
  })),
  Frustum: vi.fn().mockImplementation(() => ({
    setFromProjectionMatrix: vi.fn(),
    intersectsBox: vi.fn(),
  })),
}))

// Mock React Three Fiber
vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
  useThree: vi.fn(() => ({
    camera: { position: [0, 0, 0], projectionMatrix: {}, matrixWorldInverse: {} },
    scene: {},
    gl: { setPixelRatio: vi.fn() },
    size: { width: 800, height: 600 },
  })),
  Canvas: ({ children }) => children,
}))

// Mock Zustand
vi.mock('zustand', () => ({
  create: vi.fn((fn) => fn((set) => ({}))),
}))
```

### Store Tests

```typescript
// frontend/tests/unit/stores/worldStore.test.ts
import { act } from '@testing-library/react'
import { useWorldStore } from '@/stores/worldStore'

describe('worldStore', () => {
  beforeEach(() => {
    // Reset store
    useWorldStore.setState(useWorldStore.getInitialState())
  })

  describe('Camera', () => {
    it('should update camera position', () => {
      const { setCamera } = useWorldStore.getState()
      
      act(() => {
        setCamera({ position: [100, 200, 300] as [number, number, number] })
      })
      
      expect(useWorldStore.getState().camera.position).toEqual([100, 200, 300])
    })

    it('should reset camera to default', () => {
      const { setCamera, resetCamera } = useWorldStore.getState()
      
      act(() => {
        setCamera({ position: [100, 200, 300] as [number, number, number] })
      })
      
      act(() => {
        resetCamera()
      })
      
      expect(useWorldStore.getState().camera.position).toEqual([0, 1000000, 0])
    })
  })

  describe('Layers', () => {
    it('should add layer', () => {
      const { addLayer, layers } = useWorldStore.getState()
      
      const layer = {
        id: 'test-layer',
        name: 'Test Layer',
        type: 'custom' as const,
        style: { visible: true, opacity: 1 },
        source: { id: 'src', name: 'Test', provider: 'local', license: 'MIT', attribution: '', coverage: {}, retrievalDate: '', limitations: [] },
        metadata: { featureCount: 10, geometryTypes: ['Point'], properties: {}, bbox: {}, crs: 'EPSG:4326' },
        order: 0,
        enabled: true,
      }
      
      act(() => {
        addLayer(layer)
      })
      
      expect(layers).toHaveLength(1)
      expect(layers[0].name).toBe('Test Layer')
    })

    it('should remove layer', () => {
      const { addLayer, removeLayer, layers } = useWorldStore.getState()
      
      const layer = { /* ... layer object ... */ }
      
      act(() => { addLayer(layer) })
      act(() => { removeLayer('test-layer') })
      
      expect(layers).toHaveLength(0)
    })

    it('should reorder layers', () => {
      const { addLayer, reorderLayers, layers } = useWorldStore.getState()
      
      act(() => { addLayer({ ...layer, id: 'a', order: 0 }) })
      act(() => { addLayer({ ...layer, id: 'b', order: 1 }) })
      act(() => { addLayer({ ...layer, id: 'c', order: 2 }) })
      
      act(() => { reorderLayers(['c', 'a', 'b']) })
      
      expect(layers.map(l => l.id)).toEqual(['c', 'a', 'b'])
    })
  })

  describe('Visualization', () => {
    it('should set visualization mode', () => {
      const { setVisualizationMode } = useWorldStore.getState()
      
      act(() => { setVisualizationMode('satellite') })
      
      expect(useWorldStore.getState().visualizationMode).toBe('satellite')
    })

    it('should clamp terrain exaggeration', () => {
      const { setTerrainExaggeration } = useWorldStore.getState()
      
      act(() => { setTerrainExaggeration(-1) })
      expect(useWorldStore.getState().terrainExaggeration).toBe(0.1)
      
      act(() => { setTerrainExaggeration(100) })
      expect(useWorldStore.getState().terrainExaggeration).toBe(10)
    })
  })
})
```

### Component Tests

```typescript
// frontend/tests/unit/components/ui/Button.test.tsx
import { render, screen, fireEvent } from '@testing-library/react'
import { Button } from '@/components/ui/Button'

describe('Button', () => {
  it('renders children', () => {
    render(<Button>Click me</Button>)
    expect(screen.getByRole('button', { name: 'Click me' })).toBeInTheDocument()
  })

  it('applies variant classes', () => {
    render(<Button variant="primary">Primary</Button>)
    const btn = screen.getByRole('button')
    expect(btn).toHaveClass('spatial-btn-primary')
  })

  it('calls onClick handler', () => {
    const handleClick = vi.fn()
    render(<Button onClick={handleClick}>Click</Button>)
    
    fireEvent.click(screen.getByRole('button'))
    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  it('disables when loading', () => {
    render(<Button loading>Loading</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('shows spinner when loading', () => {
    render(<Button loading>Loading</Button>)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})
```

### Hook Tests

```typescript
// frontend/tests/unit/hooks/useCoordinateFormat.test.ts
import { renderHook, act } from '@testing-library/react'
import { useCoordinateFormat } from '@/hooks/useCoordinateFormat'

describe('useCoordinateFormat', () => {
  it('formats decimal degrees', () => {
    const { result } = renderHook(() => useCoordinateFormat('decimal'))
    expect(result.current.format(43.8563, 18.4131)).toBe('43.856300°, 18.413100°')
  })

  it('formats DMS', () => {
    const { result } = renderHook(() => useCoordinateFormat('dms'))
    const formatted = result.current.format(43.8563, 18.4131)
    expect(formatted).toMatch(/43°51'22/)
    expect(formatted).toMatch(/18°24'47/)
  })

  it('handles negative coordinates', () => {
    const { result } = renderHook(() => useCoordinateFormat('dms'))
    const formatted = result.current.format(-43.8563, -18.4131)
    expect(formatted).toContain('S')
    expect(formatted).toContain('W')
  })
})
```

## E2E Tests (Cypress)

```typescript
// frontend/tests/e2e/app.cy.ts
describe('SPATIAL Application', () => {
  beforeEach(() => {
    cy.visit('http://localhost:5173')
    cy.waitForThreeCanvas()
  })

  it('loads and shows 3D canvas', () => {
    cy.get('canvas').should('be.visible')
    cy.get('[data-testid="layer-panel"]').should('be.visible')
  })

  it('can search for location', () => {
    cy.get('[data-testid="search-input"]').type('Sarajevo{enter}')
    cy.get('[data-testid="search-results"]').should('be.visible')
    cy.contains('Sarajevo').click()
    cy.get('[data-testid="coordinate-display"]').should('contain', '43.85')
  })

  it('can toggle layers', () => {
    cy.get('[data-testid="layer-terrain"]').click()
    cy.get('[data-testid="layer-terrain"]').should('not.have.class', 'visible')
  })

  it('can measure distance', () => {
    cy.get('[data-testid="measure-distance"]').click()
    cy.get('canvas').click(100, 100)
    cy.get('canvas').click(200, 200)
    cy.get('[data-testid="measurement-result"]').should('contain', 'km')
  })

  it('can create project', () => {
    cy.get('[data-testid="new-project"]').click()
    cy.get('[data-testid="project-name"]').type('Test Project')
    cy.get('[data-testid="save-project"]').click()
    cy.contains('Test Project').should('be.visible')
  })
})
```

## Test Data

### Real-World Test Fixtures

```bash
# Download test datasets
mkdir -p backend/tests/fixtures/real

# Bosnia and Herzegovina sample (small)
wget -O backend/tests/fixtures/real/bih_sample.geojson \
  "https://download.geofabrik.de/europe/bosnia-herzegovina-latest.geojson.pbf" \
  # Convert with ogr2ogr
ogr2ogr -f GeoJSON bih_sample.geojson bosnia-herzegovina-latest.osm.pbf -where "building IS NOT NULL" -limit 100
```

### Synthetic Test Data Generators

```python
# backend/tests/fixtures/generate.py
import json
import random
from shapely.geometry import Point, Polygon, LineString
from shapely.ops import transform
import pyproj

def generate_test_geojson(num_features: int = 100) -> dict:
    features = []
    for i in range(num_features):
        geom_type = random.choice(['Point', 'LineString', 'Polygon'])
        
        if geom_type == 'Point':
            coords = [random.uniform(18.3, 18.5), random.uniform(43.8, 44.0)]
            geom = {"type": "Point", "coordinates": coords}
        elif geom_type == 'LineString':
            coords = [[random.uniform(18.3, 18.5), random.uniform(43.8, 44.0)] for _ in range(5)]
            geom = {"type": "LineString", "coordinates": coords}
        else:
            center = [random.uniform(18.3, 18.5), random.uniform(43.8, 44.0)]
            coords = [[
                [center[0] + random.uniform(-0.01, 0.01), center[1] + random.uniform(-0.01, 0.01)]
                for _ in range(5)
            ]]
            coords[0].append(coords[0][0])  # Close ring
            geom = {"type": "Polygon", "coordinates": coords}
        
        features.append({
            "type": "Feature",
            "id": f"test_{i}",
            "geometry": geom,
            "properties": {
                "name": f"Test {geom_type} {i}",
                "category": random.choice(['A', 'B', 'C']),
                "value": random.randint(1, 100),
            }
        })
    
    return {"type": "FeatureCollection", "features": features}
```

## Continuous Integration

### GitHub Actions Workflow

```yaml
# .github/workflows/test.yml
name: Tests

on: [push, pull_request]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.11' }
      - name: Install dependencies
        run: |
          cd backend
          pip install -r requirements.txt
          pip install pytest pytest-asyncio pytest-cov httpx
      - name: Run tests
        run: |
          cd backend
          pytest tests/ -v --cov=app --cov-report=xml
      - name: Upload coverage
        uses: codecov/codecov-action@v3

  frontend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - name: Install dependencies
        run: |
          cd frontend
          npm ci
      - name: Run tests
        run: |
          cd frontend
          npm run test -- --coverage
      - name: Upload coverage
        uses: codecov/codecov-action@v3

  e2e-tests:
    runs-on: ubuntu-latest
    needs: [backend-tests, frontend-tests]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - name: Start backend
        run: |
          cd backend
          pip install -r requirements.txt
          uvicorn app.main:app --host 0.0.0.0 --port 8000 &
      - name: Start frontend
        run: |
          cd frontend
          npm ci
          npm run build
          npx serve -s dist -l 5173 &
      - name: Run Cypress
        run: |
          cd frontend
          npx cypress run
```

## Running Tests Locally

### Backend

```bash
cd backend
# Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
.\venv\Scripts\Activate.ps1  # Windows

# Install test dependencies
pip install -r requirements.txt
pip install pytest pytest-asyncio pytest-cov httpx pytest-mock

# Run all tests
pytest tests/ -v

# Run with coverage
pytest tests/ --cov=app --cov-report=html

# Run specific test file
pytest tests/unit/test_geometry.py -v

# Run integration tests only
pytest tests/integration/ -v

# Run with parallel execution
pytest tests/ -n auto
```

### Frontend

```bash
cd frontend
npm install

# Run unit tests
npm run test

# Run with UI
npm run test:ui

# Run with coverage
npm run test -- --coverage

# Run specific test
npm run test -- Button.test.tsx
```

### E2E

```bash
# Terminal 1: Start backend
cd backend && uvicorn app.main:app --reload

# Terminal 2: Start frontend
cd frontend && npm run dev

# Terminal 3: Run Cypress
cd frontend && npx cypress open
# or headless
npx cypress run
```

## Performance Benchmarks

```python
# backend/tests/performance/test_benchmarks.py
import pytest
import time
from httpx import AsyncClient

class TestPerformance:
    @pytest.mark.benchmark
    @pytest.mark.asyncio
    async def test_distance_calculation_speed(self, client: AsyncClient):
        coords = [{"longitude": 18.4 + i*0.001, "latitude": 43.85 + i*0.001} for i in range(100)]
        
        start = time.perf_counter()
        response = await client.post("/api/v1/analysis/distance", json={
            "coordinates": coords,
            "units": "metric"
        })
        duration = (time.perf_counter() - start) * 1000
        
        assert response.status_code == 200
        assert duration < 100  # < 100ms for 100 points
    
    @pytest.mark.benchmark
    @pytest.mark.asyncio
    async def test_area_calculation_speed(self, client: AsyncClient):
        # Large polygon
        geom = {
            "type": "Polygon",
            "coordinates": [[
                [18.3 + i*0.001, 43.8 + i*0.001] for i in range(1000)
            ] + [[18.3, 43.8]]]
        }
        
        start = time.perf_counter()
        response = await client.post("/api/v1/analysis/area", json={
            "geometry": geom,
            "units": "metric"
        })
        duration = (time.perf_counter() - start) * 1000
        
        assert response.status_code == 200
        assert duration < 200  # < 200ms
```

## Quality Gates

### Pre-commit Hooks

```yaml
# .pre-commit-config.yaml
repos:
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v4.5.0
    hooks:
      - id: trailing-whitespace
      - id: end-of-file-fixer
      - id: check-yaml
      - id: check-added-large-files
  
  - repo: https://github.com/psf/black
    rev: 23.12.1
    hooks:
      - id: black
        args: [--line-length=100]
  
  - repo: https://github.com/pycqa/ruff
    rev: v0.1.14
    hooks:
      - id: ruff
        args: [--fix]
  
  - repo: https://github.com/pre-commit/mirrors-mypy
    rev: v1.8.0
    hooks:
      - id: mypy
        additional_dependencies: [types-requests, types-pyyaml]
  
  - repo: https://github.com/pre-commit/mirrors-eslint
    rev: v8.56.0
    hooks:
      - id: eslint
        files: \.(ts|tsx)$
        args: [--fix]
```

### CI Quality Gates

```yaml
# Required for merge
required_checks:
  - backend-tests
  - frontend-tests
  - e2e-tests
  - coverage > 70%
  - no critical vulnerabilities
  - mypy pass
  - ruff pass
  - eslint pass
```

## Test Coverage Goals

| Layer | Target | Current |
|-------|--------|---------|
| Unit (Backend) | 85% | TBD |
| Integration (Backend) | 70% | TBD |
| Unit (Frontend) | 70% | TBD |
| E2E | Critical paths | TBD |

## Debugging Tests

### Backend

```bash
# Debug with VS Code
# launch.json:
{
  "type": "python",
  "request": "test",
  "module": "pytest",
  "args": ["tests/unit/test_geometry.py::TestDistanceCalculations::test_equator_degree", "-v"],
  "console": "integratedTerminal"
}
```

### Frontend

```bash
# Debug with Vitest UI
npm run test:ui
# Opens http://localhost:51204
```

## Test Reports

### Coverage Reports

```bash
# Backend
pytest tests/ --cov=app --cov-report=html:coverage_html
# Open coverage_html/index.html

# Frontend
npm run test -- --coverage
# Open coverage/index.html
```

### JUnit XML (for CI)

```bash
pytest tests/ --junitxml=test-results.xml
```

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Database locked | Use separate test DB per worker (`pytest-xdist`) |
| Async fixture errors | Ensure `asyncio` fixture scope is `session` |
| Three.js mock failures | Improve mocks in `setup.ts` |
| Flaky E2E tests | Add `cy.waitForThreeCanvas()` custom command |
| Slow tests | Use `--no-cov` for quick runs, parallelize with `-n auto` |

## Future Testing Improvements

- [ ] Visual regression testing (Chromatic/Percy)
- [ ] Contract testing (Pact) for API
- [ ] Property-based testing (Hypothesis)
- [ ] Mutation testing (mutmut)
- [ ] Load testing in CI (k6)
- [ ] Accessibility testing (axe-core)