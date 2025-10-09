# Codegen Application - Hybrid Deployment Guide

## Overview

This guide covers the deployment of the Codegen application using a hybrid architecture where:
- **Backend services** run on a Red Hat Enterprise Linux server
- **Chrome extension** runs on developer workstations
- **Communication** happens over HTTPS/WSS protocols

## Architecture Benefits

✅ **Scalable backend infrastructure** - Centralized server resources  
✅ **Full Chrome extension functionality** - No browser compatibility issues  
✅ **No display server complexity** - Headless server deployment  
✅ **Better security isolation** - Network-based access control  

## Prerequisites

### Red Hat Server Requirements

- Red Hat Enterprise Linux 8+ or CentOS 8+
- Docker and Docker Compose installed
- Minimum 4GB RAM, 2 CPU cores
- 20GB available disk space
- Network access on ports 80, 443, 3001
- SSL certificate (Let's Encrypt or corporate CA)

### Developer Workstation Requirements

- Google Chrome browser (latest version)
- Network access to Red Hat server
- Chrome extension developer mode enabled

## Deployment Process

### Phase 1: Red Hat Server Setup

#### 1.1 Clone Repository

```bash
git clone <repository-url>
cd project
```

#### 1.2 Configure Environment

```bash
# Copy and edit production environment file
cp .env.production.template .env.production

# Edit configuration
nano .env.production
```

**Required Environment Variables:**

```bash
# Application Settings
NODE_ENV=production
BACKEND_HOST=0.0.0.0
BACKEND_PORT=3001
BACKEND_PROTOCOL=https

# Database Configuration
DB_TYPE=postgresql
DB_HOST=localhost
DB_PORT=5432
DB_NAME=codegen_production
DB_USER=codegen
DB_PASSWORD=your_secure_password

# Security Configuration
JWT_SECRET=your_64_character_jwt_secret_here
API_KEY_REQUIRED=true
RATE_LIMITING=true

# AI Configuration (Optional)
AI_ENABLED=true
AI_PROVIDER=openai
AI_MODEL=gpt-4
OPENAI_API_KEY=your_openai_api_key

# CORS Configuration
ALLOWED_ORIGINS=chrome-extension://*,https://your-domain.com

# SSL Configuration
SSL_CERT_PATH=/etc/ssl/certs/codegen.crt
SSL_KEY_PATH=/etc/ssl/private/codegen.key
```

#### 1.3 Run Deployment Script

```bash
# Make script executable
chmod +x deploy-redhat.sh

# Run deployment (requires sudo)
sudo ./deploy-redhat.sh
```

The deployment script will:
- Install Docker and Docker Compose
- Configure firewall rules
- Generate SSL certificates (if needed)
- Create necessary directories
- Deploy containers
- Set up systemd services
- Configure log rotation

#### 1.4 Verify Deployment

```bash
# Check container status
docker-compose -f docker-compose.production.yml ps

# Check logs
docker-compose -f docker-compose.production.yml logs -f backend

# Test health endpoint
curl -k https://localhost:3001/health
```

### Phase 2: Chrome Extension Configuration

#### 2.1 Configure Extension for Production

**On Windows:**
```powershell
# Navigate to project directory
cd path\to\project

# Run setup script
.\scripts\setup-environment.ps1 -ServerUrl "https://your-redhat-server.com:3001" -TestConnection
```

**On Linux/macOS:**
```bash
# Navigate to project directory
cd /path/to/project

# Make script executable
chmod +x scripts/setup-environment.sh

# Run setup script
./scripts/setup-environment.sh -s "https://your-redhat-server.com:3001" -t
```

#### 2.2 Install Chrome Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked" button
4. Select the `chrome-extension` folder from your project
5. Verify the extension appears in your extensions list

#### 2.3 Test Extension Connection

1. Click the extension icon in Chrome toolbar
2. Verify server connection status shows green
3. Test recording functionality on a sample website

## Configuration Management

### Environment Manager

Use the built-in environment manager for configuration:

```bash
# Show current configuration
node environment-manager.js summary

# Generate Chrome extension config
node environment-manager.js chrome-config

# Generate environment template
node environment-manager.js env-template production

# Validate configuration
node environment-manager.js validate
```

### Dynamic Configuration Updates

Update Chrome extension configuration without reinstalling:

```javascript
// In Chrome extension console
const config = new ExtensionConfig();
await config.setEnvironment('production');
```

## Security Configuration

### SSL/TLS Setup

#### Using Let's Encrypt (Recommended)

```bash
# Install certbot
sudo dnf install certbot

# Generate certificate
sudo certbot certonly --standalone -d your-domain.com

# Update nginx configuration
sudo cp nginx.conf /etc/nginx/conf.d/codegen.conf
sudo systemctl reload nginx
```

#### Using Corporate CA

```bash
# Copy certificates
sudo cp your-cert.crt /etc/ssl/certs/codegen.crt
sudo cp your-key.key /etc/ssl/private/codegen.key

# Set permissions
sudo chmod 644 /etc/ssl/certs/codegen.crt
sudo chmod 600 /etc/ssl/private/codegen.key
```

### Firewall Configuration

```bash
# Allow HTTP/HTTPS
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https

# Allow custom port
sudo firewall-cmd --permanent --add-port=3001/tcp

# Reload firewall
sudo firewall-cmd --reload
```

### Network Security

- Configure VPN access for remote developers
- Use corporate firewall rules
- Implement IP whitelisting if required
- Enable audit logging

## Monitoring and Maintenance

### Health Checks

The deployment includes automated health checks:

```bash
# Manual health check
curl -k https://your-server:3001/health

# Check all services
./scripts/health-check.sh
```

### Log Management

Logs are automatically rotated and stored in:
- Application logs: `/var/log/codegen/`
- Container logs: `docker-compose logs`
- System logs: `/var/log/messages`

### Backup Strategy

```bash
# Database backup
docker-compose exec postgres pg_dump -U codegen codegen_production > backup.sql

# Configuration backup
tar -czf config-backup.tar.gz .env.production docker-compose.production.yml

# Automated backup (add to crontab)
0 2 * * * /opt/codegen/scripts/backup.sh
```

## Troubleshooting

### Common Issues

#### 1. Chrome Extension Connection Failed

**Symptoms:** Extension shows "Connection Failed" status

**Solutions:**
- Verify server is running: `docker-compose ps`
- Check firewall rules: `sudo firewall-cmd --list-all`
- Test network connectivity: `telnet server-ip 3001`
- Verify SSL certificate: `openssl s_client -connect server:3001`

#### 2. CORS Errors

**Symptoms:** Browser console shows CORS policy errors

**Solutions:**
- Update `ALLOWED_ORIGINS` in `.env.production`
- Restart backend container: `docker-compose restart backend`
- Check Chrome extension manifest permissions

#### 3. Database Connection Issues

**Symptoms:** Backend logs show database connection errors

**Solutions:**
- Verify PostgreSQL container: `docker-compose logs postgres`
- Check database credentials in `.env.production`
- Test database connection: `docker-compose exec postgres psql -U codegen`

#### 4. SSL Certificate Issues

**Symptoms:** Browser shows certificate warnings

**Solutions:**
- Verify certificate files exist and have correct permissions
- Check certificate expiration: `openssl x509 -in cert.crt -text -noout`
- Regenerate Let's Encrypt certificate: `sudo certbot renew`

### Debug Mode

Enable debug logging for troubleshooting:

```bash
# Update environment
echo "LOG_LEVEL=debug" >> .env.production

# Restart services
docker-compose -f docker-compose.production.yml restart

# View debug logs
docker-compose -f docker-compose.production.yml logs -f backend
```

## Performance Optimization

### Server Optimization

```bash
# Increase container resources
docker-compose -f docker-compose.production.yml up -d --scale backend=2

# Enable Redis caching
echo "REDIS_ENABLED=true" >> .env.production

# Configure database connection pooling
echo "DB_POOL_MIN=5" >> .env.production
echo "DB_POOL_MAX=20" >> .env.production
```

### Network Optimization

- Use CDN for static assets
- Enable gzip compression in nginx
- Configure HTTP/2 support
- Implement connection keep-alive

## Scaling Considerations

### Horizontal Scaling

```yaml
# docker-compose.production.yml
services:
  backend:
    deploy:
      replicas: 3
  
  nginx:
    depends_on:
      - backend
    ports:
      - "80:80"
      - "443:443"
```

### Load Balancing

Configure nginx for load balancing:

```nginx
upstream backend {
    server backend_1:3001;
    server backend_2:3001;
    server backend_3:3001;
}
```

## Security Best Practices

1. **Regular Updates**
   - Keep Red Hat system updated
   - Update Docker images regularly
   - Monitor security advisories

2. **Access Control**
   - Use strong passwords
   - Implement 2FA where possible
   - Regular access reviews

3. **Network Security**
   - VPN for remote access
   - Firewall rules
   - Network segmentation

4. **Data Protection**
   - Encrypt data at rest
   - Secure backup storage
   - Regular security audits

## Support and Maintenance

### Regular Maintenance Tasks

- **Daily:** Check service health, review logs
- **Weekly:** Update system packages, backup verification
- **Monthly:** Security patches, certificate renewal check
- **Quarterly:** Full system backup, disaster recovery test

### Support Contacts

- **System Administrator:** [admin@company.com]
- **Development Team:** [dev-team@company.com]
- **Security Team:** [security@company.com]

### Documentation Updates

Keep this guide updated with:
- Configuration changes
- New deployment procedures
- Troubleshooting solutions
- Performance optimizations

---

## Quick Reference

### Essential Commands

```bash
# Start services
docker-compose -f docker-compose.production.yml up -d

# Stop services
docker-compose -f docker-compose.production.yml down

# View logs
docker-compose -f docker-compose.production.yml logs -f

# Update configuration
node environment-manager.js validate

# Health check
curl -k https://localhost:3001/health

# Backup
./scripts/backup.sh
```

### Important Files

- **Configuration:** `.env.production`
- **Docker Compose:** `docker-compose.production.yml`
- **Nginx Config:** `nginx.conf`
- **SSL Certificates:** `/etc/ssl/certs/codegen.crt`
- **Logs:** `/var/log/codegen/`

### Emergency Procedures

1. **Service Down:** Check container status, restart if needed
2. **High CPU/Memory:** Scale services, check for memory leaks
3. **Database Issues:** Check connections, restart PostgreSQL
4. **SSL Expiry:** Renew certificates, update configuration
5. **Security Incident:** Isolate system, check logs, contact security team