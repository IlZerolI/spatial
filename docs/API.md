# SPATIAL API Reference

## Core Exports

```typescript
// Main entry points
import { WorldCanvas } from '@components/world';
import { useWorldStore } from '@stores/worldStore';
import { useProjectStore } from '@stores/projectStore';
import { useHistoryStore } from '@stores/historyStore';
```

## World Store API

### State

```typescript
interface WorldState {
  // Camera & Viewport
  camera: CameraState;
  viewport: ViewportState;
  
  // Layers
  layers: Layer[];
  activeLayerId: string | null;
  
  // Visualization
  visualizationMode: VisualizationMode;
  terrainExaggeration: number;
  
  // Caches
  terrainCache: Map<string, TerrainTile>;
  buildingCache: Map<string, BuildingData[]>;
  
  // Selection
  selectedFeature: GeoJSON.Feature | null;
  hoveredFeature: GeoJSON.Feature | null;
  
  // Annotations & Measurements
  annotations: Annotation[];
  measurements: Measurement[];
  
  // Projects
  currentProject: Project | null;
  projects: Project[];
  
  // UI
  isFullscreen: boolean;
  sidebarWidth: number;
  rightPanelWidth: number;
  bottomPanelHeight: number;
  
  // Preferences
  preferences: UserPreferences;
}
```

### Actions

#### Camera & Viewport

```typescript
setCamera: (camera: Partial<CameraState>) => void;
setViewport: (viewport: Partial<ViewportState>) => void;
resetCamera: () => void;
```

#### Layers

```typescript
addLayer: (layer: Layer) => void;
removeLayer: (layerId: string) => void;
updateLayer: (layerId: string, updates: Partial<Layer>) => void;
reorderLayers: (layerIds: string[]) => void;
setActiveLayer: (layerId: string | null) => void;
toggleLayerVisibility: (layerId: string) => void;
updateLayerStyle: (layerId: string, style: Partial<LayerStyle>) => void;
```

#### Visualization

```typescript
setVisualizationMode: (mode: VisualizationMode) => void;
setTerrainExaggeration: (value: number) => void;
```

#### Terrain & Buildings

```typescript
setTerrainTile: (key: string, tile: TerrainTile) => void;
getTerrainTile: (key: string) => TerrainTile | undefined;
setBuildingData: (key: string, buildings: BuildingData[]) => void;
getBuildingData: (key: string) => BuildingData[] | undefined;
clearCaches: () => void;
```

#### Selection

```typescript
setSelectedFeature: (feature: GeoJSON.Feature | null) => void;
setHoveredFeature: (feature: GeoJSON.Feature | null) => void;
setHoveredCoordinate: (coord: Coordinate | null, elevation?: number | null) => void;
```

#### Annotations

```typescript
addAnnotation: (annotation: Annotation) => void;
updateAnnotation: (id: string, updates: Partial<Annotation>) => void;
removeAnnotation: (id: string) => void;
clearAnnotations: () => void;
```

#### Measurements

```typescript
addMeasurement: (measurement: Measurement) => void;
updateMeasurement: (id: string, updates: Partial<Measurement>) => void;
removeMeasurement: (id: string) => void;
clearMeasurements: () => void;
```

#### Projects

```typescript
setCurrentProject: (project: Project | null) => void;
addProject: (project: Project) => void;
updateProject: (id: string, updates: Partial<Project>) => void;
removeProject: (id: string) => void;
```

#### UI State

```typescript
setFullscreen: (fullscreen: boolean) => void;
setSidebarWidth: (width: number) => void;
setRightPanelWidth: (width: number) => void;
setBottomPanelHeight: (height: number) => void;
```

#### Preferences

```typescript
updatePreferences: (prefs: Partial<UserPreferences>) => void;
```

#### Time of Day

```typescript
setTimeOfDay: (t: number) => void;
setCycleSpeed: (s: number) => void;
setCyclePlaying: (p: boolean) => void;
```

## Project Store API

### State

```typescript
interface ProjectStoreState {
  currentProject: Project | null;
  projects: Project[];
  isDirty: boolean;
  lastSaved: number | null;
  autoSaveInterval: number;
  isLoading: boolean;
  error: string | null;
}
```

### Actions

```typescript
createProject: (name: string, description?: string) => Project;
loadProject: (projectId: string) => Promise<void>;
saveProject: (projectId?: string) => Promise<void>;
saveProjectAs: (name: string, description?: string) => Promise<Project>;
deleteProject: (projectId: string) => Promise<void>;
duplicateProject: (projectId: string) => Promise<Project>;
exportProject: (projectId: string) => Promise<string>;
importProject: (jsonData: string) => Promise<Project>;

syncFromWorldStore: () => void;
applyToWorldStore: (project: Project) => void;

startAutoSave: () => void;
stopAutoSave: () => void;
markDirty: () => void;

saveToLocalStorage: () => void;
loadFromLocalStorage: () => void;

saveToIndexedDB: (project: Project) => Promise<void>;
loadFromIndexedDB: (projectId: string) => Promise<Project | null>;
deleteFromIndexedDB: (projectId: string) => Promise<void>;
```

## History Store API

### State

```typescript
interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  maxHistorySize: number;
}
```

### Actions

```typescript
pushLayerAdd: (layer: Layer) => void;
pushLayerUpdate: (layerId: string, oldLayer: Layer, newLayer: Layer) => void;
pushLayerDelete: (layer: Layer) => void;
pushLayerReorder: (oldOrder: string[], newOrder: string[]) => void;
pushLayerStyleUpdate: (layerId: string, oldStyle: any, newStyle: any) => void;

pushAnnotationAdd: (annotation: Annotation) => void;
pushAnnotationUpdate: (annotationId: string, oldAnnotation: Annotation, newAnnotation: Annotation) => void;
pushAnnotationDelete: (annotation: Annotation) => void;

pushMeasurementAdd: (measurement: Measurement) => void;
pushMeasurementUpdate: (measurementId: string, oldMeasurement: Measurement, newMeasurement: Measurement) => void;
pushMeasurementDelete: (measurement: Measurement) => void;

pushCameraUpdate: (oldCamera: CameraState, newCamera: CameraState) => void;
pushViewportUpdate: (oldViewport: ViewportState, newViewport: ViewportState) => void;
pushProjectUpdate: (oldProject: any, newProject: any) => void;

undo: () => HistoryEntry | null;
redo: () => HistoryEntry | null;
canUndo: () => boolean;
canRedo: () => boolean;
clearHistory: () => void;
setMaxHistorySize: (size: number) => void;
```

## Theme Store API

### State

```typescript
interface ThemeState {
  theme: 'dark' | 'light' | 'system' | 'custom';
  resolvedTheme: 'dark' | 'light';
}
```

### Actions

```typescript
setTheme: (theme: Theme) => void;
```

## World Components API

### WorldCanvas

```typescript
interface WorldCanvasProps {
  // Uses worldStore internally
}
```

### TerrainAdvanced

```typescript
interface TerrainAdvancedProps {
  // Reads from worldStore:
  // - terrainExaggeration
  // - preferences.quality
  // - visualizationMode
}
```

### BuildingsAdvanced

```typescript
interface BuildingsAdvancedProps {
  // Reads from worldStore:
  // - layers (buildings layer)
  // - preferences.quality
}
```

### PointCloud

```typescript
interface PointCloudProps {
  url?: string;
  data?: Float32Array;
  maxPoints?: number;           // default: 1,000,000
  pointSize?: number;           // default: 1
  colorMode?: 'rgb' | 'classification' | 'intensity' | 'height' | 'rgb+intensity';
  classificationColors?: Map<number, THREE.Color>;
  showGround?: boolean;         // default: true
  showVegetation?: boolean;     // default: true
  showBuildings?: boolean;      // default: true
  showWater?: boolean;          // default: true
}
```

### MeasurementTools

```typescript
// No props - listens for custom events:
// - spatial:startMeasurement { type: 'distance' | 'area' | 'profile' }
// - spatial:cancelMeasurement
```

### AnnotationTools

```typescript
// No props - listens for custom events:
// - spatial:startAnnotation { type: 'point' | 'line' | 'polygon' | 'text' }
// - spatial:cancelAnnotation
```

### CrossSectionControls

```typescript
const CrossSectionControls = {
  enable: (start: THREE.Vector3, end: THREE.Vector3) => void;
  disable: () => void;
  isEnabled: () => boolean;
};
```

## UI Components API

### CommandPalette

```typescript
// No props - activated via Cmd+K
// Provides 50+ commands across categories:
// View, Terrain, Quality, Project, History, Layers, Tools, Navigation, Display, Settings
```

### PerformanceMonitor

```typescript
// No props - shows in bottom-right corner
// Displays: FPS, frame time, draw calls, triangles, memory
```

### ThemeCustomizer

```typescript
// No props - reads/writes themeStore
// Features: 8 presets, custom color editor, import/export
```

### Button

```typescript
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
}
```

### Panel

```typescript
interface PanelProps {
  children?: React.ReactNode;
  className?: string;
}

interface CollapsibleSectionProps {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  icon?: React.ReactNode;
}

interface ToolbarProps {
  children: React.ReactNode;
  className?: string;
}

interface StatusBarProps {
  children: React.ReactNode;
}
```

### LayerList

```typescript
// No props - reads/writes worldStore
// Features: drag-drop reordering, visibility toggle, style editing
```

### TimeOfDayControl

```typescript
// No props - reads/writes worldStore (timeOfDay, cycleSpeed, cyclePlaying)
```

### MiniMap

```typescript
interface MiniMapProps {
  size?: number;      // default: 200
  zoom?: number;      // default: 4
}
```

## Utility Functions API

### Coordinate Utilities

```typescript
// @utils/coordinate
lonLatToMercator(lon: number, lat: number): { x: number; y: number };
mercatorToLonLat(x: number, y: number): { lon: number; lat: number };
haversineDistance(c1: Coordinate, c2: Coordinate): number;
calculateBearing(c1: Coordinate, c2: Coordinate): number;
destinationPoint(coord: Coordinate, bearing: number, distance: number): Coordinate;
formatDMS(coord: number, isLat: boolean): string;
formatDD(coord: number): string;
parseDMS(dms: string): number;
pointInBBox(point: Coordinate, bbox: BoundingBox): boolean;
expandBBox(bbox: BoundingBox, factor: number): BoundingBox;
coordsToBBox(coords: Coordinate[]): BoundingBox;
```

### Geometry Utilities

```typescript
// @utils/geometry
coordinateToVector3(coord: Coordinate, scale?: number): THREE.Vector3;
vector3ToCoordinate(vec: THREE.Vector3, scale?: number): Coordinate;
calculateCentroid(coords: Coordinate[]): Coordinate;
triangulatePolygon(vertices: THREE.Vector2[], holeIndices?: number[]): number[];
computeBoundingBox(objects: THREE.Object3D[]): THREE.Box3;
isInFrustum(object: THREE.Object3D, camera: THREE.Camera): boolean;
createPlaneFromCoordinates(coords: Coordinate[], elevation?: number): THREE.BufferGeometry;
polygonArea(coords: Coordinate[]): number;
simplifyPolyline(coords: Coordinate[], tolerance?: number): Coordinate[];
```

### Color Utilities

```typescript
// @utils/color
parseHexColor(hex: string): THREE.Color;
colorToHex(color: THREE.Color): string;
rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number };
hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number };
generatePalette(baseColor: string, count?: number): string[];
generateSequentialScale(start: string, end: string, steps: number): string[];
generateDivergingScale(neg: string, neutral: string, pos: string, steps: number): string[];
interpolateColor(c1: string, c2: string, t: number): string;
getContrastColor(bgColor: string): string;
getElevationColor(elevation: number, ramp?: ElevationColorRamp): string;
```

### Format Utilities

```typescript
// @utils/format
formatNumber(num: number, opts?: { precision?: number; compact?: boolean }): string;
formatDistance(meters: number, system?: 'metric' | 'imperial'): string;
formatArea(sqm: number, system?: 'metric' | 'imperial'): string;
formatElevation(meters: number, system?: 'metric' | 'imperial'): string;
formatCoordinate(coord: number, isLat: boolean, format?: 'decimal' | 'dms' | 'ddm'): string;
formatFileSize(bytes: number): string;
formatDuration(ms: number): string;
formatDateTime(date: Date | string, opts?: Intl.DateTimeFormatOptions): string;
formatRelativeTime(date: Date | string): string;
truncate(str: string, maxLength: number): string;
capitalize(str: string): string;
camelToTitle(str: string): string;
generateId(prefix?: string): string;
```

### Storage Utilities

```typescript
// @utils/storage
class LocalStorage { set, get, remove, clear, keys, size };
class IndexedDBStore { init, put, get, getAll, delete, clear, close };
class TTLCache { set, get, has, delete, clear, cleanup, size };
class LRUCache { get, set, has, delete, clear, size, keys, values };

// Singletons
localStorageStore: LocalStorage;
indexedDBStore: IndexedDBStore;
tileCache: LRUCache<string, any>;
projectCache: TTLCache<any>;
```

### WebGL Utilities

```typescript
// @utils/webgl
getWebGLCapabilities(gl): { maxTextureSize, maxVertexUniforms, ... };
createOptimizedTexture(image, options): Promise<THREE.Texture>;
loadTexture(url, options): Promise<THREE.Texture>;
createRenderTarget(width, height, options): THREE.WebGLRenderTarget;
createDepthTarget(width, height): THREE.WebGLRenderTarget;
disposeObject(object: THREE.Object3D): void;
createInstancedMesh(geometry, material, count, attributes): THREE.InstancedMesh;
updateInstancedMatrices(mesh, matrices, start): void;
cullInstancedMesh(mesh, camera, spheres): number[];
optimizeGeometry(geometry): void;
createLODLevels(baseGeometry, levels, reductionFactor): THREE.BufferGeometry[];
```

## Hooks API

```typescript
// @hooks
useDebounce<T>(value: T, delay: number): T;
useDebouncedCallback<T>(callback: T, delay: number): T;
useLocalStorage<T>(key: string, initialValue: T): [T, (value: T | (prev: T) => T) => void];
useMediaQuery(query: string): boolean;
useResizeObserver<T>(callback?): [RefObject<T>, { width, height }];
useIntersectionObserver(options): [RefObject<HTMLElement>, boolean];
useKeyboardShortcut(shortcuts: Shortcut[]): void;
useFrameThrottle(callback, fps): void;
useWorker<TInput, TOutput>(workerUrl, options): { postMessage, terminate, isReady, error };
usePerformanceMonitor(enabled): PerformanceMetrics;
useThreePerformance(gl): { renderCalls, triangles };
useAsyncTask<T, TArgs>(task, options): { data, error, isLoading, isSuccess, isError, execute, cancel, reset };
```

## Types Reference

```typescript
// @types
interface Coordinate { longitude: number; latitude: number; altitude?: number; }
interface BoundingBox { minLon: number; minLat: number; maxLon: number; maxLat: number; }
interface CameraState { position: [number, number, number]; target: [number, number, number]; zoom: number; bearing: number; pitch: number; }
interface ViewportState { center: Coordinate; zoom: number; bearing: number; pitch: number; }
type LayerType = 'terrain' | 'buildings' | 'roads' | ...;
interface LayerStyle { visible: boolean; opacity: number; color?: string; ...; }
interface Layer { id: string; name: string; type: LayerType; style: LayerStyle; source: DataSource; metadata: LayerMetadata; order: number; enabled: boolean; }
interface DataSource { id: string; name: string; provider: string; url?: string; license: string; attribution: string; coverage: BoundingBox; resolution?: string; retrievalDate: string; limitations: string[]; }
interface LayerMetadata { featureCount: number; geometryTypes: GeometryType[]; properties: Record<string, PropertyInfo>; bbox: BoundingBox; crs: string; }
type VisualizationMode = 'satellite' | 'terrain' | 'building' | 'data' | 'analysis' | 'wireframe' | 'custom';
interface Project { id: string; name: string; description: string; createdAt: string; updatedAt: string; cameraState: CameraState; viewportState: ViewportState; layers: Layer[]; annotations: Annotation[]; measurements: Measurement[]; metadata: ProjectMetadata; }
interface Annotation { id: string; type: 'point' | 'line' | 'polygon' | 'text'; geometry: GeoJSON.Geometry; properties: AnnotationProperties; style: AnnotationStyle; createdAt: string; updatedAt: string; }
interface Measurement { id: string; type: 'distance' | 'area' | 'elevation' | 'profile' | 'angle'; geometry: GeoJSON.Geometry; results: MeasurementResults; style: MeasurementStyle; createdAt: string; }
interface UserPreferences { units: 'metric' | 'imperial'; coordinateFormat: 'decimal' | 'dms' | 'utm' | 'mgrs'; theme: 'dark' | 'light' | 'system' | 'custom'; language: string; terrainExaggeration: number; showCoordinates: boolean; showScale: boolean; showCompass: boolean; cameraInertia: boolean; quality: 'low' | 'medium' | 'high' | 'ultra'; }
```

## Event System

```typescript
// Custom events for tool activation
window.dispatchEvent(new CustomEvent('spatial:startMeasurement', { detail: { type: 'distance' } }));
window.dispatchEvent(new CustomEvent('spatial:cancelMeasurement'));
window.dispatchEvent(new CustomEvent('spatial:startAnnotation', { detail: { type: 'point' } }));
window.dispatchEvent(new CustomEvent('spatial:cancelAnnotation'));
```

## CSS Variables

```css
:root {
  --color-bg: #0a0e14;
  --color-bg-secondary: #111820;
  --color-bg-tertiary: #1a2330;
  --color-panel: #141d29;
  --color-panel-hover: #1a2534;
  --color-border: #243042;
  --color-border-light: #2e3d52;
  --color-text: #e8eaed;
  --color-text-secondary: #9aa4b2;
  --color-text-muted: #6b7280;
  --color-accent: #06b6d4;
  --color-accent-hover: #0891b2;
  --color-accent-dim: #155e6e;
  --color-success: #22c55e;
  --color-warning: #f59e0b;
  --color-error: #ef4444;
  --color-highlight: #f472b6;
}
```