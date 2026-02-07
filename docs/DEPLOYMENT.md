# LeadFlow AI - Deployment Guide

This guide covers deploying LeadFlow AI to production environments.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Local Development](#local-development)
3. [Docker Deployment](#docker-deployment)
4. [Cloud Deployment](#cloud-deployment)
5. [Environment Configuration](#environment-configuration)
6. [Database Management](#database-management)
7. [Monitoring & Logging](#monitoring--logging)
8. [Security Checklist](#security-checklist)
9. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Services

| Service | Version | Purpose |
|---------|---------|---------|
| Node.js | 18+ | Runtime |
| PostgreSQL | 14+ | Database |
| Redis | 6+ | Job queues |
| OpenAI API | - | AI features |

### Hardware Requirements

**Minimum (Development):**
- 2 CPU cores
- 4GB RAM
- 20GB storage

**Recommended (Production):**
- 4+ CPU cores
- 8GB+ RAM
- 100GB+ SSD storage

---

## Local Development

### 1. Clone and Setup

```bash
# Clone repository
git clone https://github.com/yourusername/leadflow-ai.git
cd leadflow-ai

# Install frontend dependencies
npm install

# Install backend dependencies
cd server
npm install
```

### 2. Configure Environment

```bash
# Frontend (from root)
cp .env.example .env

# Backend
cd server
cp .env.example .env
```

Edit both `.env` files with your configuration.

### 3. Setup Database

```bash
cd server

# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# (Optional) Seed with sample data
npm run db:seed
```

### 4. Start Development Servers

```bash
# Terminal 1 - Backend
cd server
npm run dev

# Terminal 2 - Frontend (from root)
npm run dev
```

**Access:**
- Frontend: http://localhost:8080
- Backend: http://localhost:3001
- API: http://localhost:3001/api

---

## Docker Deployment

### Quick Start

```bash
# Copy Docker environment file
cp .env.docker.example .env

# Edit with your configuration
nano .env

# Start all services
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f
```

### Building Images

```bash
# Build all images
docker-compose build

# Build specific service
docker-compose build backend
docker-compose build frontend
```

### Production Docker

For production, use stronger configurations:

```bash
# Create production environment
cp .env.docker.example .env.production

# Edit with production values
nano .env.production

# Start with production config
docker-compose --env-file .env.production up -d
```

### Docker Commands Reference

```bash
# Start services
docker-compose up -d

# Stop services
docker-compose down

# View logs
docker-compose logs -f [service]

# Restart service
docker-compose restart [service]

# Rebuild and restart
docker-compose up -d --build

# Scale backend (if needed)
docker-compose up -d --scale backend=3

# Remove everything including volumes
docker-compose down -v
```

---

## Cloud Deployment

### AWS (Recommended)

**Architecture:**
```
                    ┌─────────────┐
                    │   Route 53  │
                    └──────┬──────┘
                           │
                    ┌──────┴──────┐
                    │   CloudFront │ (CDN for frontend)
                    └──────┬──────┘
                           │
           ┌───────────────┼───────────────┐
           │               │               │
    ┌──────┴──────┐ ┌──────┴──────┐ ┌──────┴──────┐
    │     S3      │ │     ALB     │ │  ElastiCache │
    │  (Frontend) │ │             │ │   (Redis)    │
    └─────────────┘ └──────┬──────┘ └──────────────┘
                           │
                    ┌──────┴──────┐
                    │   ECS/EKS   │ (Backend containers)
                    └──────┬──────┘
                           │
                    ┌──────┴──────┐
                    │     RDS     │ (PostgreSQL)
                    └─────────────┘
```

**Deployment Steps:**

1. **Database (RDS)**
   - Create PostgreSQL instance
   - Configure security groups
   - Note connection string

2. **Redis (ElastiCache)**
   - Create Redis cluster
   - Configure for single-node or cluster mode

3. **Backend (ECS or EKS)**
   - Push Docker image to ECR
   - Create ECS task definition
   - Deploy service with ALB

4. **Frontend (S3 + CloudFront)**
   - Build frontend: `npm run build`
   - Upload to S3 bucket
   - Create CloudFront distribution

### DigitalOcean

Use App Platform for simple deployment:

1. Connect GitHub repository
2. Configure environment variables
3. Deploy backend as Web Service
4. Deploy frontend as Static Site
5. Add managed PostgreSQL database
6. Add managed Redis

### Heroku

```bash
# Login to Heroku
heroku login

# Create apps
heroku create leadflow-backend
heroku create leadflow-frontend

# Add PostgreSQL
heroku addons:create heroku-postgresql:standard-0

# Add Redis
heroku addons:create heroku-redis:premium-0

# Set environment variables
heroku config:set JWT_SECRET=your-secret
heroku config:set OPENAI_API_KEY=your-key

# Deploy backend
cd server
git push heroku main

# Deploy frontend (after build)
cd ..
npm run build
# Use heroku-buildpack-static for frontend
```

---

## Environment Configuration

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection | `postgresql://user:pass@host:5432/db` |
| `REDIS_HOST` | Redis hostname | `localhost` |
| `JWT_SECRET` | JWT signing key | `64+ character random string` |
| `OPENAI_API_KEY` | OpenAI API key | `sk-...` |

### Optional Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Backend port | `3001` |
| `OPENAI_MODEL` | AI model | `gpt-4o-mini` |
| `JWT_ACCESS_EXPIRATION` | Token expiry | `15m` |
| `LOG_LEVEL` | Logging verbosity | `info` |

### Generating Secrets

```bash
# Generate JWT secret
node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"

# Or using OpenSSL
openssl rand -base64 64
```

---

## Database Management

### Migrations

```bash
cd server

# Create new migration
npm run db:migrate:dev -- --name migration_name

# Apply migrations (production)
npm run db:migrate:deploy

# Reset database (DANGER - deletes all data)
npm run db:reset
```

### Backups

**PostgreSQL Backup:**
```bash
# Manual backup
pg_dump -h localhost -U leadflow -d leadflow_ai > backup_$(date +%Y%m%d).sql

# Restore
psql -h localhost -U leadflow -d leadflow_ai < backup_20240115.sql
```

**Automated Backups (Docker):**
```bash
# Add to docker-compose.yml
backup:
  image: prodrigestivill/postgres-backup-local
  environment:
    POSTGRES_HOST: postgres
    POSTGRES_DB: leadflow_ai
    POSTGRES_USER: leadflow
    POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    SCHEDULE: "@daily"
    BACKUP_KEEP_DAYS: 7
  volumes:
    - ./backups:/backups
```

---

## Monitoring & Logging

### Health Checks

```bash
# Backend health
curl http://localhost:3001/health

# Expected response
{"status":"ok","timestamp":"2024-01-15T10:30:00Z"}
```

### Logging

Backend uses NestJS Logger with levels:
- `error` - Errors only
- `warn` - Warnings and errors
- `info` - Standard logs (default)
- `debug` - Detailed debugging
- `verbose` - Everything

Set with `LOG_LEVEL` environment variable.

### Metrics (Optional)

For production monitoring, consider:

1. **Prometheus + Grafana**
   - Add `@willsoto/nestjs-prometheus` to backend
   - Expose `/metrics` endpoint
   - Configure Grafana dashboards

2. **DataDog / New Relic**
   - Install APM agent
   - Configure in environment

3. **Sentry** (Error Tracking)
   - Add `@sentry/node` to backend
   - Add `@sentry/react` to frontend
   - Configure DSN

---

## Security Checklist

### Before Production

- [ ] Generate strong JWT secrets (64+ characters)
- [ ] Enable HTTPS (SSL/TLS certificates)
- [ ] Configure CORS properly
- [ ] Set secure cookie options
- [ ] Enable rate limiting
- [ ] Review security headers
- [ ] Disable debug logging
- [ ] Remove development dependencies

### Infrastructure

- [ ] Use private subnets for database
- [ ] Configure firewall rules
- [ ] Enable database encryption at rest
- [ ] Set up VPN for admin access
- [ ] Enable audit logging
- [ ] Configure backup retention
- [ ] Set up monitoring alerts

### Application

- [ ] Validate all inputs
- [ ] Sanitize outputs
- [ ] Use parameterized queries (Prisma handles this)
- [ ] Implement proper error handling
- [ ] Log security events
- [ ] Regular dependency updates

### Compliance

- [ ] GDPR compliance (if applicable)
- [ ] Data retention policies
- [ ] User consent management
- [ ] Data export functionality
- [ ] Right to deletion

---

## Troubleshooting

### Common Issues

**1. Database Connection Failed**
```
Error: P1001: Can't reach database server
```
- Check DATABASE_URL is correct
- Verify PostgreSQL is running
- Check network/firewall settings

**2. Redis Connection Failed**
```
Error: ECONNREFUSED 127.0.0.1:6379
```
- Verify Redis is running
- Check REDIS_HOST and REDIS_PORT
- Ensure Redis password is correct (if set)

**3. JWT Token Invalid**
```
Error: Unauthorized - Invalid token
```
- Check JWT_SECRET matches between restarts
- Verify token hasn't expired
- Clear browser storage and re-login

**4. AI Features Not Working**
```
Error: AI service temporarily unavailable
```
- Verify OPENAI_API_KEY is set
- Check OpenAI API quota
- Review API key permissions

**5. CORS Errors**
```
Error: CORS policy blocked
```
- Add frontend URL to CORS_ORIGINS
- Check FRONTEND_URL is set correctly
- Verify no trailing slashes

### Getting Help

1. Check logs: `docker-compose logs -f`
2. Review [API Documentation](./API.md)
3. Open GitHub issue with:
   - Error message
   - Steps to reproduce
   - Environment details

---

## Maintenance

### Updates

```bash
# Pull latest code
git pull origin main

# Update dependencies
npm install
cd server && npm install

# Run migrations
npm run db:migrate:deploy

# Restart services
docker-compose up -d --build
```

### Scaling

**Horizontal Scaling:**
- Deploy multiple backend instances behind load balancer
- Use Redis cluster for session sharing
- Consider read replicas for database

**Vertical Scaling:**
- Increase container resources
- Upgrade database instance
- Add more Redis memory

---

## Support

For enterprise support and custom deployments, contact: support@leadflow.ai
