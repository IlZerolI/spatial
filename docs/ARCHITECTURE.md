# SPATIAL Architecture Guide

## Overview

SPATIAL is a modular, high-performance 3D geospatial platform built with modern web technologies. This document describes the architectural decisions, patterns, and conventions used throughout the codebase.

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Browser Environment                     │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   React UI  │  │  Three.js   │  │    Web Workers      │  │
│  │  (Main)     │◄─┤  (Canvas)   │  │  (Background)       │  │
│  └──────┬──────┘  └──────┬──────┘  └──────────┬──────────┘  │
│         │                │                     │             │
│         ▼                ▼                     ▼             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              Zustand State Stores                    │    │
│  │  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────────┐   │    │
│  │  │ World  │ │Project │ │History │ │   Theme    │   │    │
│  │  └────────┘ └────────┘ └────────┘ └────────────┘   │    │
│  └─────────────────────────────────────────────────────┘    │
│                           │                                  │
│                           ▼                                  │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              Persistence Layer                       │    │
│  │  ┌────────────┐ ┌────────────┐ ┌────────────────┐  │    │
│  │  │LocalStorage│ │ IndexedDB  │ │  ServiceWorker │  │    │
│  │  └────────────┘ └────────────┘ └────────────────┘  │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

## Core Technologies

| Layer | Technology | Version | Purpose |
|-------|------------|---------|---------|
| UI Framework | React | 18.2 | Component rendering |
| 3D Engine | Three.js | r162 | WebGL rendering |
| React-Three | R3F + Drei | 8.15 / 9.100 | React integration |
| State | Zustand | 4.5 | Global state management |
| Server State | TanStack Query | 5.x | API caching |
| Styling | Tailwind CSS | 3.4 | Utility-first CSS |
| Language | TypeScript | 5.3 | Type safety |
| Build | Vite | 5.x | Fast bundling |
| Testing | Vitest + Playwright | 1.x / 1.4x | Unit + E2E tests |

## State Management

### Store Architecture

SPATIAL uses **Zustand** with a domain-driven store separation:

```
src/stores/
├── worldStore.ts      # 3D scene, camera, layers, terrain, buildings
├── projectStore.ts    # Project CRUD, import/export, persistence
├── historyStore.ts    # Undo/redo action history
└── themeStore.ts      # Theme, preferences, UI state
```

### Store Design Principles

1. **Single Responsibility**: Each store manages one domain
2. **Immutability**: All updates create new state objects
3. **Selectors**: Use shallow equality for performance
4. **Actions**: Grouped by domain, prefixed with domain name

```typescript
// worldStore.ts example
interface WorldState {
  // State
  camera: CameraState;
  layers: Layer[];
  terrainCache: Map<string, TerrainTile>;
  
  // Actions (prefixed)
  setCamera: (camera: Partial<CameraState>) => void;
  addLayer: (layer: Layer) => void;
  setTerrainTile: (key: string, tile: TerrainTile) => void;
}
```

### Cross-Store Communication

Stores communicate via **explicit subscriptions** or **getState()** calls:

```typescript
// In projectStore - sync from worldStore
syncFromWorldStore: () => {
  const { camera, viewport, layers } = useWorldStore.getState();
  // Apply to project
}
```

## 3D Rendering Architecture

### Scene Graph

```
Canvas
├── Scene
│   ├── TerrainGroup (TerrainAdvanced)
│   │   ├── Tile[0,0] (Mesh)
│   │   ├── Tile[1,0] (Mesh)
│   │   └── ...
│   ├── BuildingGroup (BuildingsAdvanced)
│   │   ├── LOD0 (InstancedMesh)
│   │   ├── LOD1 (InstancedMesh)
│   │   └── ...
│   ├── PointCloudGroup (PointCloud)
│   ├── AnnotationGroup (AnnotationsLayer)
│   ├── MeasurementGroup (MeasurementsLayer)
│   ├── WaterGroup
│   ├── Atmosphere (Atmosphere)
│   ├── Sky (VolumetricClouds)
│   └── Lighting (Lighting)
└── PostProcessing (EffectComposer)
```

### Rendering Pipeline

1. **Main Render**: Three.js renders scene to render target
2. **Post-Processing**: EffectComposer applies effects
3. **Output**: Final render to screen

### Performance Optimizations

| Technique | Implementation |
|-----------|----------------|
| Frustum Culling | `mesh.frustumCulled = true` on all meshes |
| GPU Instancing | `THREE.InstancedMesh` for buildings/points |
| LOD | 4 geometry levels swapped by distance |
| Tile Caching | LRU cache with 200 tile limit |
| Level Streaming | Load tiles in viewport + margin |
| Web Workers | Offload terrain mesh generation |
| Texture Atlasing | Combine textures where possible |

## Component Architecture

### Component Categories

```
src/components/
├── ui/                 # Generic, reusable components
│   ├── Button.tsx
│   ├── Input.tsx
│   ├── Panel.tsx
│   ├── CommandPalette.tsx
│   ├── PerformanceMonitor.tsx
│   ├── ThemeCustomizer.tsx
│   └── ...
│
├── world/              # Domain-specific 3D components
│   ├── WorldCanvas.tsx
│   ├── TerrainAdvanced.tsx
│   ├── BuildingsAdvanced.tsx
│   ├── PointCloud.tsx
│   ├── MeasurementTools.tsx
│   ├── AnnotationTools.tsx
│   ├── AnnotationsLayer.tsx
│   ├── MeasurementsLayer.tsx
│   └── ...
│
└── index.ts            # Barrel exports
```

### Component Patterns

#### 1. 3D Component Pattern

```typescript
export function TerrainAdvanced() {
  const { scene } = useThree();
  const tilesRef = useRef<Map<string, Tile>>(new Map());
  
  useEffect(() => {
    // Setup
    scene.add(group);
    
    return () => {
      // Cleanup - CRITICAL for memory
      scene.remove(group);
      tilesRef.current.forEach(tile => tile.geometry.dispose());
    };
  }, [scene]);
  
  useFrame(() => {
    // Per-frame logic (tile loading, LOD switching)
  });
  
  return <group ref={groupRef} />;
}
```

#### 2. UI Component Pattern

```typescript
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'md', loading, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={clsx(baseClasses, variantClasses[variant], sizeClasses[size], className)}
        disabled={disabled || loading}
        {...props}
      >
        {loading && <Spinner />}
        {children}
      </button>
    );
  }
);
```

#### 3. Hook-Based Logic Extraction

```typescript
// Custom hook for measurement logic
export function useMeasurement() {
  const { scene, camera, raycaster } = useThree();
  const { addMeasurement } = useWorldStore();
  
  const startMeasurement = useCallback((type) => { ... }, []);
  const finishMeasurement = useCallback(() => { ... }, []);
  
  return { startMeasurement, finishMeasurement };
}
```

## Data Flow

### User Interaction Flow

```
User Click
    │
    ▼
CommandPalette / Toolbar Button
    │
    ▼
Custom Event (spatial:startMeasurement)
    │
    ▼
MeasurementTools Component
    │
    ▼
Raycast → Terrain Intersection
    │
    ▼
Add Point to Temporary Geometry
    │
    ▼
User Completes (Enter/Double-click)
    │
    ▼
Calculate Results (distance/area/profile)
    │
    ▼
Create Measurement Object
    │
    ▼
worldStore.addMeasurement(measurement)
    │
    ▼
MeasurementsLayer Re-renders
    │
    ▼
BottomPanel Updates
```

### Data Persistence Flow

```
Project Save
    │
    ▼
projectStore.syncFromWorldStore()
    │
    ▼
worldStore.getState() → Camera, Viewport, Layers
    │
    ▼
projectStore.saveToIndexedDB()
    │
    ▼
projectStore.saveToLocalStorage()
    │
    ▼
Service Worker caches assets
```

## Web Workers

### Worker Types

```
src/workers/
├── terrainWorker.ts        # Terrain mesh generation
├── geometryWorker.ts       # Triangulation, simplification
├── spatialQueryWorker.ts   # R-tree queries, point-in-polygon
└── dataProcessingWorker.ts # GeoJSON/CSV parsing, filtering
```

### Worker Communication

```typescript
// Main thread
const worker = new Worker(new URL('./terrainWorker.ts', import.meta.url), { type: 'module' });

worker.postMessage({ type: 'GENERATE_TILE', payload: { x, y, z }, id: '123' });

worker.onmessage = (event) => {
  const { type, payload, id, error } = event.data;
  if (type === 'GENERATE_TILE_RESULT') {
    // Use generated tile
  }
};
```

### Transferable Objects

For large data transfers, use transferable objects to avoid copies:

```typescript
worker.postMessage(
  { type: 'GENERATE_MESH', payload: tileData },
  [tileData.data.buffer] // Transfer ownership
);
```

## Testing Strategy

### Test Pyramid

```
         ┌─────────────┐
         │   E2E (10%) │  Playwright - Critical paths
         ├─────────────┤
         │ Integration │  Component interactions
         ├─────────────┤
         │   Unit (80%)│  Vitest - Pure functions, hooks
         └─────────────┘
```

### Unit Testing

```typescript
// src/utils/coordinate.test.ts
describe('Coordinate Utilities', () => {
  describe('haversineDistance', () => {
    it('calculates NYC to LA distance', () => {
      const nyc = { longitude: -74.006, latitude: 40.7128 };
      const la = { longitude: -118.2437, latitude: 34.0522 };
      expect(haversineDistance(nyc, la)).toBeCloseTo(3935750, -3);
    });
  });
});
```

### E2E Testing

```typescript
// e2e/measurement.spec.ts
test('user can measure distance', async ({ page }) => {
  await page.goto('/');
  await page.click('[data-tool="distance"]');
  await page.click('.canvas-container', { position: { x: 100, y: 100 } });
  await page.click('.canvas-container', { position: { x: 300, y: 300 } });
  await expect(page.locator('[data-measurement-result]')).toBeVisible();
});
```

## Deployment Architecture

### Build Process

```
Source Code
    │
    ▼
TypeScript Compile (tsc)
    │
    ▼
Vite Build
    │
    ├── Code Splitting (manual chunks)
    ├── Asset Optimization
    ├── CSS Extraction
    └── Source Maps
    │
    ▼
Dist Folder
    │
    ├── index.html
    ├── assets/js/*.js
    ├── assets/css/*.css
    ├── assets/images/*
    └── assets/fonts/*
```

### CDN Strategy

| Asset Type | Cache Policy | Invalidation |
|------------|--------------|--------------|
| HTML | no-cache | Always fresh |
| JS/CSS | 1 year | Content hash in filename |
| Images | 1 year | Content hash |
| Fonts | 1 year | Content hash |
| Workers | 1 day | Version query param |

## Monitoring & Observability

### Performance Metrics

- **FPS**: Target 60fps, alert <30fps
- **Frame Time**: Target <16.67ms
- **Memory**: Alert >80% heap limit
- **Draw Calls**: Target <100
- **Triangles**: Monitor for spikes

### Error Tracking

- **Sentry** for production errors
- **Error Boundaries** for React component crashes
- **Worker Error Handling** with fallback UI

## Security Considerations

- **CSP Headers**: Strict Content Security Policy
- **CORS**: Configured for API endpoints
- **Worker Origins**: Same-origin policy
- **Dependency Scanning**: npm audit + Snyk in CI
- **Input Validation**: Zod schemas for all inputs

## Future Architecture Considerations

### Planned Improvements

1. **WebGPU Migration**: When browser support matures
2. **Streaming Geometry**: Progressive mesh loading
3. **Compute Shaders**: GPU-based terrain generation
4. **Collaborative Editing**: CRDT-based multi-user
5. **Plugin System**: Dynamic feature loading
6. **Offline-First**: Full PWA with background sync

### Scalability Targets

| Metric | Current | Target |
|--------|---------|--------|
| Tiles | 200 | 1000+ |
| Buildings | 10K | 1M+ |
| Points | 1M | 100M+ |
| FPS | 60 | 60+ |
| Bundle | 1.3MB | <1MB |