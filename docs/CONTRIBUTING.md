# SPATIAL — Contributing Guide

Thank you for contributing to SPATIAL! This guide covers our development workflow, coding standards, and contribution process.

## Code of Conduct

By participating, you agree to uphold our Code of Conduct:
- Be respectful and inclusive
- Welcome newcomers and help them learn
- Focus on constructive criticism
- No harassment, discrimination, or offensive behavior

## Getting Started

### Prerequisites

- **Git** 2.30+
- **Node.js** 18+ (LTS)
- **Python** 3.11+
- **Docker** (optional, for containerized development)

### Development Setup

```bash
# 1. Fork and clone
git clone https://github.com/YOUR_USERNAME/SPATIAL.git
cd SPATIAL

# 2. Backend setup
cd backend
python -m venv venv
source venv/bin/activate  # Linux/Mac
.\venv\Scripts\Activate.ps1  # Windows
pip install -r requirements.txt
pip install -r requirements-dev.txt  # If exists
cp .env.example .env  # Configure as needed

# 3. Frontend setup
cd ../frontend
npm install

# 4. Verify setup
cd ../backend && uvicorn app.main:app --reload &
cd ../frontend && npm run dev
# Visit http://localhost:5173
```

### Pre-commit Hooks

```bash
# Install once
cd backend && pre-commit install
cd ../frontend && npx husky install

# Run manually
pre-commit run --all-files
npm run lint
```

## Development Workflow

### Branch Strategy

```
main                 ← Protected, release-ready
├── develop          ← Integration branch
├── feature/xyz      ← New features (from develop)
├── fix/xyz          ← Bug fixes (from develop/main)
├── docs/xyz         ← Documentation updates
├── refactor/xyz     ← Code improvements
└── chore/xyz        ← Maintenance tasks
```

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation only
- `style`: Formatting, no code change
- `refactor`: Code restructuring
- `perf`: Performance improvement
- `test`: Adding tests
- `chore`: Maintenance
- `build`: Build system changes
- `ci`: CI configuration changes

Examples:
```
feat(terrain): add Copernicus DEM 30m support
fix(buildings): resolve height estimation for residential type
docs(api): update geocoding endpoint documentation
perf(rendering): implement frustum culling for building tiles
```

### Pull Request Process

1. **Create branch** from `develop` (or `main` for hotfixes)
2. **Develop** with atomic commits
3. **Test** locally (unit, integration, e2e)
4. **Push** and create PR to `develop`
5. **Review** — Address feedback
6. **Merge** — Squash and merge after approval

### PR Requirements

- [ ] All tests pass
- [ ] Code coverage maintained (>70%)
- [ ] No linting errors
- [ ] TypeScript compiles without errors
- [ ] Documentation updated if needed
- [ ] CHANGELOG.md updated
- [ ] At least 1 approval from maintainer

## Coding Standards

### Python (Backend)

```python
# Style: Black (line-length=100)
# Linting: Ruff
# Types: MyPy (strict)

# File: app/api/analysis.py
from typing import List, Optional
from pydantic import BaseModel, Field

class DistanceRequest(BaseModel):
    """Request model for distance calculation."""
    coordinates: List[Coordinate] = Field(..., min_length=2)
    units: Literal["metric", "imperial"] = "metric"
```

Rules:
- Type hints required for all public functions
- Docstrings for all public classes/functions (Google style)
- Max line length: 100
- Use `pathlib.Path` for paths
- Use `async/await` for I/O
- Prefer `list[T]` over `List[T]` (Python 3.9+)

### TypeScript (Frontend)

```typescript
// Style: ESLint + Prettier
// Types: Strict mode

// File: src/components/ui/Button.tsx
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'md', loading, icon, iconPosition = 'left', children, disabled, ...props }, ref) => {
    // ...
  }
);

Button.displayName = 'Button';
```

Rules:
- Strict TypeScript (`strict: true`)
- Functional components with hooks
- `forwardRef` for reusable components
- `clsx` for class composition
- JSDoc for complex components
- No `any` types (use `unknown`)

### CSS/Styling

```css
/* Tailwind utility-first */
/* Custom properties for theming */

:root {
  --color-bg: #0a0e14;
  --color-accent: #22d3ee;
  /* ... */
}

/* Component classes in @layer components */
.spatial-btn {
  @apply inline-flex items-center justify-center gap-2 px-3 py-1.5
         text-sm font-medium rounded-md
         transition-all duration-fast ease-default;
}
```

Rules:
- Tailwind utilities preferred
- Custom components in `@layer components`
- CSS variables for theming
- Mobile-first responsive design
- Dark mode via class strategy

### Git Hygiene

```bash
# Good commit
git add -p  # Stage interactively
git commit -m "feat(analysis): add buffer operation endpoint"

# Amend if needed
git commit --amend --no-edit

# Rebase before PR
git fetch origin
git rebase origin/develop
```

## Architecture Guidelines

### Adding a New Data Provider

1. **Create provider class** in `backend/app/services/providers/`:

```python
# backend/app/services/providers/my_provider.py
from app.services.providers.base import DataProvider, SearchQuery, SearchResults

class MyProvider(DataProvider):
    name = "my_provider"
    requires_api_key = True
    
    async def search(self, query: SearchQuery) -> SearchResults:
        # Implementation
        pass
    
    async def get_tile(self, tile_key: TileKey) -> TileData:
        # Implementation
        pass
    
    def supports_region(self, bbox: BoundingBox) -> bool:
        # Return True if provider covers this region
        pass
```

2. **Register** in `backend/app/services/provider_registry.py`:

```python
PROVIDERS = {
    "copernicus": CopernicusProvider(),
    "osm": OSMProvider(),
    "my_provider": MyProvider(),
}
```

3. **Configure** in `backend/app/core/config.py`:

```python
MY_PROVIDER_API_KEY: Optional[str] = None
MY_PROVIDER_URL: str = "https://api.myprovider.com"
```

4. **Document** in `docs/DATA_SOURCES.md`

5. **Test** with integration tests

### Adding a New Analysis Tool

1. **Backend endpoint** in `backend/app/api/analysis.py`:

```python
@router.post("/my-operation", response_model=MyOperationResponse)
async def my_operation(request: MyOperationRequest):
    # Validate input
    geom = validate_geometry_input(request.geometry)
    
    # Compute
    result = compute_my_operation(geom, request.params)
    
    # Return with metadata
    return MyOperationResponse(
        result=result,
        metadata={
            "executionTimeMs": elapsed,
            "method": "my_algorithm_v1",
        }
    )
```

2. **Frontend tool** in `frontend/src/components/tools/`:

```typescript
// src/components/tools/MyTool.tsx
export function MyTool() {
  const { setActiveTool } = useWorldStore();
  
  return (
    <Button onClick={() => setActiveTool('my-tool')}>
      My Tool
    </Button>
  );
}
```

3. **Register tool** in `frontend/src/stores/worldStore.ts`

4. **Document** in `docs/SPATIAL_ANALYSIS.md`

## Testing Requirements

### New Features Must Include

- Unit tests for core logic
- Integration tests for API endpoints
- Frontend component tests if UI added
- Update relevant documentation

### Test Commands

```bash
# Backend
cd backend
pytest tests/ -v --cov=app

# Frontend
cd frontend
npm run test -- --coverage

# E2E
cd frontend
npx cypress run
```

## Documentation Standards

### API Documentation

- All endpoints documented in `docs/ARCHITECTURE.md` and `docs/SPATIAL_ANALYSIS.md`
- OpenAPI spec auto-generated from FastAPI
- Example requests/responses for each endpoint

### Code Documentation

```python
def calculate_area(geometry: BaseGeometry, units: str = "metric") -> Dict:
    """
    Calculate area of a polygon using projection-aware computation.
    
    Args:
        geometry: Shapely Polygon or MultiPolygon in WGS84
        units: "metric" (m²/km²) or "imperial" (acres)
    
    Returns:
        Dict with area, perimeter, units, and method used
    
    Raises:
        ValidationError: If geometry is not a polygon
    
    Example:
        >>> poly = Polygon([(0,0), (0.01,0), (0.01,0.01), (0,0.01)])
        >>> calculate_area(poly)
        {'area': 1234567.89, 'perimeter': 4444.44, 'units': 'metric', ...}
    """
```

### Changelog

Update `CHANGELOG.md` with each PR:

```markdown
## [Unreleased]

### Added
- New buffer operation in analysis API (#123)

### Fixed
- Building height estimation for residential type (#124)

### Changed
- Improved terrain tile loading performance (#125)
```

## Release Process

### Versioning

[Semantic Versioning](https://semver.org/):
- `MAJOR.MINOR.PATCH`
- MAJOR: Breaking changes
- MINOR: New features (backward compatible)
- PATCH: Bug fixes (backward compatible)

### Release Checklist

- [ ] All tests pass
- [ ] Documentation updated
- [ ] CHANGELOG.md updated
- [ ] Version bumped in `package.json` and `pyproject.toml`
- [ ] Docker images built and tagged
- [ ] Release notes written
- [ ] Deploy to staging
- [ ] Smoke tests pass
- [ ] Deploy to production

## Community

### Communication Channels

- **GitHub Issues:** Bug reports, feature requests
- **GitHub Discussions:** Questions, ideas, showcase
- **Discord:** Real-time chat (invite in repo description)
- **Email:** maintainers@spatial.example.com

### Maintainers

- **Core Team:** Listed in `MAINTAINERS.md`
- **Reviewers:** Assigned per area (backend, frontend, docs, etc.)

### Recognition

Contributors recognized in:
- `CONTRIBUTORS.md`
- Release notes
- GitHub contributors graph

## License

By contributing, you agree that your contributions will be licensed under the project's [MIT License](../LICENSE).

## Questions?

Open a GitHub Discussion or email maintainers@spatial.example.com