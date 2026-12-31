from sqlalchemy import Column, String, Text, DateTime, Integer, Float, JSON, ForeignKey, Index
from sqlalchemy.orm import relationship
from sqlalchemy.dialects.sqlite import JSON as SQLiteJSON
from datetime import datetime
import uuid
from app.core.database import Base


class Project(Base):
    __tablename__ = "projects"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    camera_state = Column(SQLiteJSON, nullable=False)
    viewport_state = Column(SQLiteJSON, nullable=False)
    layers = Column(SQLiteJSON, nullable=False, default=list)
    annotations = Column(SQLiteJSON, nullable=False, default=list)
    measurements = Column(SQLiteJSON, nullable=False, default=list)
    metadata = Column(SQLiteJSON, nullable=False, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    imported_layers = relationship("ImportedLayer", back_populates="project", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_projects_updated_at", "updated_at"),
    )


class ImportedLayer(Base):
    __tablename__ = "imported_layers"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(255), nullable=False)
    source_type = Column(String(50), nullable=False)  # geojson, kml, gpx, csv, gpkg, shp
    source_path = Column(String(512), nullable=False)
    layer_metadata = Column(SQLiteJSON, nullable=False, default=dict)
    style = Column(SQLiteJSON, nullable=False, default=dict)
    feature_count = Column(Integer, default=0)
    bbox = Column(SQLiteJSON, nullable=True)
    crs = Column(String(100), nullable=False, default="EPSG:4326")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    project = relationship("Project", back_populates="imported_layers")

    __table_args__ = (
        Index("ix_imported_layers_project_id", "project_id"),
    )


class DataSource(Base):
    __tablename__ = "data_sources"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=False)
    provider = Column(String(100), nullable=False)
    url = Column(String(512), nullable=True)
    license = Column(String(512), nullable=False)
    attribution = Column(Text, nullable=False)
    coverage_bbox = Column(SQLiteJSON, nullable=True)
    resolution = Column(String(50), nullable=True)
    retrieval_date = Column(DateTime, nullable=False)
    limitations = Column(SQLiteJSON, nullable=False, default=list)
    metadata = Column(SQLiteJSON, nullable=False, default=dict)
    is_active = Column(Integer, default=1, nullable=False)

    __table_args__ = (
        Index("ix_data_sources_provider", "provider"),
    )


class SavedLocation(Base):
    __tablename__ = "saved_locations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=False)
    display_name = Column(String(512), nullable=False)
    longitude = Column(Float, nullable=False)
    latitude = Column(Float, nullable=False)
    altitude = Column(Float, nullable=True)
    location_type = Column(String(100), nullable=True)
    admin_level = Column(Integer, nullable=True)
    address = Column(SQLiteJSON, nullable=True)
    bbox = Column(SQLiteJSON, nullable=True)
    metadata = Column(SQLiteJSON, nullable=False, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    __table_args__ = (
        Index("ix_saved_locations_coords", "longitude", "latitude"),
    )


class Annotation(Base):
    __tablename__ = "annotations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    type = Column(String(20), nullable=False)  # point, line, polygon, text
    geometry = Column(SQLiteJSON, nullable=False)
    properties = Column(SQLiteJSON, nullable=False, default=dict)
    style = Column(SQLiteJSON, nullable=False, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    __table_args__ = (
        Index("ix_annotations_project_id", "project_id"),
    )


class Measurement(Base):
    __tablename__ = "measurements"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    type = Column(String(20), nullable=False)  # distance, area, elevation, profile, angle
    geometry = Column(SQLiteJSON, nullable=False)
    results = Column(SQLiteJSON, nullable=False)
    style = Column(SQLiteJSON, nullable=False, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    __table_args__ = (
        Index("ix_measurements_project_id", "project_id"),
    )