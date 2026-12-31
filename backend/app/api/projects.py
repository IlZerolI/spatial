from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete
from sqlalchemy.orm import selectinload
from typing import List, Optional
from uuid import uuid4
import json
import os
import shutil
from datetime import datetime

from app.core.database import get_db
from app.core.config import settings
from app.models.project import Project, ImportedLayer, DataSource, SavedLocation, Annotation, Measurement
from app.schemas.project import (
    ProjectCreate, ProjectUpdate, ProjectResponse, ProjectListResponse,
    ImportedLayerCreate, ImportedLayerResponse,
    DataSourceCreate, DataSourceResponse,
    SavedLocationCreate, SavedLocationResponse,
)

router = APIRouter(prefix="/projects", tags=["projects"])


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(project: ProjectCreate, db: AsyncSession = Depends(get_db)):
    db_project = Project(
        id=str(uuid4()),
        name=project.name,
        description=project.description,
        camera_state=project.cameraState.model_dump(),
        viewport_state=project.viewportState.model_dump(),
        layers=[layer.model_dump() for layer in project.layers],
        annotations=[ann.model_dump() for ann in project.annotations],
        measurements=[m.model_dump() for m in project.measurements],
        metadata=project.metadata.model_dump(),
    )
    db.add(db_project)
    await db.commit()
    await db.refresh(db_project)
    return _project_to_response(db_project)


@router.get("", response_model=List[ProjectListResponse])
async def list_projects(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Project).order_by(Project.updated_at.desc()).offset(skip).limit(limit)
    result = await db.execute(stmt)
    projects = result.scalars().all()

    return [
        ProjectListResponse(
            id=p.id,
            name=p.name,
            description=p.description,
            layerCount=len(p.layers),
            annotationCount=len(p.annotations),
            measurementCount=len(p.measurements),
            extent=p.metadata.get("extent"),
            createdAt=p.created_at,
            updatedAt=p.updated_at,
        )
        for p in projects
    ]


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(project_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Project).where(Project.id == project_id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()

    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    return _project_to_response(project)


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(project_id: str, project_update: ProjectUpdate, db: AsyncSession = Depends(get_db)):
    stmt = select(Project).where(Project.id == project_id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()

    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    update_data = project_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if field in ["cameraState", "viewportState", "layers", "annotations", "measurements", "metadata"]:
            field = field.replace("State", "_state").replace("Count", "").lower()
        setattr(project, field, value)

    project.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(project)

    return _project_to_response(project)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(project_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Project).where(Project.id == project_id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()

    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Delete associated files
    project_dir = os.path.join(settings.PROJECTS_DIR, project_id)
    if os.path.exists(project_dir):
        shutil.rmtree(project_dir)

    await db.delete(project)
    await db.commit()


@router.post("/{project_id}/export")
async def export_project(project_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Project).where(Project.id == project_id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()

    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    export_data = {
        "version": "1.0",
        "project": {
            "id": project.id,
            "name": project.name,
            "description": project.description,
            "cameraState": project.camera_state,
            "viewportState": project.viewport_state,
            "layers": project.layers,
            "annotations": project.annotations,
            "measurements": project.measurements,
            "metadata": project.metadata,
            "createdAt": project.created_at.isoformat(),
            "updatedAt": project.updated_at.isoformat(),
        }
    }

    # Save to file
    export_dir = os.path.join(settings.PROJECTS_DIR, "exports")
    os.makedirs(export_dir, exist_ok=True)
    export_path = os.path.join(export_dir, f"{project_id}.spatial.json")

    with open(export_path, "w") as f:
        json.dump(export_data, f, indent=2)

    return {"exportPath": export_path, "message": "Project exported successfully"}


@router.post("/import")
async def import_project(file_path: str, db: AsyncSession = Depends(get_db)):
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Import file not found")

    with open(file_path, "r") as f:
        data = json.load(f)

    if "project" not in data:
        raise HTTPException(status_code=400, detail="Invalid project file format")

    proj_data = data["project"]

    db_project = Project(
        id=proj_data.get("id", str(uuid4())),
        name=proj_data["name"],
        description=proj_data.get("description"),
        camera_state=proj_data["cameraState"],
        viewport_state=proj_data["viewportState"],
        layers=proj_data["layers"],
        annotations=proj_data["annotations"],
        measurements=proj_data["measurements"],
        metadata=proj_data["metadata"],
    )

    db.add(db_project)
    await db.commit()
    await db.refresh(db_project)

    return _project_to_response(db_project)


# Imported Layers
@router.post("/{project_id}/layers", response_model=ImportedLayerResponse, status_code=status.HTTP_201_CREATED)
async def add_layer(project_id: str, layer: ImportedLayerCreate, db: AsyncSession = Depends(get_db)):
    # Verify project exists
    stmt = select(Project).where(Project.id == project_id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Verify source file exists
    if not os.path.exists(layer.sourcePath):
        raise HTTPException(status_code=404, detail="Source file not found")

    db_layer = ImportedLayer(
        id=str(uuid4()),
        project_id=project_id,
        name=layer.name,
        source_type=layer.sourceType,
        source_path=layer.sourcePath,
        layer_metadata=layer.layerMetadata,
        style=layer.style.model_dump(),
        feature_count=layer.featureCount,
        bbox=layer.bbox,
        crs=layer.crs,
    )
    db.add(db_layer)

    # Update project layers
    new_layer_data = {
        "id": db_layer.id,
        "name": db_layer.name,
        "type": "imported",
        "style": layer.style.model_dump(),
        "source": {
            "id": db_layer.id,
            "name": db_layer.name,
            "provider": "local",
            "license": "User imported",
            "attribution": "User imported data",
            "coverage": layer.bbox or {},
            "retrievalDate": datetime.utcnow().isoformat(),
            "limitations": [],
        },
        "metadata": layer.layerMetadata,
        "order": len(project.layers),
        "enabled": True,
    }
    project.layers.append(new_layer_data)
    project.updated_at = datetime.utcnow()

    await db.commit()
    await db.refresh(db_layer)

    return ImportedLayerResponse(
        id=db_layer.id,
        projectId=db_layer.project_id,
        name=db_layer.name,
        sourceType=db_layer.source_type,
        layerMetadata=db_layer.layer_metadata,
        style=layer.style,
        featureCount=db_layer.feature_count,
        bbox=db_layer.bbox,
        crs=db_layer.crs,
        createdAt=db_layer.created_at,
    )


@router.get("/{project_id}/layers", response_model=List[ImportedLayerResponse])
async def list_layers(project_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(ImportedLayer).where(ImportedLayer.project_id == project_id)
    result = await db.execute(stmt)
    layers = result.scalars().all()

    return [
        ImportedLayerResponse(
            id=l.id,
            projectId=l.project_id,
            name=l.name,
            sourceType=l.source_type,
            layerMetadata=l.layer_metadata,
            style=LayerStyle(**l.style),
            featureCount=l.feature_count,
            bbox=l.bbox,
            crs=l.crs,
            createdAt=l.created_at,
        )
        for l in layers
    ]


@router.delete("/{project_id}/layers/{layer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_layer(project_id: str, layer_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(ImportedLayer).where(ImportedLayer.id == layer_id, ImportedLayer.project_id == project_id)
    result = await db.execute(stmt)
    layer = result.scalar_one_or_none()

    if not layer:
        raise HTTPException(status_code=404, detail="Layer not found")

    # Remove from project layers
    stmt = select(Project).where(Project.id == project_id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()
    if project:
        project.layers = [l for l in project.layers if l.get("id") != layer_id]
        project.updated_at = datetime.utcnow()

    await db.delete(layer)
    await db.commit()


# Data Sources
@router.post("/data-sources", response_model=DataSourceResponse, status_code=status.HTTP_201_CREATED)
async def create_data_source(source: DataSourceCreate, db: AsyncSession = Depends(get_db)):
    db_source = DataSource(
        id=str(uuid4()),
        name=source.name,
        provider=source.provider,
        url=source.url,
        license=source.license,
        attribution=source.attribution,
        coverage_bbox=source.coverage,
        resolution=source.resolution,
        retrieval_date=datetime.utcnow(),
        limitations=source.limitations,
        metadata=source.metadata,
        is_active=1,
    )
    db.add(db_source)
    await db.commit()
    await db.refresh(db_source)

    return DataSourceResponse(
        id=db_source.id,
        name=db_source.name,
        provider=db_source.provider,
        url=db_source.url,
        license=db_source.license,
        attribution=db_source.attribution,
        coverage=db_source.coverage_bbox,
        resolution=db_source.resolution,
        retrievalDate=db_source.retrieval_date,
        limitations=db_source.limitations,
        metadata=db_source.metadata,
        isActive=bool(db_source.is_active),
    )


@router.get("/data-sources", response_model=List[DataSourceResponse])
async def list_data_sources(
    provider: Optional[str] = None,
    active_only: bool = True,
    db: AsyncSession = Depends(get_db)
):
    stmt = select(DataSource)
    if provider:
        stmt = stmt.where(DataSource.provider == provider)
    if active_only:
        stmt = stmt.where(DataSource.is_active == 1)

    result = await db.execute(stmt)
    sources = result.scalars().all()

    return [
        DataSourceResponse(
            id=s.id,
            name=s.name,
            provider=s.provider,
            url=s.url,
            license=s.license,
            attribution=s.attribution,
            coverage=s.coverage_bbox,
            resolution=s.resolution,
            retrievalDate=s.retrieval_date,
            limitations=s.limitations,
            metadata=s.metadata,
            isActive=bool(s.is_active),
        )
        for s in sources
    ]


# Saved Locations
@router.post("/locations", response_model=SavedLocationResponse, status_code=status.HTTP_201_CREATED)
async def save_location(location: SavedLocationCreate, db: AsyncSession = Depends(get_db)):
    db_location = SavedLocation(
        id=str(uuid4()),
        name=location.name,
        display_name=location.displayName,
        longitude=location.longitude,
        latitude=location.latitude,
        altitude=location.altitude,
        location_type=location.locationType,
        admin_level=location.adminLevel,
        address=location.address,
        bbox=location.bbox,
        metadata=location.metadata,
    )
    db.add(db_location)
    await db.commit()
    await db.refresh(db_location)

    return SavedLocationResponse(
        id=db_location.id,
        name=db_location.name,
        displayName=db_location.display_name,
        longitude=db_location.longitude,
        latitude=db_location.latitude,
        altitude=db_location.altitude,
        locationType=db_location.location_type,
        adminLevel=db_location.admin_level,
        address=db_location.address,
        bbox=db_location.bbox,
        metadata=db_location.metadata,
        createdAt=db_location.created_at,
    )


@router.get("/locations", response_model=List[SavedLocationResponse])
async def list_locations(db: AsyncSession = Depends(get_db)):
    stmt = select(SavedLocation).order_by(SavedLocation.created_at.desc())
    result = await db.execute(stmt)
    locations = result.scalars().all()

    return [
        SavedLocationResponse(
            id=l.id,
            name=l.name,
            displayName=l.display_name,
            longitude=l.longitude,
            latitude=l.latitude,
            altitude=l.altitude,
            locationType=l.location_type,
            adminLevel=l.admin_level,
            address=l.address,
            bbox=l.bbox,
            metadata=l.metadata,
            createdAt=l.created_at,
        )
        for l in locations
    ]


@router.delete("/locations/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_location(location_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(SavedLocation).where(SavedLocation.id == location_id)
    result = await db.execute(stmt)
    location = result.scalar_one_or_none()

    if not location:
        raise HTTPException(status_code=404, detail="Location not found")

    await db.delete(location)
    await db.commit()


def _project_to_response(project: Project) -> ProjectResponse:
    return ProjectResponse(
        id=project.id,
        name=project.name,
        description=project.description,
        cameraState=CameraState(**project.camera_state),
        viewportState=ViewportState(**project.viewport_state),
        layers=[Layer(**l) for l in project.layers],
        annotations=[Annotation(**a) for a in project.annotations],
        measurements=[Measurement(**m) for m in project.measurements],
        metadata=ProjectMetadata(**project.metadata),
        createdAt=project.created_at,
        updatedAt=project.updated_at,
    )


# Need to import these for _project_to_response
from app.schemas.project import CameraState, ViewportState, Layer, Annotation, Measurement, ProjectMetadata, LayerStyle