# Contributing to SPATIAL

Thank you for your interest in contributing to SPATIAL! This document provides guidelines and best practices for contributors.

## 📋 Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Code Standards](#code-standards)
- [Testing Requirements](#testing-requirements)
- [Commit Conventions](#commit-conventions)
- [Pull Request Process](#pull-request-process)
- [Architecture Guidelines](#architecture-guidelines)

## 🤝 Code of Conduct

By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md). Please read it before contributing.

## 🚀 Getting Started

### Prerequisites

- Node.js 20+
- pnpm 9+
- Git

### Setup

```bash
# Fork and clone
git clone https://github.com/your-username/spatial.git
cd spatial/frontend

# Install dependencies
pnpm install

# Verify setup
pnpm dev
```

Visit http://localhost:5175 to verify the development server works.

## 🔄 Development Workflow

### Branch Strategy

| Branch | Purpose | Protection |
|--------|---------|------------|
| `main` | Production-ready code | Protected, requires PR |
| `develop` | Integration branch | Protected, requires PR |
| `feature/*` | New features | Short-lived |
| `fix/*` | Bug fixes | Short-lived |
| `chore/*` | Maintenance tasks | Short-lived |
| `release/*` | Release preparation | Protected |

### Workflow Steps

1. **Create issue** or pick existing one
2. **Create branch** from `develop`:
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/your-feature-name
   ```
3. **Make changes** following code standards
4. **Write tests** for new functionality
5. **Run quality checks**:
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm test
   pnpm build
   ```
6. **Commit** using conventional commits
7. **Push** and create Pull Request

## 📐 Code Standards

### TypeScript

- **Strict mode**: All new code must pass `tsc --noEmit`
- **Explicit types**: Avoid `any`, use `unknown` when needed
- **Interfaces over types**: Use `interface` for object shapes
- **Generics**: Prefer generic constraints over `any`

```typescript
// ✅ Good
interface UserProps {
  name: string;
  age: number;
}

function createUser<T extends UserProps>(props: T): T {
  return { ...props, id: generateId() };
}

// ❌ Bad
function createUser(props: any): any {
  return props;
}
```

### React Components

- **Function components** with hooks only
- **Props interface** named `ComponentNameProps`
- **Default exports** for pages, named exports for components
- **Memoization** for expensive children

```typescript
// ✅ Good
interface ButtonProps {
  variant?: 'primary' | 'secondary';
  onClick: () => void;
  children: React.ReactNode;
}

export const Button = React.memo(function Button({ 
  variant = 'secondary', 
  onClick, 
  children 
}: ButtonProps) {
  return (
    <button 
      className={clsx('btn', `btn-${variant}`)}
      onClick={onClick}
    >
      {children}
    </button>
  );
});
```

### Styling

- **Tailwind CSS** utility classes
- **CSS variables** for theming (defined in `globals.css`)
- **Responsive design**: Mobile-first approach
- **Dark mode** support via class strategy

```tsx
// ✅ Good - Uses design tokens
<div className="spatial-panel p-4 hover:spatial-panel-hover transition-all">
  <h2 className="spatial-section-title">Title</h2>
</div>

// ❌ Bad - Hardcoded values
<div style={{ background: '#1a2330', padding: '16px' }}>
  <h2 style={{ color: '#fff', fontSize: '14px' }}>Title</h2>
</div>
```

### State Management

- **Zustand** for global state
- **React Query** for server state
- **Local state** with `useState`/`useReducer`
- **Immer** for immutable updates (via Zustand)

```typescript
// ✅ Good - Proper store structure
interface WorldState {
  camera: CameraState;
  setCamera: (camera: Partial<CameraState>) => void;
  // Actions grouped by domain
}
```

### File Organization

```
src/
├── components/
│   ├── ui/           # Generic reusable components
│   └── world/        # Domain-specific 3D components
├── hooks/            # Custom hooks (useXxx)
├── stores/           # Zustand stores
├── types/            # Shared type definitions
├── utils/            # Pure utility functions
├── workers/          # Web Workers
└── styles/           # Global styles
```

## ✅ Testing Requirements

### Unit Tests

- **Coverage target**: 80% statements, 70% branches
- **Test file location**: `__tests__/` or `*.test.ts` alongside source
- **Test utilities**: `src/test/utils/`

```typescript
// ✅ Good test
describe('Coordinate Utilities', () => {
  describe('haversineDistance', () => {
    it('should calculate NYC to LA distance correctly', () => {
      const nyc = { longitude: -74.006, latitude: 40.7128 };
      const la = { longitude: -118.2437, latitude: 34.0522 };
      expect(haversineDistance(nyc, la)).toBeCloseTo(3935750, -3);
    });
  });
});
```

### E2E Tests

- **Critical paths**: Login, project save/load, measurement tools
- **Cross-browser**: Chrome, Firefox, Safari
- **Visual regression**: Chromatic for UI components

```typescript
// ✅ Good E2E test
test('user can measure distance', async ({ page }) => {
  await page.goto('/');
  await page.click('[data-tool="distance"]');
  await page.click('.canvas-container', { position: { x: 100, y: 100 } });
  await page.click('.canvas-container', { position: { x: 300, y: 300 } });
  await expect(page.locator('[data-measurement-result]')).toBeVisible();
});
```

## 📝 Commit Conventions

We use **Conventional Commits** (https://conventionalcommits.org/):

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

### Types

| Type | Description |
|------|-------------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `style` | Formatting, missing semicolons, etc. |
| `refactor` | Code change that neither fixes nor adds feature |
| `perf` | Performance improvement |
| `test` | Adding missing tests |
| `chore` | Maintenance, dependencies, build config |
| `ci` | CI/CD changes |

### Examples

```
feat(terrain): add cross-section clipping tool

Add vertical terrain slicing with interactive plane control.
Supports multiple cross-sections simultaneously.

Closes #123
```

```
fix(buildings): resolve memory leak in instanced mesh disposal

Properly dispose geometry and material when tiles are unloaded.
Memory usage now stable during extended navigation.
```

```
chore(deps): update three.js to r162

Update three.js and @react-three/fiber to latest versions.
Includes breaking changes for WebGPU renderer.
```

### Breaking Changes

```
feat(api)!: change project export format

BREAKING CHANGE: Project export now uses v2 schema with
separate layers array. Migration script available.
```

## 🔍 Pull Request Process

### PR Requirements

- [ ] **Descriptive title** following commit conventions
- [ ] **Linked issue** in description (`Closes #123`)
- [ ] **Tests pass** (CI green)
- [ ] **Documentation updated** if needed
- [ ] **Changelog entry** for user-facing changes
- [ ] **Screenshots** for UI changes
- [ ] **Performance impact** noted if applicable

### PR Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
- [ ] Unit tests pass
- [ ] E2E tests pass
- [ ] Manual testing completed

## Screenshots
| Before | After |
|--------|-------|
| ![before](url) | ![after](url) |

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex logic
- [ ] Documentation updated
- [ ] No console.log/debugger statements
```

### Review Process

1. **Automated checks** must pass
2. **At least 1 approval** from maintainers
3. **No unresolved conversations**
4. **Squash and merge** to `develop`
5. **Delete branch** after merge

## 🏗️ Architecture Guidelines

### Component Design

- **Single responsibility**: Each component does one thing well
- **Composition over inheritance**: Use props/children for customization
- **Separation of concerns**: Logic in hooks, rendering in components
- **Performance**: `React.memo`, `useMemo`, `useCallback` where needed

### 3D Components

- **Dispose resources**: Implement cleanup in `useEffect` return
- **Frustum culling**: Enable for large scenes
- **Instancing**: Use for repeated geometries
- **LOD**: Implement level-of-detail for distant objects

```typescript
// ✅ Good 3D component pattern
export function TerrainTile() {
  const { scene } = useThree();
  const meshRef = useRef<THREE.Mesh>();

  useEffect(() => {
    const geometry = new THREE.PlaneGeometry(...);
    const material = new THREE.MeshStandardMaterial({...});
    const mesh = new THREE.Mesh(geometry, material);
    
    meshRef.current = mesh;
    scene.add(mesh);

    return () => {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    };
  }, [scene]);

  return <mesh ref={meshRef} />;
}
```

### Workers

- **Offload heavy computation**: Terrain generation, spatial queries
- **Transferable objects**: Use for large data transfers
- **Error boundaries**: Handle worker crashes gracefully
- **Progress reporting**: For long-running operations

### Performance

- **Bundle size**: Monitor with `pnpm build:analyze`
- **Lazy loading**: Dynamic imports for features
- **Memoization**: Prevent unnecessary re-renders
- **Virtualization**: For large lists (layer panels, etc.)

## 📦 Release Process

1. **Version bump**: `pnpm version patch|minor|major`
2. **Changelog**: Auto-generated from commits
3. **Tag**: `git push origin main --tags`
4. **Deploy**: CD pipeline handles rest
5. **Announce**: Release notes in Discord/GitHub

## ❓ Questions?

- **Discord**: #contributors channel
- **GitHub Discussions**: For design proposals
- **Issues**: For bugs and feature requests

Thank you for contributing to SPATIAL! 🚀