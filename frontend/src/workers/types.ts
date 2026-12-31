// Unified Worker Message Types - Single Source of Truth
// All workers import from here to ensure type consistency

import type { GeoJSON, Coordinate, BoundingBox } from '../types';

// ============================================
// Base Types
// ============================================

export interface WorkerMessage<T = any> {
  type: string;
  payload: T;
  id: string;
}

export interface WorkerResponse<T = any> {
  type: string;
  payload: T;
  id: string;
  error?: string;
}

export interface TileRequest {
  x: number;
  y: number;
  z: number;
  resolution?: number;
}

export interface TileResponse {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  minElevation: number;
  maxElevation: number;
  noDataValue: number;
  source: string;
  data: Float32Array;
}

export interface SpatialQueryRequest {
  type: 'point-in-polygon' | 'intersects' | 'within-distance' | 'bbox' | 'nearest-neighbor';
  geometry?: GeoJSON.Geometry;
  coordinates?: Coordinate;
  distance?: number;
  filter?: Record<string, unknown>;
  layerIds: string[];
}

export interface SpatialQueryResponse {
  features: GeoJSON.Feature[];
  count: number;
  executionTime: number;
}

export interface ParsedGeoJSON {
  type: 'FeatureCollection';
  features: GeoJSON.Feature[];
}

export interface GeometryProcessingRequest {
  type: 'triangulate' | 'simplify' | 'bbox' | 'centroid' | 'buffer';
  payload: any;
}

export interface GeometryProcessingResponse {
  indices?: number[];
  simplified?: { x: number; y: number }[];
  bbox?: { minX: number; minY: number; maxX: number; maxY: number; minZ?: number; maxZ?: number };
  centroid?: { x: number; y: number; z?: number };
}

// ============================================
// Terrain Worker Types
// ============================================

export interface TerrainGenerateTileRequest extends TileRequest {}
export interface TerrainGenerateTileResponse extends TileResponse {}

export interface TerrainGenerateMeshRequest {
  tile: TileResponse;
}

export interface TerrainGenerateMeshResponse {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export interface TerrainSimplifyRequest {
  positions: Float32Array;
  indices: Uint32Array;
  targetCount: number;
}

export interface TerrainCalculateNormalsRequest {
  positions: Float32Array;
  indices: Uint32Array;
}

export type TerrainMessage =
  | { type: 'GENERATE_TILE'; payload: TerrainGenerateTileRequest; id: string }
  | { type: 'GENERATE_MESH'; payload: TerrainGenerateMeshRequest; id: string }
  | { type: 'SIMPLIFY'; payload: TerrainSimplifyRequest; id: string }
  | { type: 'CALCULATE_NORMALS'; payload: TerrainCalculateNormalsRequest; id: string };

export type TerrainResponse =
  | { type: 'GENERATE_TILE_RESULT'; payload: TerrainGenerateTileResponse; id: string }
  | { type: 'GENERATE_MESH_RESULT'; payload: TerrainGenerateMeshResponse; id: string }
  | { type: 'SIMPLIFY_RESULT'; payload: TerrainSimplifyRequest; id: string }
  | { type: 'CALCULATE_NORMALS_RESULT'; payload: Float32Array; id: string }
  | { type: 'TERRAIN_ERROR'; payload: null; id: string; error: string };

// ============================================
// Geometry Worker Types
// ============================================

export type GeometryMessage =
  | { type: 'TRIANGULATE'; payload: { vertices: { x: number; y: number }[] }; id: string }
  | { type: 'SIMPLIFY'; payload: { points: { x: number; y: number }[]; tolerance: number }; id: string }
  | { type: 'BOUNDING_BOX'; payload: { vertices: { x: number; y: number; z?: number }[] }; id: string }
  | { type: 'CENTROID'; payload: { vertices: { x: number; y: number; z?: number }[] }; id: string }
  | { type: 'BUFFER_GEOMETRY'; payload: { positions: number[]; normals?: number[]; uvs?: number[]; indices?: number[] }; id: string };

export type GeometryResponse =
  | { type: 'TRIANGULATE_RESULT'; payload: number[]; id: string }
  | { type: 'SIMPLIFY_RESULT'; payload: { x: number; y: number }[]; id: string }
  | { type: 'BOUNDING_BOX_RESULT'; payload: { minX: number; minY: number; maxX: number; maxY: number; minZ?: number; maxZ?: number }; id: string }
  | { type: 'CENTROID_RESULT'; payload: { x: number; y: number; z: number }; id: string }
  | { type: 'BUFFER_GEOMETRY_RESULT'; payload: { position: number[]; normal?: number[]; uv?: number[]; index?: number[] }; id: string }
  | { type: 'GEOMETRY_ERROR'; payload: null; id: string; error: string };

// ============================================
// Spatial Query Worker Types
// ============================================

export type SpatialQueryMessage =
  | { type: 'BUILD_INDEX'; payload: { bounds: { minX: number; minY: number; maxX: number; maxY: number }; items: { id: string; x: number; y: number; data: any }[] }; id: string }
  | { type: 'POINT_IN_POLYGON'; payload: { point: { x: number; y: number }; polygon: { x: number; y: number }[] }; id: string }
  | { type: 'INTERSECTS'; payload: { polygon: { x: number; y: number }[]; features: { id: string; geometry: { x: number; y: number }[] }[] }; id: string }
  | { type: 'WITHIN_DISTANCE'; payload: { geometry: { x: number; y: number }[]; features: { id: string; geometry: { x: number; y: number }[] }[]; distance: number }; id: string }
  | { type: 'BBOX_QUERY'; payload: { bbox: { minX: number; minY: number; maxX: number; maxY: number }; features: { id: string; geometry: { type: string; coordinates: number[] } }[] }; id: string }
  | { type: 'NEAREST_NEIGHBOR'; payload: { x: number; y: number; features: { id: string; geometry: { type: string; coordinates: number[] } }[]; maxDistance?: number }; id: string };

export type SpatialQueryResponse =
  | { type: 'BUILD_INDEX_RESULT'; payload: { count: number }; id: string }
  | { type: 'POINT_IN_POLYGON_RESULT'; payload: boolean; id: string }
  | { type: 'INTERSECTS_RESULT'; payload: any[]; id: string }
  | { type: 'WITHIN_DISTANCE_RESULT'; payload: any[]; id: string }
  | { type: 'BBOX_QUERY_RESULT'; payload: any[]; id: string }
  | { type: 'NEAREST_NEIGHBOR_RESULT'; payload: any | null; id: string }
  | { type: 'SPATIAL_ERROR'; payload: null; id: string; error: string };

// ============================================
// Data Processing Worker Types
// ============================================

export interface ParseGeoJSONRequest {
  json: string;
}

export interface ParseCSVRequest {
  csv: string;
  options?: { delimiter?: string; hasHeader?: boolean };
}

export interface FilterFeaturesRequest {
  features: any[];
  filter: { property: string; operator: string; value: any }[];
}

export interface AggregateFeaturesRequest {
  features: any[];
  groupBy: string;
  aggregations: { property: string; operation: string }[];
}

export interface TransformCoordinatesRequest {
  features: any[];
  transform: (coord: { x: number; y: number; z?: number }) => { x: number; y: number; z?: number };
}

export interface ConvertCRSRequest {
  features: any[];
  fromCRS: string;
  toCRS: string;
}

export type DataProcessingMessage =
  | { type: 'PARSE_GEOJSON'; payload: ParseGeoJSONRequest; id: string }
  | { type: 'PARSE_CSV'; payload: ParseCSVRequest; id: string }
  | { type: 'FILTER_FEATURES'; payload: FilterFeaturesRequest; id: string }
  | { type: 'AGGREGATE'; payload: AggregateFeaturesRequest; id: string }
  | { type: 'TRANSFORM'; payload: TransformCoordinatesRequest; id: string }
  | { type: 'CONVERT_CRS'; payload: ConvertCRSRequest; id: string };

export type DataProcessingResponse =
  | { type: 'PARSE_GEOJSON_RESULT'; payload: ParsedGeoJSON; id: string }
  | { type: 'PARSE_CSV_RESULT'; payload: any[]; id: string }
  | { type: 'FILTER_FEATURES_RESULT'; payload: any[]; id: string }
  | { type: 'AGGREGATE_RESULT'; payload: any[]; id: string }
  | { type: 'TRANSFORM_RESULT'; payload: any[]; id: string }
  | { type: 'CONVERT_CRS_RESULT'; payload: any[]; id: string }
  | { type: 'DATA_PROCESSING_ERROR'; payload: null; id: string; error: string };

// ============================================
// Worker Factory Helper
// ============================================

export function createWorker<TMessage extends WorkerMessage, TResponse extends WorkerResponse>(
  workerUrl: string,
  onMessage: (response: TResponse) => void,
  onError?: (error: Error) => void
) {
  const worker = new Worker(new URL(workerUrl, import.meta.url), { type: 'module' });
  
  worker.onmessage = (event: MessageEvent<TResponse>) => {
    onMessage(event.data);
  };
  
  worker.onerror = (error) => {
    onError?.(error);
  };
  
  const postMessage = (message: TMessage) => {
    worker.postMessage(message);
  };
  
  const terminate = () => {
    worker.terminate();
  };
  
  return { postMessage, terminate, worker };
}

// Type-safe worker message sender
export function createMessageSender<TMessage extends WorkerMessage, TResponse extends WorkerResponse>(
  worker: Worker
) {
  const pending = new Map<string, (response: TResponse) => void>();
  
  worker.onmessage = (event: MessageEvent<TResponse>) => {
    const { id } = event.data;
    const resolver = pending.get(id);
    if (resolver) {
      resolver(event.data);
      pending.delete(id);
    }
  };
  
  return {
    send: (message: TMessage): Promise<TResponse> => {
      return new Promise((resolve, reject) => {
        const id = message.id;
        pending.set(id, resolve);
        worker.postMessage(message);
        setTimeout(() => {
          if (pending.has(id)) {
            pending.delete(id);
            reject(new Error('Worker timeout'));
          }
        }, 30000);
      });
    },
  };
}