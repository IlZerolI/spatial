from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Dict, Any, Literal
from datetime import datetime
import uuid


class CameraState(BaseModel):
    position: List[float] = Field(..., min_length=3, max_length=3)
    target: List[float] = Field(..., min_length=3, max_length=3)
    zoom: float = Field(..., ge=0.1, le=100)
    bearing: float = Field(..., ge=-180, le=180)
    pitch: float = Field(..., ge=-90, le=90)


class ViewportState(BaseModel):
    center: Dict[str, float] = Field(..., description="longitude, latitude")
    zoom: float = Field(..., ge=0, le=24)
    bearing: float = Field(0, ge=-180, le=180)
    pitch: float = Field(0, ge=0, le=85)


class LayerStyle(BaseModel):
    visible: bool = True
    opacity: float = Field(1.0, ge=0, le=1)
    color: Optional[str] = None
    lineWidth: Optional[float] = None
    fillColor: Optional[str] = None
    fillOpacity: Optional[float] = Field(None, ge=0, le=1)
    pointRadius: Optional[float] = None
    pointColor: Optional[str] = None
    extrusionHeight: Optional[float] = None
    wireframe: bool = False


class DataSource(BaseModel):
    id: str
    name: str
    provider: str
    url: Optional[str] = None
    license: str
    attribution: str
    coverage: Dict[str, float] = Field(..., description="minLon, minLat, maxLon, maxLat")
    resolution: Optional[str] = None
    retrievalDate: str
    limitations: List[str] = []


class LayerMetadata(BaseModel):
    featureCount: int = 0
    geometryTypes: List[str] = []
    properties: Dict[str, Any] = {}
    bbox: Optional[Dict[str, float]] = None
    crs: str = "EPSG:4326"


class Layer(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    type: Literal[
        "terrain", "buildings", "roads", "boundaries", "poi",
        "imported", "environmental", "annotations", "measurements", "custom"
    ]
    style: LayerStyle = Field(default_factory=LayerStyle)
    source: DataSource
    metadata: LayerMetadata = Field(default_factory=LayerMetadata)
    order: int = 0
    enabled: bool = True


class AnnotationProperties(BaseModel):
    name: str
    description: Optional[str] = None
    category: Optional[str] = None
    tags: List[str] = []


class AnnotationStyle(BaseModel):
    color: str = "#22d3ee"
    opacity: float = Field(1.0, ge=0, le=1)
    lineWidth: Optional[float] = None
    fillColor: Optional[str] = None
    fillOpacity: Optional[float] = Field(None, ge=0, le=1)
    pointRadius: Optional[float] = None
    fontSize: Optional[float] = None
    fontColor: Optional[str] = None


class Annotation(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    type: Literal["point", "line", "polygon", "text"]
    geometry: Dict[str, Any]
    properties: AnnotationProperties = Field(default_factory=AnnotationProperties)
    style: AnnotationStyle = Field(default_factory=AnnotationStyle)
    createdAt: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    updatedAt: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class MeasurementResults(BaseModel):
    distance: Optional[float] = None
    area: Optional[float] = None
    elevation: Optional[Dict[str, float]] = None
    profile: Optional[List[Dict[str, Any]]] = None
    angle: Optional[float] = None
    units: Literal["metric", "imperial"] = "metric"
    precision: int = 2


class MeasurementStyle(BaseModel):
    color: str = "#f472b6"
    lineWidth: float = 3
    dashArray: Optional[List[int]] = None
    showLabels: bool = True
    labelColor: str = "#ffffff"


class Measurement(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    type: Literal["distance", "area", "elevation", "profile", "angle"]
    geometry: Dict[str, Any]
    results: MeasurementResults
    style: MeasurementStyle = Field(default_factory=MeasurementStyle)
    createdAt: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class ProjectMetadata(BaseModel):
    author: Optional[str] = None
    tags: List[str] = []
    extent: Optional[Dict[str, float]] = None
    version: int = 1


class ProjectBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None


class ProjectCreate(ProjectBase):
    cameraState: CameraState
    viewportState: ViewportState
    layers: List[Layer] = []
    annotations: List[Annotation] = []
    measurements: List[Measurement] = []
    metadata: ProjectMetadata = Field(default_factory=ProjectMetadata)


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    cameraState: Optional[CameraState] = None
    viewportState: Optional[ViewportState] = None
    layers: Optional[List[Layer]] = None
    annotations: Optional[List[Annotation]] = None
    measurements: Optional[List[Measurement]] = None
    metadata: Optional[ProjectMetadata] = None


class ProjectResponse(ProjectBase):
    id: str
    cameraState: CameraState
    viewportState: ViewportState
    layers: List[Layer]
    annotations: List[Annotation]
    measurements: List[Measurement]
    metadata: ProjectMetadata
    createdAt: datetime
    updatedAt: datetime

    model_config = ConfigDict(from_attributes=True)


class ProjectListResponse(BaseModel):
    id: str
    name: str
    description: Optional[str]
    layerCount: int
    annotationCount: int
    measurementCount: int
    extent: Optional[Dict[str, float]]
    createdAt: datetime
    updatedAt: datetime

    model_config = ConfigDict(from_attributes=True)


class ImportedLayerBase(BaseModel):
    name: str
    sourceType: Literal["geojson", "kml", "gpx", "csv", "gpkg", "shp"]
    layerMetadata: Dict[str, Any] = {}
    style: LayerStyle = Field(default_factory=LayerStyle)
    featureCount: int = 0
    bbox: Optional[Dict[str, float]] = None
    crs: str = "EPSG:4326"


class ImportedLayerCreate(ImportedLayerBase):
    sourcePath: str


class ImportedLayerResponse(ImportedLayerBase):
    id: str
    projectId: str
    createdAt: datetime

    model_config = ConfigDict(from_attributes=True)


class DataSourceBase(BaseModel):
    name: str
    provider: str
    url: Optional[str] = None
    license: str
    attribution: str
    coverage: Optional[Dict[str, float]] = None
    resolution: Optional[str] = None
    limitations: List[str] = []
    metadata: Dict[str, Any] = {}


class DataSourceCreate(DataSourceBase):
    pass


class DataSourceResponse(DataSourceBase):
    id: str
    retrievalDate: datetime
    isActive: bool

    model_config = ConfigDict(from_attributes=True)


class SavedLocationBase(BaseModel):
    name: str
    displayName: str
    longitude: float = Field(..., ge=-180, le=180)
    latitude: float = Field(..., ge=-90, le=90)
    altitude: Optional[float] = None
    locationType: Optional[str] = None
    adminLevel: Optional[int] = None
    address: Optional[Dict[str, Any]] = None
    bbox: Optional[Dict[str, float]] = None
    metadata: Dict[str, Any] = {}


class SavedLocationCreate(SavedLocationBase):
    pass


class SavedLocationResponse(SavedLocationBase):
    id: str
    createdAt: datetime

    model_config = ConfigDict(from_attributes=True)