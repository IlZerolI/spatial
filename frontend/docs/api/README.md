**SPATIAL API**

***

# SPATIAL

> **Advanced 3D Geospatial Visualization & Intelligence Platform**

[![CI](https://github.com/your-org/spatial/actions/workflows/ci.yml/badge.svg)](https://github.com/your-org/spatial/actions/workflows/ci.yml)
[![CD](https://github.com/your-org/spatial/actions/workflows/cd.yml/badge.svg)](https://github.com/your-org/spatial/actions/workflows/cd.yml)
[![Coverage](https://codecov.io/gh/your-org/spatial/branch/main/graph/badge.svg)](https://codecov.io/gh/your-org/spatial)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.2-blue.svg)](https://react.dev/)

SPATIAL is a production-grade, browser-based 3D geospatial platform for visualization, analysis, and exploration of planetary-scale terrain, buildings, point clouds, and spatial data. Built with React, Three.js, and modern web technologies.

## ✨ Features

### 🌍 Terrain Visualization
- **Multi-source terrain**: Mapbox, MapTiler, AWS Open Data, SRTM, Copernicus DEM
- **Dynamic LOD**: Level-of-detail terrain tiles with frustum culling
- **Vertical exaggeration**: Real-time adjustment (0.1x - 10x)
- **Shading styles**: Hillshade, slope, aspect, elevation color ramps
- **Water bodies**: Automatic rendering of oceans, lakes, rivers
- **Cross-sections**: Vertical terrain slicing for profile analysis

### 🏙️ Buildings & 3D Features
- **OSM Buildings**: Real-world building footprints with height extrusion
- **LOD system**: Instanced rendering for millions of buildings
- **Classification**: Residential, commercial, industrial color coding
- **Metadata popups**: Attribute inspection on hover/click
- **GLTF support**: Custom 3D models for landmarks

### ☁️ Point Clouds
- **LAS/LAZ support**: Streaming point cloud visualization
- **Classification coloring**: Ground, vegetation, buildings, water
- **Intensity/height modes**: Multiple visualization modes
- **Filtering**: Show/hide by classification

### 🎨 Visualization & Rendering
- **Post-processing pipeline**: SSAO, Bloom, DOF, FXAA, Tone Mapping
- **Atmospheric scattering**: Realistic sky and aerial perspective
- **Volumetric clouds**: Dynamic weather simulation
- **Day/night cycle**: Time-of-day with accurate sun position
- **Quality presets**: Low/Medium/High/Ultra for any hardware

### 📐 Measurement & Analysis Tools
- **Distance measurement**: Geodesic and planar distances
- **Area measurement**: Polygon area with unit conversion
- **Elevation profiles**: Cross-section profiles with gain/loss
- **Viewshed analysis**: Visibility from observation points
- **Slope/aspect**: Terrain derivative analysis

### 📝 Annotations & Collaboration
- **Point/Line/Polygon annotations**: Markup with metadata
- **Text labels**: Floating labels with custom styling
- **Project save/load**: Full state persistence
- **Export formats**: GeoJSON, Shapefile, OBJ, CSV

### ⚡ Performance & Architecture
- **Web Workers**: Off-main-thread terrain generation, spatial queries
- **IndexedDB caching**: Offline-capable tile storage
- **GPU instancing**: Millions of objects at 60fps
- **Code splitting**: Lazy-loaded feature modules
- **Service Worker**: PWA support with background sync

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- pnpm 9+ (or npm/yarn)

### Installation

```bash
# Clone the repository
git clone https://github.com/your-org/spatial.git
cd spatial/frontend

# Install dependencies
pnpm install

# Start development server
pnpm dev
```

Open http://localhost:5175

### Production Build

```bash
# Type-check, lint, test, and build
pnpm build

# Preview production build
pnpm preview
```

## 📁 Project Structure

```
frontend/
├── public/                 # Static assets, SW, manifest
├── src/
│   ├── components/
│   │   ├── ui/            # Reusable UI components
│   │   └── world/         # 3D world components (terrain, buildings, etc.)
│   ├── hooks/             # Custom React hooks
│   ├── stores/            # Zustand state stores
│   ├── types/             # TypeScript type definitions
│   ├── utils/             # Utility functions
│   ├── workers/           # Web Workers
│   ├── styles/            # Global styles (Tailwind)
│   ├── test/              # Test setup & utilities
│   ├── App.tsx            # Main app component
│   └── main.tsx           # Entry point
├── .github/workflows/     # CI/CD pipelines
├── .storybook/            # Storybook configuration
└── Configuration files
```

## 🛠️ Development

### Available Scripts

```bash
pnpm dev              # Start dev server
pnpm build            # Production build
pnpm preview          # Preview production build
pnpm lint             # Run ESLint
pnpm lint:fix         # Auto-fix lint issues
pnpm format           # Format with Prettier
pnpm format:check     # Check formatting
pnpm typecheck        # TypeScript check
pnpm test             # Run unit tests
pnpm test:ui          # Run tests with UI
pnpm test:coverage    # Generate coverage report
pnpm test:e2e         # Run Playwright E2E tests
pnpm storybook        # Start Storybook
pnpm build:storybook  # Build static Storybook
```

### Code Quality

- **TypeScript**: Strict mode with comprehensive type coverage
- **ESLint**: Airbnb-inspired rules with React/TypeScript plugins
- **Prettier**: Consistent formatting with import organization
- **Husky**: Pre-commit hooks for linting/formatting
- **Vitest**: Fast unit/integration testing (42 tests passing)
- **Playwright**: Cross-browser E2E testing
- **MSW**: API mocking for reliable integration tests

### Testing

- **Unit Tests**: Vitest with jsdom environment (42 tests passing)
- **Integration Tests**: MSW API mocking for reliable API testing
- **E2E Tests**: Playwright for cross-browser testing
- **Visual Regression**: Storybook + Chromatic (configured)
- **Coverage Target**: 80% statements, 70% branches, 70% functions

Run tests:
```bash
pnpm test              # Run all tests
pnpm test:ui           # Run with UI
pnpm test:coverage     # Generate coverage report
pnpm test:e2e          # Run Playwright E2E tests
```

### State Management

SPATIAL uses **Zustand** for global state with:
- `worldStore`: Camera, viewport, layers, terrain, buildings
- `projectStore`: Project persistence, import/export
- `historyStore`: Undo/redo with full action history
- `themeStore`: Theme, preferences, UI state

### Adding New Components

1. Create component in `src/components/`
2. Export from appropriate index.ts
3. Add Storybook story (`*.stories.tsx`)
4. Add unit tests (`*.test.ts`)
4. Update documentation

## 🌐 Deployment

### Environments

| Environment | Branch | URL |
|-------------|--------|-----|
| Staging | `main` | https://staging.spatial.app |
| Production | `v*` tags | https://spatial.app |
| Storybook | `main` | https://storybook.spatial.app |

### CI/CD Pipeline

1. **CI** (every PR): Lint → Typecheck → Test → Build
2. **CD Staging** (main branch): Auto-deploy to staging
3. **CD Production** (tags): Manual approval → Production deploy
4. **Storybook**: Auto-deploy to Chromatic

### Required Secrets

```bash
# Netlify
NETLIFY_AUTH_TOKEN
STAGING_NETLIFY_SITE_ID
PRODUCTION_NETLIFY_SITE_ID

# API
STAGING_API_URL
PRODUCTION_API_URL
STAGING_MAPBOX_TOKEN
PRODUCTION_MAPBOX_TOKEN

# Notifications
DISCORD_WEBHOOK
CHROMATIC_PROJECT_TOKEN
SNYK_TOKEN
```

## 🧪 Testing

### Unit Tests

```bash
# Run all tests
pnpm test

# Watch mode
pnpm test --watch

# With coverage
pnpm test:coverage
```

### E2E Tests

```bash
# Install browsers
pnpm exec playwright install

# Run tests
pnpm test:e2e

# With UI
pnpm test:e2e:ui
```

## 📚 Documentation

- [Architecture Guide](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md)
- [Component Library](docs/COMPONENTS.md)
- [Performance Guide](docs/PERFORMANCE.md)
- [Contributing](CONTRIBUTING.md)

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

### Development Workflow

1. Fork the repository
2. Create feature branch: `git checkout -b feature/amazing-feature`
3. Make changes with tests
4. Run quality checks: `pnpm lint && pnpm typecheck && pnpm test`
5. Commit with conventional commits: `feat: add amazing feature`
5. Push and open PR

## 📄 License

MIT License - see [LICENSE](LICENSE) for details.

## 🙏 Acknowledgments

- [Three.js](https://threejs.org/) - 3D graphics
- [React Three Fiber](https://docs.pmnd.rs/react-three-fiber) - React renderer
- [@react-three/drei](https://github.com/pmndrs/drei) - Helpers
- [Postprocessing](https://github.com/vanruesc/postprocessing) - Effects
- [Zustand](https://zustand-demo.pmnd.rs/) - State management
- [TanStack Query](https://tanstack.com/query) - Server state
- [Tailwind CSS](https://tailwindcss.com/) - Styling
- [Lucide](https://lucide.dev/) - Icons

## 📞 Support

- **Issues**: [GitHub Issues](https://github.com/your-org/spatial/issues)
- **Discussions**: [GitHub Discussions](https://github.com/your-org/spatial/discussions)
- **Discord**: [Join our server](https://discord.gg/spatial)
- **Email**: support@spatial.app

---

<p align="center">
  Made with ❤️ by the SPATIAL Team
</p>
