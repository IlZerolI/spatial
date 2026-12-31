# SPATIAL — Security Documentation

## Security Overview

SPATIAL implements defense-in-depth security across frontend, backend, and data processing layers. This document covers threat modeling, implemented controls, and security procedures.

## Threat Model

### Assets

| Asset | Classification | Impact if Compromised |
|-------|----------------|----------------------|
| User Projects | Confidential | High - IP, location data |
| Imported Datasets | Confidential | High - Customer data |
| Geocoding Logs | PII | Medium - Location history |
| API Keys | Secret | Critical - Service access |
| Database | Confidential | High - All data |

### Threat Actors

| Actor | Motivation | Capability |
|-------|------------|------------|
| External Attacker | Data theft, service disruption | Network access, automated tools |
| Malicious User | Data exfiltration, DoS | Authenticated access |
| Insider | Data theft, sabotage | Legitimate access |
| Supply Chain | Malicious dependency | Compromised package |

### Attack Vectors

1. **File Upload** → Malicious geospatial files (XXE, ZIP bombs, polyglots)
2. **API Injection** → SQL/NoSQL injection, command injection
3. **XSS** → Malicious layer names, properties
4. **DoS** → Large file uploads, complex geometry processing
5. **SSRF** → External service requests (geocoding, tiles)
6. **Path Traversal** → File system access via uploads
7. **Deserialization** → Pickle/YAML unsafe loading

## Implemented Controls

### File Upload Security

```python
# backend/app/api/import_export.py

MAX_UPLOAD_SIZE = 100 * 1024 * 1024  # 100MB
ALLOWED_EXTENSIONS = {'.geojson', '.json', '.kml', '.gpx', '.csv', '.gpkg', '.zip'}

async def validate_upload(file: UploadFile) -> ValidationResult:
    # 1. Size check
    if file.size > MAX_UPLOAD_SIZE:
        return ValidationResult(False, "File too large")
    
    # 2. Extension check
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return ValidationResult(False, "Invalid file type")
    
    # 3. MIME type verification
    content = await file.read(8192)
    mime = magic.from_buffer(content, mime=True)
    if not is_allowed_mime(mime, ext):
        return ValidationResult(False, "MIME type mismatch")
    
    # 4. Reset stream
    await file.seek(0)
    
    # 5. Save to secure temp location
    safe_name = secure_filename(file.filename)
    temp_path = SECURE_TEMP_DIR / f"{uuid4()}_{safe_name}"
    
    return ValidationResult(True, temp_path)
```

### Archive Extraction Safety

```python
def safe_extract_zip(zip_path: Path, extract_dir: Path) -> List[Path]:
    """Safely extract ZIP with path traversal protection."""
    extracted = []
    
    with zipfile.ZipFile(zip_path, 'r') as zf:
        # Validate all paths before extraction
        for member in zf.infolist():
            # Skip directories
            if member.is_dir():
                continue
            
            # Normalize path
            member_path = Path(member.filename).resolve()
            extract_path = (extract_dir / member.filename).resolve()
            
            # Prevent path traversal
            if not str(extract_path).startswith(str(extract_dir.resolve())):
                raise SecurityError(f"Path traversal attempt: {member.filename}")
            
            # Check for symlinks
            if member.external_attr & 0xA0000000:  # Symlink flag
                raise SecurityError(f"Symlink not allowed: {member.filename}")
            
            # Size limit per file
            if member.file_size > 50 * 1024 * 1024:
                raise SecurityError(f"File too large in archive: {member.filename}")
        
        # Extract with size limits
        zf.extractall(extract_dir)
        extracted = list(extract_dir.rglob('*'))
    
    return extracted
```

### Geometry Validation

```python
def validate_geometry(geom: BaseGeometry) -> ValidationResult:
    """Validate geometry for security and correctness."""
    # 1. Coordinate bounds
    if not (-180 <= geom.bounds[0] <= 180 and -90 <= geom.bounds[1] <= 90):
        return ValidationResult(False, "Coordinates out of valid range")
    
    # 2. Complexity limits
    vertex_count = count_vertices(geom)
    if vertex_count > 1_000_000:
        return ValidationResult(False, "Geometry too complex (>1M vertices)")
    
    # 3. Area limits
    if geom.area > 1e12:  # ~1M km²
        return ValidationResult(False, "Geometry area too large")
    
    # 4. Validity
    if not geom.is_valid:
        fixed = make_valid(geom)
        if not fixed.is_valid:
            return ValidationResult(False, "Geometry cannot be repaired")
    
    return ValidationResult(True, fixed if not geom.is_valid else geom)
```

### API Input Validation

```python
# Pydantic models with strict validation
class Coordinate(BaseModel):
    longitude: float = Field(..., ge=-180, le=180)
    latitude: float = Field(..., ge=-90, le=90)
    altitude: Optional[float] = Field(None, ge=-11000, le=9000)

class BoundingBox(BaseModel):
    minLon: float = Field(..., ge=-180, le=180)
    minLat: float = Field(..., ge=-90, le=90)
    maxLon: float = Field(..., ge=-180, le=180)
    maxLat: float = Field(..., ge=-90, le=90)
    
    @model_validator(mode='after')
    def check_order(self):
        if self.minLon >= self.maxLon:
            raise ValueError("minLon must be < maxLon")
        if self.minLat >= self.maxLat:
            raise ValueError("minLat must be < maxLat")
        return self
```

### SQL Injection Prevention

```python
# SQLAlchemy ORM - parameterized queries only
async def get_project(db: AsyncSession, project_id: str) -> Project:
    stmt = select(Project).where(Project.id == project_id)  # Parameterized
    result = await db.execute(stmt)
    return result.scalar_one_or_none()

# Never use raw SQL with string interpolation
# BAD: f"SELECT * FROM projects WHERE id = '{project_id}'"
# GOOD: select(Project).where(Project.id == project_id)
```

### SSRF Protection

```python
# Allowed external hosts for API requests
ALLOWED_EXTERNAL_HOSTS = {
    'nominatim.openstreetmap.org',
    'overpass-api.de',
    'api.open-meteo.com',
    'copernicus-dem-30m.s3.amazonaws.com',
    'overturemaps-west-2.s3.amazonaws.com',
}

async def safe_http_request(url: str, **kwargs) -> httpx.Response:
    parsed = urlparse(url)
    
    # 1. Host allowlist
    if parsed.hostname not in ALLOWED_EXTERNAL_HOSTS:
        raise SecurityError(f"Host not allowed: {parsed.hostname}")
    
    # 2. No private IPs
    if is_private_ip(parsed.hostname):
        raise SecurityError("Private IP addresses not allowed")
    
    # 3. Timeout
    kwargs.setdefault('timeout', 10.0)
    
    # 4. No redirects to untrusted hosts
    kwargs.setdefault('follow_redirects', False)
    
    async with httpx.AsyncClient() as client:
        return await client.get(url, **kwargs)

def is_private_ip(hostname: str) -> bool:
    try:
        ip = ipaddress.ip_address(hostname)
        return ip.is_private or ip.is_loopback or ip.is_link_local
    except ValueError:
        # Resolve and check
        try:
            ips = socket.getaddrinfo(hostname, None)
            return any(is_private_ip(ip[4][0]) for ip in ips)
        except:
            return True  # Fail closed
```

### XSS Prevention

```tsx
// Frontend: React auto-escapes, but be careful with dangerouslySetInnerHTML
function LayerName({ name }: { name: string }) {
  // Safe - React escapes
  return <span>{name}</span>;
}

// UNSAFE - Only if absolutely necessary
function UnsafeLayerName({ name }: { name: string }) {
  const sanitized = DOMPurify.sanitize(name, { ALLOWED_TAGS: [] });
  return <span dangerouslySetInnerHTML={{ __html: sanitized }} />;
}

// CSS Injection prevention
function getStyleString(style: LayerStyle): string {
  // Validate each value
  const safe = {
    color: validateColor(style.color),
    opacity: clamp(style.opacity, 0, 1),
    // ...
  };
  return Object.entries(safe).map(([k, v]) => `${k}: ${v}`).join('; ');
}
```

### Rate Limiting

```python
# SlowAPI for rate limiting
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

@app.post("/api/v1/import/file")
@limiter.limit("10/minute")
async def import_file(request: Request, ...):
    ...

@app.get("/api/v1/geocoding/search")
@limiter.limit("30/minute")
async def search_locations(request: Request, ...):
    ...
```

## Authentication & Authorization

### Current State (Development)

```python
# No authentication in development
# For production, implement:
# - JWT tokens with short expiry
# - Refresh token rotation
# - Role-based access control (RBAC)
# - Project-level permissions
```

### Production Architecture

```python
# JWT Authentication
class TokenData(BaseModel):
    sub: str  # user ID
    roles: List[str]
    projects: List[str]  # accessible project IDs
    exp: int

def get_current_user(token: str = Depends(oauth2_scheme)) -> TokenData:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return TokenData(**payload)
    except JWTError:
        raise HTTPException(401, "Invalid token")

# Project access control
async def check_project_access(
    project_id: str, 
    user: TokenData = Depends(get_current_user)
):
    if "admin" not in user.roles and project_id not in user.projects:
        raise HTTPException(403, "Access denied")
```

## Data Protection

### Encryption

| Data | At Rest | In Transit |
|------|---------|------------|
| Database | AES-256 (disk) | TLS 1.3 |
| File Storage | AES-256 (disk) | TLS 1.3 |
| API Keys | Hash (bcrypt) | TLS 1.3 |
| Backups | AES-256 | TLS 1.3 |

### PII Handling

```python
# Minimize PII collection
class GeocodeLog(BaseModel):
    # No user ID, IP, or session data
    query_hash: str  # SHA256 of query
    result_count: int
    timestamp: datetime
    cached: bool

# Anonymize before logging
def anonymize_coordinate(lon: float, lat: float, precision: int = 3) -> Tuple[float, float]:
    """Reduce coordinate precision for logging."""
    factor = 10 ** precision
    return (round(lon * factor) / factor, round(lat * factor) / factor)
```

### Data Retention

| Data Type | Retention | Deletion Method |
|-----------|-----------|-----------------|
| Geocoding Logs | 30 days | Automated cleanup |
| Analysis Cache | 1 hour | TTL-based |
| Tile Cache | 30 days | LRU + TTL |
| Uploaded Files | 7 days | Post-import cleanup |
| Project Exports | User-controlled | Manual delete |

## Security Headers

```python
# FastAPI middleware for security headers
@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    
    # Prevent clickjacking
    response.headers["X-Frame-Options"] = "DENY"
    
    # Prevent MIME sniffing
    response.headers["X-Content-Type-Options"] = "nosniff"
    
    # XSS protection
    response.headers["X-XSS-Protection"] = "1; mode=block"
    
    # Referrer policy
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    
    # Permissions policy
    response.headers["Permissions-Policy"] = "geolocation=(), camera=(), microphone=()"
    
    # CSP for API (restrictive)
    if request.url.path.startswith("/api/"):
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    
    return response
```

## CORS Configuration

```python
# Production: Specific origins only
CORS_ORIGINS = [
    "https://spatial.example.com",
    "https://app.spatial.example.com",
]

# Development: Localhost
CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

# Never use ["*"] in production
```

## Dependency Security

### Scanning

```bash
# Python dependencies
pip-audit -r requirements.txt
safety check -r requirements.txt

# Node.js dependencies
npm audit
npm audit fix

# Container scanning
trivy image spatial-backend:latest
trivy image spatial-frontend:latest
```

### Update Policy

| Severity | Timeline |
|----------|----------|
| Critical | 24 hours |
| High | 7 days |
| Medium | 30 days |
| Low | Next release |

### Allowed Licenses

- MIT, BSD, Apache-2.0, ISC, Python-2.0
- **Not allowed:** GPL, AGPL, LGPL (copyleft), proprietary

## Incident Response

### Security Incident Classification

| Level | Criteria | Response Time |
|-------|----------|---------------|
| P0 - Critical | Active breach, data exfiltration | 1 hour |
| P1 - High | Vulnerability with exploit available | 4 hours |
| P2 - Medium | Vulnerability, no known exploit | 24 hours |
| P3 - Low | Security improvement | Next sprint |

### Response Procedure

1. **Detect** → Alert via monitoring/logs
2. **Triage** → Classify severity, assign owner
3. **Contain** → Isolate affected systems
4. **Eradicate** → Remove threat, patch vulnerability
5. **Recover** → Restore service, verify integrity
6. **Postmortem** → Document, improve controls

### Contact

- **Security Email:** security@spatial.example.com
- **PGP Key:** Available on keyserver
- **Bug Bounty:** Via HackerOne (planned)

## Compliance

### GDPR (EU Users)

- Data minimization: Only collect necessary coordinates
- Right to deletion: Project delete removes all data
- Data portability: Export in standard formats (GeoJSON)
- No automated decision-making

### Data Processing Agreement

For enterprise customers:
- DPA available on request
- Sub-processors listed (AWS, OpenStreetMap, etc.)
- International transfer safeguards (SCC)

## Security Checklist for Release

- [ ] All dependencies scanned and updated
- [ ] No secrets in code (git-secrets scan)
- [ ] Security headers configured
- [ ] Rate limiting enabled
- [ ] File upload validation tested
- [ ] Archive extraction tested with malicious samples
- [ ] Geometry validation tested with edge cases
- [ ] SSRF protection verified
- [ ] XSS payloads tested in UI
- [ ] SQL injection tested
- [ ] CORS restricted to known origins
- [ ] Logging excludes PII
- [ ] Error messages don't leak internals
- [ ] CSP configured for frontend
- [ ] HTTPS enforced (HSTS)
- [ ] Backup encryption verified
- [ ] Incident response plan current

## Security Testing

### Automated

```yaml
# GitHub Actions
- name: Security Scan
  run: |
    pip-audit -r requirements.txt
    npm audit --audit-level=high
    bandit -r backend/
    semgrep --config=auto backend/
```

### Manual

- [ ] Penetration test (annual)
- [ ] Dependency review (monthly)
- [ ] Threat model review (quarterly)
- [ ] Red team exercise (annual)

## References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)
- [NIST Cybersecurity Framework](https://www.nist.gov/cyberframework)
- [CWE Top 25](https://cwe.mitre.org/top25/)