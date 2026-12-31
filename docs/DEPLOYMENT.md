# SPATIAL — Deployment Guide

## Overview

This guide covers deploying SPATIAL to production environments using Docker Compose, Kubernetes, or cloud platforms.

## Prerequisites

- Docker 24+ and Docker Compose 2+
- Domain name with DNS configured
- SSL certificates (Let's Encrypt recommended)
- Cloud provider account (AWS, GCP, Azure, DigitalOcean, etc.)

## Quick Start (Docker Compose)

### 1. Prepare Environment

```bash
# Clone repository
git clone https://github.com/your-org/SPATIAL.git
cd SPATIAL

# Create production environment file
cp backend/.env.example backend/.env.prod
# Edit .env.prod with production values
```

### 2. Configure Environment Variables

```bash
# backend/.env.prod
APP_NAME=SPATIAL
APP_VERSION=0.1.0
DEBUG=False
API_V1_PREFIX=/api/v1

HOST=0.0.0.0
PORT=8000
WORKERS=4

# Use PostgreSQL in production
DATABASE_URL=postgresql+asyncpg://spatial:secure_password@postgres:5432/spatial
DATABASE_ECHO=False

DATA_DIR=/app/data
UPLOAD_DIR=/app/data/uploads
CACHE_DIR=/app/data/cache
PROJECTS_DIR=/app/data/projects
MAX_UPLOAD_SIZE=104857600

CORS_ORIGINS=["https://your-domain.com"]
CORS_ALLOW_CREDENTIALS=True

NOMINATIM_URL=https://nominatim.openstreetmap.org
NOMINATIM_USER_AGENT=SPATIAL/0.1.0
OVERPASS_URL=https://overpass-api.de/api/interpreter

TILE_CACHE_DIR=/app/data/tiles
TILE_CACHE_MAX_SIZE_GB=10
TILE_CACHE_TTL_DAYS=30

MAX_CONCURRENT_TASKS=4
TASK_TIMEOUT_SECONDS=300

LOG_LEVEL=INFO
LOG_FORMAT=json
```

### 3. SSL Certificates

```bash
# Using Let's Encrypt (recommended)
sudo certbot certonly --standalone -d your-domain.com

# Copy certificates
mkdir -p nginx/ssl
sudo cp /etc/letsencrypt/live/your-domain.com/fullchain.pem nginx/ssl/
sudo cp /etc/letsencrypt/live/your-domain.com/privkey.pem nginx/ssl/
sudo chown -R $USER:$USER nginx/ssl/
```

### 4. Deploy

```bash
# Build and start
docker-compose -f docker-compose.prod.yml up -d --build

# Check status
docker-compose -f docker-compose.prod.yml ps

# View logs
docker-compose -f docker-compose.prod.yml logs -f
```

### 5. Verify

```bash
# Health check
curl https://your-domain.com/health

# API docs
open https://your-domain.com/api/v1/docs
```

## Production Configuration

### Database

```yaml
# PostgreSQL with PostGIS
postgres:
  image: postgis/postgis:15-3.4
  environment:
    POSTGRES_DB: spatial
    POSTGRES_USER: spatial
    POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
  volumes:
    - postgres_data:/var/lib/postgresql/data
  # Enable backups
  # Consider: pg_dump cron job, WAL archiving, or cloud managed DB
```

### Redis

```yaml
redis:
  image: redis:7-alpine
  command: redis-server --appendonly yes --maxmemory 512mb --maxmemory-policy allkeys-lru
  volumes:
    - redis_data:/data
```

### Backend Scaling

```yaml
backend:
  deploy:
    replicas: 3
    resources:
      limits:
        cpus: '2'
        memory: 2G
      reservations:
        cpus: '1'
        memory: 1G
    # Rolling updates
    update_config:
      parallelism: 1
      delay: 10s
      failure_action: rollback
```

### Load Balancer (Nginx)

```nginx
# Rate limiting
limit_req_zone $binary_remote_addr zone=api:10m rate=30r/s;
limit_req_zone $binary_remote_addr zone=upload:10m rate=5r/s;

# API with rate limiting
location /api/ {
    limit_req zone=api burst=50 nodelay;
    proxy_pass http://backend;
}
```

## Cloud Deployment

### AWS (ECS Fargate)

```bash
# 1. Create ECR repositories
aws ecr create-repository --repository-name spatial-backend
aws ecr create-repository --repository-name spatial-frontend

# 2. Build and push images
docker build -t spatial-backend ./backend
docker tag spatial-backend:latest $ACCOUNT.dkr.ecr.$REGION.amazonaws.com/spatial-backend:latest
docker push $ACCOUNT.dkr.ecr.$REGION.amazonaws.com/spatial-backend:latest

# 3. Create ECS cluster
aws ecs create-cluster --cluster-name spatial-prod

# 4. Create task definitions (JSON)
# 5. Create services with ALB
# 6. Configure RDS PostgreSQL + PostGIS
# 7. Configure ElastiCache Redis
```

### Google Cloud (Cloud Run)

```bash
# 1. Build and deploy backend
gcloud run deploy spatial-backend \
  --image gcr.io/$PROJECT_ID/spatial-backend \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars="DATABASE_URL=postgresql+asyncpg://..."

# 2. Build and deploy frontend
gcloud run deploy spatial-frontend \
  --image gcr.io/$PROJECT_ID/spatial-frontend \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated

# 3. Configure Cloud SQL PostgreSQL
# 4. Configure Cloud Memorystore Redis
```

### Azure (Container Apps)

```bash
# 1. Create resource group
az group create --name spatial-rg --location eastus

# 2. Create container app environment
az containerapp env create --name spatial-env --resource-group spatial-rg --location eastus

# 3. Deploy backend
az containerapp create --name spatial-backend \
  --resource-group spatial-rg \
  --environment spatial-env \
  --image $ACR_NAME.azurecr.io/spatial-backend:latest \
  --target-port 8000 \
  --ingress external \
  --env-vars DATABASE_URL=... REDIS_URL=...

# 4. Deploy frontend
az containerapp create --name spatial-frontend \
  --resource-group spatial-rg \
  --environment spatial-env \
  --image $ACR_NAME.azurecr.io/spatial-frontend:latest \
  --target-port 80 \
  --ingress external
```

### DigitalOcean (App Platform)

```yaml
# .do/app.yaml
name: spatial
region: nyc1
services:
- name: backend
  source_dir: /backend
  github:
    repo: your-org/SPATIAL
    branch: main
  run_command: gunicorn -w 4 -k uvicorn.workers.UvicornWorker app.main:app
  environment_slug: python
  instance_count: 2
  instance_size_slug: professional-xs
  envs:
  - key: DATABASE_URL
    value: ${db.DATABASE_URL}
  - key: REDIS_URL
    value: ${redis.REDIS_URL}
  - key: CORS_ORIGINS
    value: '["https://${APP_DOMAIN}"]'

- name: frontend
  source_dir: /frontend
  github:
    repo: your-org/SPATIAL
    branch: main
  build_command: npm run build
  run_command: nginx -g 'daemon off;'
  environment_slug: node
  instance_count: 1
  instance_size_slug: basic-xxs
  routes:
  - path: /

databases:
- name: db
  engine: PG
  version: "15"
  num_nodes: 1
  size: db-s-1vcpu-1gb

- name: redis
  engine: REDIS
  version: "7"
  num_nodes: 1
  size: db-s-1vcpu-1gb
```

## Kubernetes Deployment

```yaml
# k8s/namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: spatial

---
# k8s/postgres.yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: postgres
  namespace: spatial
spec:
  serviceName: postgres
  replicas: 1
  selector:
    matchLabels:
      app: postgres
  template:
    metadata:
      labels:
        app: postgres
    spec:
      containers:
      - name: postgres
        image: postgis/postgis:15-3.4
        env:
        - name: POSTGRES_DB
          value: spatial
        - name: POSTGRES_USER
          value: spatial
        - name: POSTGRES_PASSWORD
          valueFrom:
            secretKeyRef:
              name: spatial-secrets
              key: postgres-password
        ports:
        - containerPort: 5432
        volumeMounts:
        - name: postgres-data
          mountPath: /var/lib/postgresql/data
  volumeClaimTemplates:
  - metadata:
      name: postgres-data
    spec:
      accessModes: ["ReadWriteOnce"]
      resources:
        requests:
          storage: 50Gi

---
# k8s/backend.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backend
  namespace: spatial
spec:
  replicas: 3
  selector:
    matchLabels:
      app: backend
  template:
    metadata:
      labels:
        app: backend
    spec:
      containers:
      - name: backend
        image: your-registry/spatial-backend:latest
        ports:
        - containerPort: 8000
        env:
        - name: DATABASE_URL
          value: postgresql+asyncpg://spatial:$(POSTGRES_PASSWORD)@postgres:5432/spatial
        - name: REDIS_URL
          value: redis://redis:6379/0
        resources:
          requests:
            memory: "1Gi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "1000m"
        readinessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 10
          periodSeconds: 10
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 30
          periodSeconds: 30

---
# k8s/frontend.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: frontend
  namespace: spatial
spec:
  replicas: 2
  selector:
    matchLabels:
      app: frontend
  template:
    metadata:
      labels:
        app: frontend
    spec:
      containers:
      - name: frontend
        image: your-registry/spatial-frontend:latest
        ports:
        - containerPort: 80

---
# k8s/ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: spatial-ingress
  namespace: spatial
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/rate-limit: "30"
    nginx.ingress.kubernetes.io/proxy-body-size: "100m"
spec:
  tls:
  - hosts:
    - spatial.example.com
    secretName: spatial-tls
  rules:
  - host: spatial.example.com
    http:
      paths:
      - path: /api
        pathType: Prefix
        backend:
          service:
            name: backend
            port:
              number: 8000
      - path: /
        pathType: Prefix
        backend:
          service:
            name: frontend
            port:
              number: 80
```

## Monitoring & Observability

### Prometheus Metrics

```python
# Add to backend
from prometheus_fastapi_instrumentator import Instrumentator

Instrumentator().instrument(app).expose(app)
```

### Grafana Dashboards

- **API Metrics:** Request rate, latency, errors
- **Database:** Connections, query duration, cache hit ratio
- **Redis:** Memory, hit rate, evictions
- **Celery:** Queue length, task duration, workers

### Logging

```bash
# Centralized logging with Loki
# Docker logging driver
logging:
  driver: loki
  options:
    loki-url: "http://loki:3100/loki/api/v1/push"
```

### Alerting

```yaml
# Alert rules
groups:
- name: spatial
  rules:
  - alert: HighErrorRate
    expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.05
    for: 5m
    labels:
      severity: critical
    annotations:
      summary: High error rate on SPATIAL API
  - alert: DatabaseConnectionsHigh
    expr: pg_stat_database_numbackends / pg_settings_max_connections > 0.8
    for: 5m
    labels:
      severity: warning
    annotations:
      summary: Database connections near limit
```

## Backup & Recovery

### Database Backups

```bash
# Daily automated backup
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
docker exec spatial-postgres pg_dump -U spatial spatial | gzip > /backups/spatial_$DATE.sql.gz
# Upload to S3/GCS
aws s3 cp /backups/spatial_$DATE.sql.gz s3://your-backup-bucket/spatial/
# Retain 30 days
find /backups -name "spatial_*.sql.gz" -mtime +30 -delete
```

### File Storage Backups

```bash
# Backup project files and tiles
rsync -av /app/data/projects/ s3://your-backup-bucket/spatial/projects/
rsync -av /app/data/tiles/ s3://your-backup-bucket/spatial/tiles/
```

### Recovery Procedure

```bash
# 1. Restore database
gunzip -c spatial_20240115_030000.sql.gz | docker exec -i spatial-postgres psql -U spatial spatial

# 2. Restore files
rsync -av s3://your-backup-bucket/spatial/projects/ /app/data/projects/
rsync -av s3://your-backup-bucket/spatial/tiles/ /app/data/tiles/
```

## Security Hardening

### Network

- Private subnets for database and Redis
- Security groups: only allow necessary ports
- VPC endpoints for S3 (tile storage)

### Secrets Management

```bash
# Use Docker secrets or cloud secret manager
echo "secure_password" | docker secret create postgres_password -
```

### Image Security

```bash
# Scan images
trivy image spatial-backend:latest
trivy image spatial-frontend:latest

# Sign images
cosign sign --key cosign.key your-registry/spatial-backend:latest
```

## CI/CD Pipeline

```yaml
# .github/workflows/deploy.yml
name: Deploy to Production

on:
  push:
    tags:
      - 'v*'

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Build backend
        run: docker build -t spatial-backend ./backend
      - name: Build frontend
        run: docker build -t spatial-frontend ./frontend
      - name: Push to registry
        run: |
          docker tag spatial-backend $REGISTRY/spatial-backend:${{ github.ref_name }}
          docker push $REGISTRY/spatial-backend:${{ github.ref_name }}

  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to Kubernetes
        run: |
          kubectl set image deployment/backend backend=$REGISTRY/spatial-backend:${{ github.ref_name }}
          kubectl set image deployment/frontend frontend=$REGISTRY/spatial-frontend:${{ github.ref_name }}
      - name: Verify deployment
        run: kubectl rollout status deployment/backend
```

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Database connection refused | Check PostgreSQL is healthy, verify credentials |
| Redis OOM | Increase memory limit, check cache TTL |
| High API latency | Check database indexes, enable query logging |
| Tile loading fails | Verify S3 permissions, check tile cache |
| CORS errors | Verify CORS_ORIGINS includes frontend domain |
| SSL certificate errors | Check cert paths, renew Let's Encrypt certs |

### Debug Commands

```bash
# Check container logs
docker-compose -f docker-compose.prod.yml logs -f backend

# Execute commands in container
docker-compose -f docker-compose.prod.yml exec backend python -c "from app.core.database import init_db; import asyncio; asyncio.run(init_db())"

# Database shell
docker-compose -f docker-compose.prod.yml exec postgres psql -U spatial spatial

# Redis CLI
docker-compose -f docker-compose.prod.yml exec redis redis-cli

# Test API
curl -H "Host: your-domain.com" http://localhost/api/v1/health
```

## Maintenance

### Regular Tasks

| Task | Frequency | Command |
|------|-----------|---------|
| Database vacuum | Weekly | `pg_dump` + `pg_restore` or `VACUUM ANALYZE` |
| Redis memory check | Daily | `redis-cli INFO memory` |
| Log rotation | Daily | Configure logrotate |
| Certificate renewal | 60 days | `certbot renew` |
| Dependency updates | Monthly | `pip-audit`, `npm audit` |
| Backup verification | Weekly | Test restore to staging |

### Upgrade Procedure

```bash
# 1. Backup
./backup.sh

# 2. Pull new images
docker-compose -f docker-compose.prod.yml pull

# 3. Deploy with rolling update
docker-compose -f docker-compose.prod.yml up -d --no-deps backend

# 4. Verify
curl https://your-domain.com/health

# 5. Update frontend
docker-compose -f docker-compose.prod.yml up -d --no-deps frontend
```

## Support

For deployment issues:
- Check logs: `docker-compose logs -f`
- Review monitoring dashboards
- Consult cloud provider documentation
- Open GitHub issue with deployment details