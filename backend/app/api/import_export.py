from fastapi import APIRouter, UploadFile, File, Form, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any, Literal
import os
import uuid
import json
import shutil
import tempfile
from pathlib import Path
import geopandas as gpd
from shapely.geometry import shape, mapping
from shapely import is_valid, make_valid
import pyproj

from app.core.config import settings
from app.core.database import get_db
from app.models.project import ImportedLayer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

router = APIRouter(prefix="/import", tags=["import"])


class ImportResponse(BaseModel):
    layerId: str
    featureCount: int
    bbox: Dict[str, float]
    crs: str
    warnings: List[Dict[str, Any]] = []
    errors: List[Dict[str, Any]] = []


class LayerStyleInput(BaseModel):
    visible: bool = True
    opacity: float = Field(1.0, ge=0, le=1)
    color: Optional[str] = None
    lineWidth: Optional[float] = None
    fillColor: Optional[str] = None
    fillOpacity: Optional[float] = Field(None, ge=0, le=1)
    pointRadius: Optional[float] = None
    pointColor: Optional[str] = None


@router.post("/file", response_model=ImportResponse)
async def import_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    project_id: str = Form(...),
    layer_name: Optional[str] = Form(None),
    style: Optional[str] = Form(None),
    target_crs: str = Form("EPSG:4326"),
):
    """
    Import a geospatial file (GeoJSON, KML, GPX, CSV, GeoPackage, Shapefile).
    """
    # Validate file size
    max_size = settings.MAX_UPLOAD_SIZE
    file_size = 0
    content = await file.read()
    file_size = len(content)

    if file_size > max_size:
        raise HTTPException(status_code=413, detail=f"File too large. Maximum {max_size / 1024 / 1024}MB")

    # Determine file type
    filename = file.filename or "unknown"
    ext = Path(filename).suffix.lower()

    supported_formats = {
        ".geojson": "geojson",
        ".json": "geojson",
        ".kml": "kml",
        ".gpx": "gpx",
        ".csv": "csv",
        ".gpkg": "gpkg",
        ".geopackage": "gpkg",
        ".zip": "shp",  # Shapefile as zip
        ".shp": "shp",
    }

    if ext not in supported_formats:
        raise HTTPException(status_code=400, detail=f"Unsupported file format: {ext}")

    format_type = supported_formats[ext]

    # Save to temporary file
    temp_dir = Path(settings.UPLOAD_DIR) / str(uuid.uuid4())
    temp_dir.mkdir(parents=True, exist_ok=True)
    temp_path = temp_dir / filename

    with open(temp_path, "wb") as f:
        f.write(content)

    try:
        # Parse file based on format
        gdf, warnings, errors = await _parse_file(temp_path, format_type, target_crs)

        if len(gdf) == 0 and not warnings:
            raise HTTPException(status_code=400, detail="No valid features found in file")

        # Generate layer ID and save
        layer_id = str(uuid.uuid4())
        layer_name = layer_name or Path(filename).stem

        # Save as GeoParquet for efficient storage
        project_dir = Path(settings.PROJECTS_DIR) / project_id
        project_dir.mkdir(parents=True, exist_ok=True)
        layer_path = project_dir / f"{layer_id}.parquet"
        gdf.to_parquet(layer_path)

        # Compute bbox
        bounds = gdf.total_bounds
        bbox = {
            "minLon": float(bounds[0]),
            "minLat": float(bounds[1]),
            "maxLon": float(bounds[2]),
            "maxLat": float(bounds[3]),
        }

        # Get geometry types
        geom_types = gdf.geometry.type.unique().tolist()

        # Get property info
        properties = {}
        for col in gdf.columns:
            if col != "geometry":
                properties[col] = {
                    "type": str(gdf[col].dtype),
                    "nullable": gdf[col].isna().any(),
                    "uniqueValues": int(gdf[col].nunique()),
                    "sampleValues": gdf[col].dropna().head(5).tolist(),
                }

        # Parse style
        layer_style = LayerStyleInput()
        if style:
            try:
                layer_style = LayerStyleInput(**json.loads(style))
            except json.JSONDecodeError:
                pass

        # Save to database (background task)
        background_tasks.add_task(
            _save_layer_to_db,
            project_id, layer_id, layer_name, format_type,
            str(layer_path), bbox, geom_types, properties,
            target_crs, layer_style.model_dump()
        )

        return ImportResponse(
            layerId=layer_id,
            featureCount=len(gdf),
            bbox=bbox,
            crs=target_crs,
            warnings=warnings,
            errors=errors,
        )

    finally:
        # Cleanup temp file
        background_tasks.add_task(_cleanup_temp, temp_dir)


@router.post("/geojson", response_model=ImportResponse)
async def import_geojson(
    background_tasks: BackgroundTasks,
    geojson: Dict[str, Any],
    project_id: str = Form(...),
    layer_name: str = Form("Imported GeoJSON"),
    style: Optional[str] = Form(None),
    target_crs: str = Form("EPSG:4326"),
):
    """
    Import GeoJSON directly from request body.
    """
    try:
        gdf = gpd.GeoDataFrame.from_features(geojson.get("features", []), crs="EPSG:4326")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid GeoJSON: {str(e)}")

    if len(gdf) == 0:
        raise HTTPException(status_code=400, detail="No features in GeoJSON")

    # Transform CRS if needed
    if target_crs != "EPSG:4326":
        try:
            gdf = gdf.to_crs(target_crs)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"CRS transformation failed: {str(e)}")

    # Validate geometries
    gdf["geometry"] = gdf.geometry.apply(_validate_geometry)
    gdf = gdf[gdf.geometry.notna()]

    if len(gdf) == 0:
        raise HTTPException(status_code=400, detail="No valid geometries after validation")

    # Save
    layer_id = str(uuid.uuid4())
    project_dir = Path(settings.PROJECTS_DIR) / project_id
    project_dir.mkdir(parents=True, exist_ok=True)
    layer_path = project_dir / f"{layer_id}.parquet"
    gdf.to_parquet(layer_path)

    bounds = gdf.total_bounds
    bbox = {
        "minLon": float(bounds[0]),
        "minLat": float(bounds[1]),
        "maxLon": float(bounds[2]),
        "maxLat": float(bounds[3]),
    }

    geom_types = gdf.geometry.type.unique().tolist()

    properties = {}
    for col in gdf.columns:
        if col != "geometry":
            properties[col] = {
                "type": str(gdf[col].dtype),
                "nullable": gdf[col].isna().any(),
                "uniqueValues": int(gdf[col].nunique()),
                "sampleValues": gdf[col].dropna().head(5).tolist(),
            }

    layer_style = LayerStyleInput()
    if style:
        try:
            layer_style = LayerStyleInput(**json.loads(style))
        except json.JSONDecodeError:
            pass

    background_tasks.add_task(
        _save_layer_to_db,
        project_id, layer_id, layer_name, "geojson",
        str(layer_path), bbox, geom_types, properties,
        target_crs, layer_style.model_dump()
    )

    return ImportResponse(
        layerId=layer_id,
        featureCount=len(gdf),
        bbox=bbox,
        crs=target_crs,
        warnings=[],
        errors=[],
    )


@router.get("/formats")
async def list_supported_formats():
    return {
        "formats": [
            {"ext": ".geojson", "name": "GeoJSON", "mime": "application/geo+json"},
            {"ext": ".json", "name": "GeoJSON", "mime": "application/json"},
            {"ext": ".kml", "name": "KML", "mime": "application/vnd.google-earth.kml+xml"},
            {"ext": ".gpx", "name": "GPX", "mime": "application/gpx+xml"},
            {"ext": ".csv", "name": "CSV with coordinates", "mime": "text/csv"},
            {"ext": ".gpkg", "name": "GeoPackage", "mime": "application/geopackage+sqlite3"},
            {"ext": ".zip", "name": "Shapefile (zipped)", "mime": "application/zip"},
        ],
        "maxFileSizeMB": settings.MAX_UPLOAD_SIZE / 1024 / 1024,
    }


@router.get("/template/csv")
async def get_csv_template():
    """Return a CSV template for coordinate import."""
    content = "name,latitude,longitude,elevation,description\n"
    content += "Point 1,43.8563,18.4131,500,Example point in Sarajevo\n"
    content += "Point 2,43.3438,17.8077,300,Example point in Mostar\n"
    return FileResponse(
        path=None,
        content=content.encode(),
        media_type="text/csv",
        filename="spatial_template.csv",
    )


async def _parse_file(file_path: Path, format_type: str, target_crs: str):
    warnings = []
    errors = []

    try:
        if format_type == "geojson":
            gdf = gpd.read_file(file_path)
        elif format_type == "kml":
            # KML support requires fiona with KML driver
            gdf = gpd.read_file(file_path, driver="KML")
        elif format_type == "gpx":
            gdf = gpd.read_file(file_path, layer="tracks")
            # Also try waypoints
            try:
                wpts = gpd.read_file(file_path, layer="waypoints")
                gdf = gpd.GeoDataFrame(pd.concat([gdf, wpts], ignore_index=True))
            except:
                pass
        elif format_type == "csv":
            gdf = await _parse_csv(file_path)
        elif format_type == "gpkg":
            gdf = gpd.read_file(file_path)
        elif format_type == "shp":
            # Handle zipped shapefile
            import zipfile
            with zipfile.ZipFile(file_path, 'r') as zip_ref:
                extract_dir = file_path.parent / "extracted"
                zip_ref.extractall(extract_dir)
                shp_files = list(extract_dir.glob("*.shp"))
                if not shp_files:
                    raise ValueError("No .shp file found in zip")
                gdf = gpd.read_file(shp_files[0])
        else:
            raise ValueError(f"Unknown format: {format_type}")

    except Exception as e:
        errors.append({"code": "PARSE_ERROR", "message": str(e)})
        return gpd.GeoDataFrame(), warnings, errors

    # Validate and fix geometries
    original_count = len(gdf)
    gdf["geometry"] = gdf.geometry.apply(_validate_geometry)
    gdf = gdf[gdf.geometry.notna()].copy()

    if len(gdf) < original_count:
        warnings.append({
            "code": "INVALID_GEOMETRIES",
            "message": f"Removed {original_count - len(gdf)} invalid geometries",
        })

    # Transform CRS
    if gdf.crs is None:
        warnings.append({
            "code": "MISSING_CRS",
            "message": "No CRS found, assuming WGS84 (EPSG:4326)",
        })
        gdf.set_crs("EPSG:4326", inplace=True)

    if target_crs != gdf.crs.to_epsg():
        try:
            gdf = gdf.to_crs(target_crs)
        except Exception as e:
            errors.append({"code": "CRS_TRANSFORM_ERROR", "message": str(e)})
            gdf = gdf.to_crs("EPSG:4326")

    return gdf, warnings, errors


async def _parse_csv(file_path: Path):
    import pandas as pd

    df = pd.read_csv(file_path)

    # Detect coordinate columns
    lat_cols = [c for c in df.columns if c.lower() in ["lat", "latitude", "y", "ycoord"]]
    lon_cols = [c for c in df.columns if c.lower() in ["lon", "longitude", "lng", "long", "x", "xcoord"]]

    if not lat_cols or not lon_cols:
        raise ValueError("Could not detect latitude/longitude columns. Expected names: lat/latitude/y, lon/longitude/x")

    lat_col = lat_cols[0]
    lon_col = lon_cols[0]

    # Create geometry
    geometry = gpd.points_from_xy(df[lon_col], df[lat_col])
    gdf = gpd.GeoDataFrame(df, geometry=geometry, crs="EPSG:4326")

    return gdf


def _validate_geometry(geom):
    if geom is None or geom.is_empty:
        return None
    try:
        if not is_valid(geom):
            geom = make_valid(geom)
        if geom.is_empty:
            return None
        return geom
    except Exception:
        return None


async def _save_layer_to_db(
    project_id: str, layer_id: str, name: str, source_type: str,
    source_path: str, bbox: dict, geom_types: list, properties: dict,
    crs: str, style: dict
):
    async for db in get_db():
        from app.models.project import Project, ImportedLayer
        from datetime import datetime

        # Verify project exists
        stmt = select(Project).where(Project.id == project_id)
        result = await db.execute(stmt)
        project = result.scalar_one_or_none()
        if not project:
            return

        # Save layer record
        layer = ImportedLayer(
            id=layer_id,
            project_id=project_id,
            name=name,
            source_type=source_type,
            source_path=source_path,
            layer_metadata={
                "geometryTypes": geom_types,
                "properties": properties,
            },
            style=style,
            feature_count=0,  # Will be updated
            bbox=bbox,
            crs=crs,
        )
        db.add(layer)

        # Update project layers
        new_layer = {
            "id": layer_id,
            "name": name,
            "type": "imported",
            "style": style,
            "source": {
                "id": layer_id,
                "name": name,
                "provider": "local",
                "license": "User imported",
                "attribution": "User imported data",
                "coverage": bbox,
                "retrievalDate": datetime.utcnow().isoformat(),
                "limitations": [],
            },
            "metadata": {
                "featureCount": 0,
                "geometryTypes": geom_types,
                "properties": properties,
                "bbox": bbox,
                "crs": crs,
            },
            "order": len(project.layers),
            "enabled": True,
        }
        project.layers.append(new_layer)
        project.updated_at = datetime.utcnow()

        await db.commit()
        break


async def _cleanup_temp(temp_dir: Path):
    try:
        shutil.rmtree(temp_dir)
    except Exception:
        pass