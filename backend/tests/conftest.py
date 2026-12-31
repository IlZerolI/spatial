"""Pytest configuration and fixtures for SPATIAL backend tests."""
import asyncio
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import NullPool

from app.main import app
from app.core.database import Base, get_db
from app.core.config import settings


# Test database
TEST_DATABASE_URL = "sqlite+aiosqlite:///./test.db"


@pytest_asyncio.fixture(scope="session", loop_scope="session")
async def test_engine():
    """Create test database engine."""
    engine = create_async_engine(TEST_DATABASE_URL, echo=False, poolclass=NullPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture
async def db_session(test_engine):
    """Create database session for tests."""
    async_session = sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)
    async with async_session() as session:
        yield session
        await session.rollback()


@pytest_asyncio.fixture
async def client(db_session):
    """Create test client with database override."""
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.fixture
def sample_bbox_bih():
    """Sample bounding box for Bosnia and Herzegovina (Sarajevo area)."""
    return (18.3, 43.8, 18.5, 44.0)


@pytest.fixture
def sample_bbox_sarajevo():
    """Sample bounding box for Sarajevo city center."""
    return (18.35, 43.84, 18.45, 43.88)


# Mock data fixtures
@pytest.fixture
def mock_copernicus_tile():
    """Mock Copernicus DEM tile data."""
    import numpy as np
    return {
        "x": 1024,
        "y": 1024,
        "z": 10,
        "data": np.random.rand(256, 256).astype(np.float32) * 1000,
        "width": 256,
        "height": 256,
        "min_elevation": 100.0,
        "max_elevation": 900.0,
        "no_data_value": -32768.0,
        "bounds": {"minLon": 18.0, "minLat": 43.0, "maxLon": 19.0, "maxLat": 44.0},
        "source": "copernicus_glo30",
        "retrieval_date": "2024-01-15T10:00:00Z",
    }


# Test markers
def pytest_configure(config):
    config.addinivalue_line("markers", "integration: marks tests as integration tests")
    config.addinivalue_line("markers", "slow: marks tests as slow")
    config.addinivalue_line("markers", "requires_network: marks tests that require network access")