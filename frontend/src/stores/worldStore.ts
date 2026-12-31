import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type {
  CameraState,
  ViewportState,
  Layer,
  LayerStyle,
  VisualizationMode,
  Coordinate,
  BoundingBox,
  Project,
  Annotation,
  Measurement,
  UserPreferences,
  LocationResult,
  BuildingData,
  TerrainTile,
  GeoJSON,
} from '../types';

interface WorldState {
  // Camera & Viewport
  camera: CameraState;
  viewport: ViewportState;
  setCamera: (camera: Partial<CameraState>) => void;
  setViewport: (viewport: Partial<ViewportState>) => void;
  resetCamera: () => void;

  // Layers
  layers: Layer[];
  activeLayerId: string | null;
  addLayer: (layer: Layer) => void;
  removeLayer: (layerId: string) => void;
  updateLayer: (layerId: string, updates: Partial<Layer>) => void;
  reorderLayers: (layerIds: string[]) => void;
  setActiveLayer: (layerId: string | null) => void;
  toggleLayerVisibility: (layerId: string) => void;
  updateLayerStyle: (layerId: string, style: Partial<LayerStyle>) => void;

  // Visualization
  visualizationMode: VisualizationMode;
  setVisualizationMode: (mode: VisualizationMode) => void;
  terrainExaggeration: number;
  setTerrainExaggeration: (value: number) => void;

  // Terrain & Buildings (cached data)
  terrainCache: Map<string, TerrainTile>;
  buildingCache: Map<string, BuildingData[]>;
  setTerrainTile: (key: string, tile: TerrainTile) => void;
  getTerrainTile: (key: string) => TerrainTile | undefined;
  setBuildingData: (key: string, buildings: BuildingData[]) => void;
  getBuildingData: (key: string) => BuildingData[] | undefined;
  clearCaches: () => void;

  // Selection & Interaction
  selectedFeature: GeoJSON.Feature | null;
  hoveredFeature: GeoJSON.Feature | null;
  setSelectedFeature: (feature: GeoJSON.Feature | null) => void;
  setHoveredFeature: (feature: GeoJSON.Feature | null) => void;

  // Cursor position & elevation
  hoveredCoordinate: Coordinate | null;
  hoveredElevation: number | null;
  setHoveredCoordinate: (coord: Coordinate | null, elevation?: number | null) => void;

  // Annotations
  annotations: Annotation[];
  addAnnotation: (annotation: Annotation) => void;
  updateAnnotation: (id: string, updates: Partial<Annotation>) => void;
  removeAnnotation: (id: string) => void;
  clearAnnotations: () => void;

  // Measurements
  measurements: Measurement[];
  addMeasurement: (measurement: Measurement) => void;
  updateMeasurement: (id: string, updates: Partial<Measurement>) => void;
  removeMeasurement: (id: string) => void;
  clearMeasurements: () => void;

  // Location Search
  searchResults: LocationResult[];
  recentLocations: LocationResult[];
  savedLocations: LocationResult[];
  setSearchResults: (results: LocationResult[]) => void;
  addRecentLocation: (location: LocationResult) => void;
  addSavedLocation: (location: LocationResult) => void;
  removeSavedLocation: (id: string) => void;

  // Projects
  currentProject: Project | null;
  projects: Project[];
  setCurrentProject: (project: Project | null) => void;
  addProject: (project: Project) => void;
  updateProject: (id: string, updates: Partial<Project>) => void;
  removeProject: (id: string) => void;

  // UI State
  isFullscreen: boolean;
  setFullscreen: (fullscreen: boolean) => void;
  sidebarWidth: number;
  setSidebarWidth: (width: number) => void;
  rightPanelWidth: number;
  setRightPanelWidth: (width: number) => void;
  bottomPanelHeight: number;
  setBottomPanelHeight: (height: number) => void;

  // Preferences
  preferences: UserPreferences;
  updatePreferences: (prefs: Partial<UserPreferences>) => void;

  // Loading States
  loading: Record<string, boolean>;
  setLoading: (key: string, loading: boolean) => void;

  // Errors
  errors: Record<string, string>;
  setError: (key: string, error: string | null) => void;

  // Time of day
  timeOfDay: number;
  setTimeOfDay: (t: number) => void;
  cycleSpeed: number;
  setCycleSpeed: (s: number) => void;
  cyclePlaying: boolean;
  setCyclePlaying: (p: boolean) => void;
}

const DEFAULT_CAMERA: CameraState = {
  position: [0, 100000, 0],
  target: [0, 0, 0],
  zoom: 1,
  bearing: 0,
  pitch: -90,
};

const DEFAULT_VIEWPORT: ViewportState = {
  center: { longitude: 18.4131, latitude: 43.8563 }, // Sarajevo, BiH
  zoom: 4,
  bearing: 0,
  pitch: 0,
};

const DEFAULT_PREFERENCES: UserPreferences = {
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

export const useWorldStore = create<WorldState>()(
  subscribeWithSelector((set, get) => ({
    // Camera & Viewport
    camera: DEFAULT_CAMERA,
    viewport: DEFAULT_VIEWPORT,
    setCamera: (camera) => set((state) => ({ camera: { ...state.camera, ...camera } })),
    setViewport: (viewport) => set((state) => ({ viewport: { ...state.viewport, ...viewport } })),
    resetCamera: () => set({ camera: DEFAULT_CAMERA, viewport: DEFAULT_VIEWPORT }),

    // Layers
    layers: [],
    activeLayerId: null,
    addLayer: (layer) => set((state) => ({
      layers: [...state.layers, { ...layer, order: state.layers.length }],
    })),
    removeLayer: (layerId) => set((state) => ({
      layers: state.layers.filter((l) => l.id !== layerId),
      activeLayerId: state.activeLayerId === layerId ? null : state.activeLayerId,
    })),
    updateLayer: (layerId, updates) => set((state) => ({
      layers: state.layers.map((l) => (l.id === layerId ? { ...l, ...updates } : l)),
    })),
    reorderLayers: (layerIds) => set((state) => ({
      layers: layerIds.map((id, index) => {
        const layer = state.layers.find((l) => l.id === id);
        return layer ? { ...layer, order: index } : null;
      }).filter(Boolean) as Layer[],
    })),
    setActiveLayer: (layerId) => set({ activeLayerId: layerId }),
    toggleLayerVisibility: (layerId) => set((state) => ({
      layers: state.layers.map((l) =>
        l.id === layerId ? { ...l, style: { ...l.style, visible: !l.style.visible } } : l
      ),
    })),
    updateLayerStyle: (layerId, style) => set((state) => ({
      layers: state.layers.map((l) =>
        l.id === layerId ? { ...l, style: { ...l.style, ...style } } : l
      ),
    })),

    // Visualization
    visualizationMode: 'terrain',
    setVisualizationMode: (mode) => set({ visualizationMode: mode }),
    terrainExaggeration: 1.0,
    setTerrainExaggeration: (value) => set({ terrainExaggeration: Math.max(0.1, Math.min(10, value)) }),

    // Caches
    terrainCache: new Map(),
    buildingCache: new Map(),
    setTerrainTile: (key, tile) => set((state) => {
      const cache = new Map(state.terrainCache);
      cache.set(key, tile);
      if (cache.size > 200) {
        const firstKey = cache.keys().next().value;
        if (firstKey) cache.delete(firstKey);
      }
      return { terrainCache: cache };
    }),
    getTerrainTile: (key) => get().terrainCache.get(key),
    setBuildingData: (key, buildings) => set((state) => {
      const cache = new Map(state.buildingCache);
      cache.set(key, buildings);
      if (cache.size > 100) {
        const firstKey = cache.keys().next().value;
        if (firstKey) cache.delete(firstKey);
      }
      return { buildingCache: cache };
    }),
    getBuildingData: (key) => get().buildingCache.get(key),
    clearCaches: () => set({ terrainCache: new Map(), buildingCache: new Map() }),

    // Selection
    selectedFeature: null,
    hoveredFeature: null,
    setSelectedFeature: (feature) => set({ selectedFeature: feature }),
    setHoveredFeature: (feature) => set({ hoveredFeature: feature }),

    // Cursor position & elevation
    hoveredCoordinate: null,
    hoveredElevation: null,
    setHoveredCoordinate: (coord, elevation = null) => set({ 
      hoveredCoordinate: coord, 
      hoveredElevation: elevation 
    }),

    // Annotations
    annotations: [],
    addAnnotation: (annotation) => set((state) => ({
      annotations: [...state.annotations, annotation],
    })),
    updateAnnotation: (id, updates) => set((state) => ({
      annotations: state.annotations.map((a) =>
        a.id === id ? { ...a, ...updates, updatedAt: new Date().toISOString() } : a
      ),
    })),
    removeAnnotation: (id) => set((state) => ({
      annotations: state.annotations.filter((a) => a.id !== id),
    })),
    clearAnnotations: () => set({ annotations: [] }),

    // Measurements
    measurements: [],
    addMeasurement: (measurement) => set((state) => ({
      measurements: [...state.measurements, measurement],
    })),
    updateMeasurement: (id, updates) => set((state) => ({
      measurements: state.measurements.map((m) =>
        m.id === id ? { ...m, ...updates } : m
      ),
    })),
    removeMeasurement: (id) => set((state) => ({
      measurements: state.measurements.filter((m) => m.id !== id),
    })),
    clearMeasurements: () => set({ measurements: [] }),

    // Location Search
    searchResults: [],
    recentLocations: [],
    savedLocations: [],
    setSearchResults: (results) => set({ searchResults: results }),
    addRecentLocation: (location) => set((state) => {
      const filtered = state.recentLocations.filter((l) => l.id !== location.id);
      return { recentLocations: [location, ...filtered].slice(0, 20) };
    }),
    addSavedLocation: (location) => set((state) => ({
      savedLocations: [...state.savedLocations, location],
    })),
    removeSavedLocation: (id) => set((state) => ({
      savedLocations: state.savedLocations.filter((l) => l.id !== id),
    })),

    // Projects
    currentProject: null,
    projects: [],
    setCurrentProject: (project) => set({ currentProject: project }),
    addProject: (project) => set((state) => ({ projects: [...state.projects, project] })),
    updateProject: (id, updates) => set((state) => ({
      projects: state.projects.map((p) => (p.id === id ? { ...p, ...updates } : p)),
      currentProject: state.currentProject?.id === id ? { ...state.currentProject, ...updates } : state.currentProject,
    })),
    removeProject: (id) => set((state) => ({
      projects: state.projects.filter((p) => p.id !== id),
      currentProject: state.currentProject?.id === id ? null : state.currentProject,
    })),

    // UI State
    isFullscreen: false,
    setFullscreen: (fullscreen) => set({ isFullscreen: fullscreen }),
    sidebarWidth: 320,
    setSidebarWidth: (width) => set({ sidebarWidth: Math.max(240, Math.min(480, width)) }),
    rightPanelWidth: 320,
    setRightPanelWidth: (width) => set({ rightPanelWidth: Math.max(240, Math.min(480, width)) }),
    bottomPanelHeight: 160,
    setBottomPanelHeight: (height) => set({ bottomPanelHeight: Math.max(80, Math.min(400, height)) }),

    // Preferences
    preferences: DEFAULT_PREFERENCES,
    updatePreferences: (prefs) => set((state) => ({
      preferences: { ...state.preferences, ...prefs },
    })),

    // Loading
    loading: {},
    setLoading: (key, loading) => set((state) => ({
      loading: { ...state.loading, [key]: loading },
    })),

    // Errors
    errors: {},
    setError: (key, error) => set((state) => {
      const errors = { ...state.errors };
      if (error) errors[key] = error;
      else delete errors[key];
      return { errors };
    }),

    // Time of Day
    timeOfDay: 0.3,
    setTimeOfDay: (t) => set({ timeOfDay: Math.max(0, Math.min(1, t)) }),
    cycleSpeed: 0.00001,
    setCycleSpeed: (s) => set({ cycleSpeed: Math.max(0, Math.min(0.01, s)) }),
    cyclePlaying: false,
    setCyclePlaying: (p) => set({ cyclePlaying: p }),
  }))
);