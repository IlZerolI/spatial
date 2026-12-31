// GeoJSON type definitions
export namespace GeoJSON {
  export interface Point {
    type: 'Point';
    coordinates: [number, number] | [number, number, number];
  }

  export interface LineString {
    type: 'LineString';
    coordinates: Array<[number, number] | [number, number, number]>;
  }

  export interface Polygon {
    type: 'Polygon';
    coordinates: Array<Array<[number, number] | [number, number, number]>>;
  }

  export interface MultiPoint {
    type: 'MultiPoint';
    coordinates: Array<[number, number] | [number, number, number]>;
  }

  export interface MultiLineString {
    type: 'MultiLineString';
    coordinates: Array<Array<[number, number] | [number, number, number]>>;
  }

  export interface MultiPolygon {
    type: 'MultiPolygon';
    coordinates: Array<Array<Array<[number, number] | [number, number, number]>>>;
  }

  export interface GeometryCollection {
    type: 'GeometryCollection';
    geometries: Array<Point | LineString | Polygon | MultiPoint | MultiLineString | MultiPolygon>;
  }

  export type Geometry = Point | LineString | Polygon | MultiPoint | MultiLineString | MultiPolygon | GeometryCollection;

  export interface Feature<G extends Geometry = Geometry, P = Record<string, any>> {
    type: 'Feature';
    geometry: G;
    properties: P;
    id?: string | number;
  }

  export interface FeatureCollection<G extends Geometry = Geometry, P = Record<string, any>> {
    type: 'FeatureCollection';
    features: Array<Feature<G, P>>;
  }
}

export interface Coordinate {
  longitude: number;
  latitude: number;
  altitude?: number;
}

export interface BoundingBox {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
  bearing: number;
  pitch: number;
  rotation?: [number, number, number];
}

export interface ViewportState {
  center: Coordinate;
  zoom: number;
  bearing: number;
  pitch: number;
}

export type LayerType =
  | 'terrain'
  | 'buildings'
  | 'roads'
  | 'boundaries'
  | 'poi'
  | 'imported'
  | 'environmental'
  | 'annotations'
  | 'measurements'
  | 'custom';

export interface LayerStyle {
  visible: boolean;
  opacity: number;
  color?: string;
  lineWidth?: number;
  fillColor?: string;
  fillOpacity?: number;
  pointRadius?: number;
  pointColor?: string;
  extrusionHeight?: number;
  wireframe?: boolean;
  locked?: boolean;
}

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  style: LayerStyle;
  source: DataSource;
  metadata: LayerMetadata;
  order: number;
  enabled: boolean;
}

export interface DataSource {
  id: string;
  name: string;
  provider: string;
  url?: string;
  license: string;
  attribution: string;
  coverage: BoundingBox;
  resolution?: string;
  retrievalDate: string;
  limitations: string[];
}

export interface LayerMetadata {
  featureCount: number;
  geometryTypes: GeometryType[];
  properties: Record<string, PropertyInfo>;
  bbox: BoundingBox;
  crs: string;
}

export type GeometryType = 'Point' | 'LineString' | 'Polygon' | 'MultiPoint' | 'MultiLineString' | 'MultiPolygon' | 'GeometryCollection';

export interface PropertyInfo {
  type: 'string' | 'number' | 'boolean' | 'date';
  nullable: boolean;
  uniqueValues?: number;
  sampleValues?: unknown[];
}

export interface Project {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  cameraState: CameraState;
  viewportState: ViewportState;
  layers: Layer[];
  annotations: Annotation[];
  measurements: Measurement[];
  metadata: ProjectMetadata;
}

export interface ProjectMetadata {
  author?: string;
  tags: string[];
  extent: BoundingBox;
  version: number;
}

export interface Annotation {
  id: string;
  type: 'point' | 'line' | 'polygon' | 'text';
  geometry: GeoJSON.Geometry;
  properties: AnnotationProperties;
  style: AnnotationStyle;
  createdAt: string;
  updatedAt: string;
}

export interface AnnotationProperties {
  name: string;
  description?: string;
  category?: string;
  tags: string[];
}

export interface AnnotationStyle {
  color: string;
  opacity: number;
  lineWidth?: number;
  fillColor?: string;
  fillOpacity?: number;
  pointRadius?: number;
  fontSize?: number;
  fontColor?: string;
}

export interface Measurement {
  id: string;
  type: 'distance' | 'area' | 'elevation' | 'profile' | 'angle';
  geometry: GeoJSON.Geometry;
  results: MeasurementResults;
  style: MeasurementStyle;
  createdAt: string;
}

export interface MeasurementResults {
  distance?: number;
  area?: number;
  elevation?: ElevationResult;
  profile?: ElevationProfilePoint[];
  angle?: number;
  units: 'metric' | 'imperial';
  precision: number;
}

export interface ElevationResult {
  min: number;
  max: number;
  mean: number;
  gain: number;
  loss: number;
}

export interface ElevationProfilePoint {
  distance: number;
  elevation: number;
  coordinate: Coordinate;
}

export interface MeasurementStyle {
  color: string;
  lineWidth: number;
  dashArray?: number[];
  showLabels: boolean;
  labelColor: string;
}

export type VisualizationMode =
  | 'satellite'
  | 'terrain'
  | 'building'
  | 'data'
  | 'analysis'
  | 'wireframe'
  | 'custom';

export interface VisualizationModeConfig {
  id: VisualizationMode;
  name: string;
  description: string;
  layers: string[];
  terrainExaggeration: number;
  atmosphere: boolean;
  lighting: LightingConfig;
}

export interface LightingConfig {
  sunPosition: [number, number, number];
  ambientIntensity: number;
  directionalIntensity: number;
  shadows: boolean;
}

export interface LocationResult {
  id: string;
  name: string;
  displayName: string;
  coordinate: Coordinate;
  type: string;
  importance: number;
  bbox?: BoundingBox;
  address?: Address;
  adminLevel?: number;
}

export interface Address {
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
  postcode?: string;
}

export interface SpatialQuery {
  type: 'point-in-polygon' | 'intersects' | 'within-distance' | 'bbox' | 'filter';
  geometry?: GeoJSON.Geometry;
  coordinates?: Coordinate;
  distance?: number;
  filter?: Record<string, unknown>;
  layerIds: string[];
}

export interface SpatialQueryResult {
  features: GeoJSON.Feature[];
  count: number;
  executionTime: number;
}

export interface ImportResult {
  layerId: string;
  featureCount: number;
  bbox: BoundingBox;
  crs: string;
  warnings: ImportWarning[];
  errors: ImportError[];
}

export interface ImportWarning {
  code: string;
  message: string;
  featureIndex?: number;
}

export interface ImportError {
  code: string;
  message: string;
  featureIndex?: number;
  geometry?: GeoJSON.Geometry;
}

export interface TerrainTile {
  x: number;
  y: number;
  z: number;
  data: Float32Array;
  width: number;
  height: number;
  minElevation: number;
  maxElevation: number;
  noDataValue: number;
  source: string;
}

export interface BuildingData {
  id: string;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  height: number;
  minHeight: number;
  levels?: number;
  type?: string;
  name?: string;
  source: 'observed' | 'estimated';
  confidence: number;
}

export interface ElevationQuery {
  coordinates: Coordinate[];
  dataset?: string;
}

export interface ElevationResponse {
  elevations: (number | null)[];
  dataset: string;
  resolution: number;
  units: 'meters';
}

export interface GeocodeRequest {
  query: string;
  limit?: number;
  bbox?: BoundingBox;
  language?: string;
}

export interface GeocodeResponse {
  results: LocationResult[];
  attribution: string;
}

export interface ReverseGeocodeRequest {
  coordinate: Coordinate;
  language?: string;
}

export interface ReverseGeocodeResponse {
  results: LocationResult[];
  attribution: string;
}

export interface APIError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export type UnitSystem = 'metric' | 'imperial';

export interface UserPreferences {
  units: UnitSystem;
  coordinateFormat: 'decimal' | 'dms' | 'utm' | 'mgrs';
  theme: 'dark' | 'light' | 'system' | 'custom';
  language: string;
  terrainExaggeration: number;
  showCoordinates: boolean;
  showScale: boolean;
  showCompass: boolean;
  cameraInertia: boolean;
  quality: 'low' | 'medium' | 'high' | 'ultra';
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  units: 'metric',
  coordinateFormat: 'decimal',
  theme: 'dark',
  language: 'en',
  terrainExaggeration: 1.0,
  showCoordinates: true,
  showScale: true,
  showCompass: true,
  cameraInertia: true,
  quality: 'high',
};