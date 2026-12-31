from pydantic_settings import BaseSettings
from pydantic import Field
from typing import List, Optional
import os


class Settings(BaseSettings):
    # App
    APP_NAME: str = "SPATIAL"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    WORKERS: int = 1

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./data/spatial.db"
    DATABASE_ECHO: bool = False

    # File Storage
    DATA_DIR: str = "./data"
    UPLOAD_DIR: str = "./data/uploads"
    CACHE_DIR: str = "./data/cache"
    PROJECTS_DIR: str = "./data/projects"
    MAX_UPLOAD_SIZE: int = 100 * 1024 * 1024  # 100MB

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    CORS_ALLOW_CREDENTIALS: bool = True
    CORS_ALLOW_METHODS: List[str] = ["*"]
    CORS_ALLOW_HEADERS: List[str] = ["*"]

    # External APIs
    NOMINATIM_URL: str = "https://nominatim.openstreetmap.org"
    NOMINATIM_USER_AGENT: str = "SPATIAL/0.1.0"
    OVERPASS_URL: str = "https://overpass-api.de/api/interpreter"
    COPERNICUS_DEM_URL: str = "https://copernicus-dem-30m.s3.amazonaws.com"
    OPENTOPOGRAPHY_API_KEY: Optional[str] = None

    # Tile Cache
    TILE_CACHE_DIR: str = "./data/tiles"
    TILE_CACHE_MAX_SIZE_GB: int = 5
    TILE_CACHE_TTL_DAYS: int = 30

    # Processing
    MAX_CONCURRENT_TASKS: int = 4
    TASK_TIMEOUT_SECONDS: int = 300

    # Coordinate Reference Systems
    DEFAULT_CRS: str = "EPSG:4326"
    WEB_MERCATOR_CRS: str = "EPSG:3857"
    UTM_ZONE_BIH: str = "EPSG:32633"

    # Logging
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "json"

    # Celery (optional)
    CELERY_BROKER_URL: Optional[str] = None
    CELERY_RESULT_BACKEND: Optional[str] = None

    # Redis (optional)
    REDIS_URL: Optional[str] = None

    # AWS (optional)
    AWS_ACCESS_KEY_ID: Optional[str] = None
    AWS_SECRET_ACCESS_KEY: Optional[str] = None
    AWS_DEFAULT_REGION: Optional[str] = "us-east-1"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = True
        extra = "allow"


settings = Settings()

# Ensure directories exist
for dir_path in [
    settings.DATA_DIR,
    settings.UPLOAD_DIR,
    settings.CACHE_DIR,
    settings.PROJECTS_DIR,
    settings.TILE_CACHE_DIR,
]:
    os.makedirs(dir_path, exist_ok=True)