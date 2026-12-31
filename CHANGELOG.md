# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Initial project structure with TypeScript, React, Three.js
- Core 3D visualization with terrain, buildings, point clouds
- Measurement tools (distance, area, elevation profile)
- Annotation tools (point, line, polygon, text)
- Command palette (Cmd+K) with 50+ commands
- Theme customizer with 8 presets and custom colors
- Performance monitor with real-time metrics
- Cross-section terrain clipping tool
- Water body rendering for terrain
- Web Workers for terrain generation and spatial queries
- PWA support with Service Worker
- Comprehensive test suite (unit + E2E)
- CI/CD pipelines with GitHub Actions
- Storybook component documentation

### Changed
- Migrated to strict TypeScript configuration
- Updated to React 18, Three.js r162
- Improved build with manual chunk splitting
- Enhanced accessibility with ARIA attributes

### Fixed
- TypeScript compilation errors across codebase
- Memory leaks in tile caching
- PointsMaterial uniforms issue
- Store type safety issues

## [1.0.0] - 2024-12-31

### Added
- **Terrain System**
  - Multi-source terrain tiles (Mapbox, MapTiler, AWS, SRTM, Copernicus)
  - Dynamic LOD with frustum culling
  - Vertical exaggeration (0.1x - 10x)
  - Hillshade, slope, aspect shading modes
  - Contour lines overlay
  - Procedural fallback terrain
  - Cross-section clipping planes
  - Automatic water body detection

- **Buildings System**
  - OSM building footprints with extrusion
  - Instanced rendering for performance
  - LOD system (4 levels)
  - Classification coloring (residential/commercial/industrial)
  - Metadata popups on hover
  - GLTF model support for landmarks

- **Point Clouds**
  - LAS/LAZ streaming visualization
  - Classification-based coloring
  - Intensity, height, RGB modes
  - Filtering by classification

- **Visualization**
  - Post-processing pipeline (SSAO, Bloom, DOF, FXAA)
  - Atmospheric scattering
  - Volumetric clouds
  - Day/night cycle with accurate sun position
  - Quality presets (Low/Medium/High/Ultra)

- **Analysis Tools**
  - Distance measurement (geodesic/planar)
  - Area measurement with unit conversion
  - Elevation profiles with gain/loss
  - Viewshed analysis
  - Slope/aspect analysis

- **Annotations**
  - Point, line, polygon, text annotations
  - Custom styling per annotation
  - Persistence with project save/load

- **UI/UX**
  - Command palette (50+ commands)
  - Theme customizer (8 presets + custom)
  - Performance monitor
  - Responsive layout with collapsible panels
  - Coordinate format selector (Decimal/DMS/UTM/MGRS)
  - Keyboard shortcuts
  - Mini-map overview

- **Architecture**
  - Zustand state management (4 stores)
  - TanStack Query for server state
  - Web Workers for heavy computation
  - IndexedDB caching for offline
  - Service Worker for PWA
  - Code splitting with manual chunks

### Changed
- TypeScript strict mode enabled
- ESLint with TypeScript/React rules
- Prettier with import organization
- Vitest for unit testing
- Playwright for E2E testing

### Security
- Dependency review in CI
- npm audit in CI
- Snyk integration

## [0.9.0] - 2024-11-15

### Added
- Basic terrain rendering with Three.js
- Building extrusion from OSM data
- Camera controller with inertia
- Layer management system
- Project save/load to localStorage

### Fixed
- Memory leak in terrain tile disposal
- Camera jump on mode switch

## [0.8.0] - 2024-10-01

### Added
- Initial React + Three.js setup
- Basic world canvas
- Simple terrain shader
- Building boxes from GeoJSON

### Changed
- Migrated from JavaScript to TypeScript
- Added Zustand for state management

## [0.7.0] - 2024-08-15

### Added
- Project initialization
- Vite + React + Three.js boilerplate
- Tailwind CSS configuration
- Basic folder structure

---

## Migration Guides

### v1.0.0 Breaking Changes

#### Project Export Format
```json
// Old (v0.x)
{
  "layers": [...],
  "annotations": [...]
}

// New (v1.0)
{
  "version": "2.0",
  "exportedAt": "2024-12-31T00:00:00Z",
  "project": {
    "layers": [...],
    "annotations": [...],
    "measurements": [...]
  }
}
```

#### Theme Configuration
```typescript
// Old
interface UserPreferences {
  theme: 'dark' | 'light' | 'system';
}

// New
interface UserPreferences {
  theme: 'dark' | 'light' | 'system' | 'custom';
}
```

#### Store Methods
```typescript
// Old
worldStore.setLayers(layers);

// New
layers.forEach(l => worldStore.addLayer(l));
```

---

## Release Types

| Type | Version Bump | When |
|------|-------------|------|
| Major | X.0.0 | Breaking changes, major rewrites |
| Minor | 0.X.0 | New features, backwards compatible |
| Patch | 0.0.X | Bug fixes, small improvements |

---

## Support Policy

| Version | Status | Supported Until |
|---------|--------|-----------------|
| 1.x | Current | TBD |
| 0.x | Deprecated | 2025-01-31 |