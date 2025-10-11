# Ubuntu Deployment Guide - Playwright Codegen Application

This comprehensive guide will help you deploy the Playwright Codegen application on an Ubuntu server and access Microsoft Edge browser for codegen recording from your local machine without VNC.

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Quick Start](#quick-start)
4. [Detailed Deployment Steps](#detailed-deployment-steps)
5. [Client Configuration](#client-configuration)
6. [Testing the Deployment](#testing-the-deployment)
7. [Management and Maintenance](#management-and-maintenance)
8. [Troubleshooting](#troubleshooting)
9. [Security Considerations](#security-considerations)
10. [Advanced Configuration](#advanced-configuration)

## Overview

### Architecture

The deployment consists of:
- **Ubuntu Server**: Hosts the application and Playwright services
- **Docker Containers**: 
  - Main application (Node.js/Express)
  - Playwright server with Microsoft Edge
  - Optional: Nginx reverse proxy, PostgreSQL database
- **Local Client**: Connects remotely to control Edge browser on server

### Key Features

- ✅ Remote Microsoft Edge browser access
- ✅ No VNC required
- ✅ WebSocket-based real-time communication
- ✅ Scalable Docker-based architecture
- ✅ SSL/TLS support
- ✅ Comprehensive monitoring and logging
- ✅ Automated deployment scripts

## Prerequisites

### Server Requirements

- **Operating System**: Ubuntu 20.04 LTS or later
- **RAM**: Minimum 4GB, Recommended 8GB+
- **CPU**: Minimum 2 cores, Recommended 4+ cores
- **Storage**: Minimum 20GB free space
- **Network**: Public IP address or accessible from your local network

### Local Machine Requirements

- Modern web browser (Chrome, Firefox, Safari, Edge)
- Network access to the Ubuntu server
- Optional: Node.js for advanced client features

### Access Requirements

- Root or sudo access to Ubuntu server
- SSH access to the server
- Firewall configuration permissions

## Quick Start

### 1. Download Deployment Files

On your Ubuntu server, download the deployment files:

```bash
# Create deployment directory
sudo mkdir -p /opt/playwright-codegen
cd /opt/playwright-codegen

# Download deployment files (replace with your actual source)
# Option 1: If you have the files locally, copy them to the server
scp docker-compose.ubuntu.yml user@server:/opt/playwright-codegen/
scp deploy-ubuntu.sh user@server:/opt/playwright-codegen/
scp .env.ubuntu user@server:/opt/playwright-codegen/

# Option 2: If using git repository
git clone https://github.com/your-repo/playwright-codegen.git .
```

### 2. Run Deployment Script

```bash
# Make script executable
chmod +x deploy-ubuntu.sh

# Run deployment script
sudo ./deploy-ubuntu.sh
```

### 3. Configure Environment

```bash
# Copy and edit environment file
cp .env.ubuntu .env.production

# Edit with your server IP
nano .env.production
# Replace YOUR_SERVER_IP with your actual server IP address
```

### 4. Start Application

```bash
# Start the application
sudo systemctl start playwright-codegen

# Check status
sudo systemctl status playwright-codegen
```

### 5. Access from Local Machine

Open your browser and navigate to:
- **Application**: `http://YOUR_SERVER_IP:3000`
- **Health Check**: `http://YOUR_SERVER_IP:3000/health`

## Detailed Deployment Steps

### Step 1: Server Preparation

#### Update System
```bash
sudo apt update && sudo apt upgrade -y
```

#### Install Required Packages
```bash
sudo apt install -y curl wget git unzip software-properties-common \
    apt-transport-https ca-certificates gnupg lsb-release ufw htop nano
```

### Step 2: Docker Installation

#### Install Docker
```bash
# Add Docker's official GPG key
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg

# Add Docker repository
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Start and enable Docker
sudo systemctl enable docker
sudo systemctl start docker
```

#### Install Docker Compose
```bash
# Download Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose

# Make executable
sudo chmod +x /usr/local/bin/docker-compose

# Verify installation
docker --version
docker-compose --version
```

### Step 3: Application Setup

#### Create Application Directory
```bash
sudo mkdir -p /opt/playwright-codegen
cd /opt/playwright-codegen

# Create required subdirectories
sudo mkdir -p {data,logs,recordings,test-results,uploads,nginx}
```

#### Copy Application Files
```bash
# Copy your application files to /opt/playwright-codegen
# This includes:
# - docker-compose.ubuntu.yml
# - .env.ubuntu
# - Application source code (if building locally)
```

#### Configure Environment Variables
```bash
# Copy environment template
cp .env.ubuntu .env.production

# Edit environment file
nano .env.production
```

**Important**: Replace the following placeholders in `.env.production`:
- `YOUR_SERVER_IP` → Your actual server IP address
- `your-super-secret-jwt-key-change-this-in-production` → Strong JWT secret
- `your-session-secret-change-this-in-production` → Strong session secret

### Step 4: Network and Firewall Configuration

#### Configure UFW Firewall
```bash
# Enable UFW
sudo ufw --force enable

# Allow SSH (CRITICAL - do this first)
sudo ufw allow ssh

# Allow application ports
sudo ufw allow 3000/tcp comment "Playwright Codegen App"
sudo ufw allow 53333/tcp comment "Playwright WebSocket Server"
sudo ufw allow 80/tcp comment "HTTP"
sudo ufw allow 443/tcp comment "HTTPS"

# Check firewall status
sudo ufw status verbose
```

#### Optional: Configure Nginx (Recommended for Production)
```bash
# Install Nginx
sudo apt install -y nginx

# Copy Nginx configuration
sudo cp nginx/nginx.conf /etc/nginx/sites-available/playwright-codegen

# Enable site
sudo ln -s /etc/nginx/sites-available/playwright-codegen /etc/nginx/sites-enabled/

# Test configuration
sudo nginx -t

# Start Nginx
sudo systemctl enable nginx
sudo systemctl start nginx
```

### Step 5: Deploy Application

#### Start Services
```bash
# Navigate to application directory
cd /opt/playwright-codegen

# Start services
docker-compose -f docker-compose.ubuntu.yml up -d

# Check status
docker-compose -f docker-compose.ubuntu.yml ps
```

#### Create System Service
```bash
# Create systemd service file
sudo tee /etc/systemd/system/playwright-codegen.service > /dev/null <<EOF
[Unit]
Description=Playwright Codegen Application
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/playwright-codegen
User=root
Group=root
ExecStart=/usr/local/bin/docker-compose -f docker-compose.ubuntu.yml up -d
ExecStop=/usr/local/bin/docker-compose -f docker-compose.ubuntu.yml down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
EOF

# Reload systemd and enable service
sudo systemctl daemon-reload
sudo systemctl enable playwright-codegen.service
sudo systemctl start playwright-codegen.service
```

## Client Configuration

### Option 1: Browser-Based Access

Simply open your web browser and navigate to:
```
http://YOUR_SERVER_IP:3000
```

### Option 2: JavaScript Client Configuration

Use the provided `client-config.js` file:

```javascript
// Import the configuration
import { CONNECTION_CONFIG, createPlaywrightConnection } from './client-config.js';

// Update server IP
const config = {
    ...CONNECTION_CONFIG,
    appUrl: 'http://192.168.1.100:3000',  // Replace with your server IP
    playwrightWsUrl: 'ws://192.168.1.100:53333/playwright'
};

// Test connection
async function testConnection() {
    try {
        const response = await fetch(`${config.appUrl}/health`);
        console.log('Server status:', response.ok ? 'Online' : 'Offline');
    } catch (error) {
        console.error('Connection failed:', error);
    }
}

// Create Playwright connection
async function startCodegen() {
    try {
        const ws = await createPlaywrightConnection();
        console.log('Connected to Playwright server');
        
        // Start codegen
        ws.send(JSON.stringify({
            type: 'codegen',
            options: {
                url: 'https://example.com',
                browser: 'msedge'
            }
        }));
    } catch (error) {
        console.error('Failed to connect:', error);
    }
}
```

### Option 3: Command Line Testing

```bash
# Test HTTP connection
curl -I http://YOUR_SERVER_IP:3000/health

# Test WebSocket connection (requires wscat)
npm install -g wscat
wscat -c ws://YOUR_SERVER_IP:53333/playwright
```

## Testing the Deployment

### 1. Health Checks

```bash
# Check application health
curl http://YOUR_SERVER_IP:3000/health

# Check Docker containers
docker ps

# Check logs
docker-compose -f docker-compose.ubuntu.yml logs
```

### 2. Functionality Tests

#### Test Web Interface
1. Open browser: `http://YOUR_SERVER_IP:3000`
2. Verify the application loads
3. Check for any console errors

#### Test Playwright WebSocket
```bash
# Install wscat if not already installed
npm install -g wscat

# Connect to WebSocket
wscat -c ws://YOUR_SERVER_IP:53333/playwright

# Send test message
{"type": "ping"}
```

#### Test Edge Browser Codegen
1. Access the web interface
2. Start a new codegen session
3. Verify Edge browser launches on server
4. Test recording functionality

### 3. Performance Tests

```bash
# Check system resources
htop

# Check Docker stats
docker stats

# Check network connectivity
netstat -tlnp | grep -E ':(3000|53333)'
```

## Management and Maintenance

### Daily Operations

#### Start/Stop Services
```bash
# Start
sudo systemctl start playwright-codegen
# or
cd /opt/playwright-codegen && ./start.sh

# Stop
sudo systemctl stop playwright-codegen
# or
cd /opt/playwright-codegen && ./stop.sh

# Restart
sudo systemctl restart playwright-codegen
```

#### Check Status
```bash
# System service status
sudo systemctl status playwright-codegen

# Docker containers status
cd /opt/playwright-codegen && ./status.sh

# View logs
sudo journalctl -u playwright-codegen -f
docker-compose -f docker-compose.ubuntu.yml logs -f
```

### Updates and Maintenance

#### Update Application
```bash
cd /opt/playwright-codegen

# Stop services
./stop.sh

# Pull latest images
docker-compose -f docker-compose.ubuntu.yml pull

# Start services
./start.sh

# Or use the update script
./update.sh
```

#### Backup Data
```bash
# Create backup directory
sudo mkdir -p /opt/backups/playwright-codegen

# Backup data
sudo tar -czf /opt/backups/playwright-codegen/backup-$(date +%Y%m%d).tar.gz \
    /opt/playwright-codegen/data \
    /opt/playwright-codegen/logs \
    /opt/playwright-codegen/recordings

# Backup database (if using PostgreSQL)
docker exec postgres pg_dump -U playwright playwright_codegen > backup.sql
```

#### Log Rotation
```bash
# Configure logrotate
sudo tee /etc/logrotate.d/playwright-codegen > /dev/null <<EOF
/opt/playwright-codegen/logs/*.log {
    daily
    missingok
    rotate 7
    compress
    delaycompress
    notifempty
    copytruncate
}
EOF
```

## Troubleshooting

### Common Issues

#### 1. Application Not Accessible

**Symptoms**: Cannot access `http://YOUR_SERVER_IP:3000`

**Solutions**:
```bash
# Check if service is running
sudo systemctl status playwright-codegen
docker ps

# Check firewall
sudo ufw status
sudo ufw allow 3000/tcp

# Check if port is listening
sudo netstat -tlnp | grep :3000

# Check Docker logs
docker-compose -f docker-compose.ubuntu.yml logs app
```

#### 2. WebSocket Connection Failed

**Symptoms**: Cannot connect to `ws://YOUR_SERVER_IP:53333/playwright`

**Solutions**:
```bash
# Check Playwright server
docker-compose -f docker-compose.ubuntu.yml logs playwright-server

# Test WebSocket locally
wscat -c ws://localhost:53333/playwright

# Check firewall
sudo ufw allow 53333/tcp

# Verify port mapping
docker port $(docker ps -q --filter "name=playwright-server")
```

#### 3. Edge Browser Not Starting

**Symptoms**: Codegen starts but browser doesn't launch

**Solutions**:
```bash
# Check Playwright server logs
docker logs playwright-server

# Verify browser installation
docker exec playwright-server playwright install msedge

# Check container resources
docker stats

# Increase container memory if needed
# Edit docker-compose.ubuntu.yml and add:
# deploy:
#   resources:
#     limits:
#       memory: 2G
```

#### 4. Permission Issues

**Symptoms**: File permission errors in logs

**Solutions**:
```bash
# Fix ownership
sudo chown -R 1000:1000 /opt/playwright-codegen/data
sudo chown -R 1000:1000 /opt/playwright-codegen/logs

# Fix permissions
sudo chmod -R 755 /opt/playwright-codegen
sudo chmod -R 644 /opt/playwright-codegen/.env.production
```

### Diagnostic Commands

```bash
# System information
uname -a
df -h
free -h
ps aux | grep -E '(docker|node|nginx)'

# Network diagnostics
ss -tlnp
netstat -rn
ping -c 4 8.8.8.8

# Docker diagnostics
docker version
docker-compose version
docker system df
docker system prune -f

# Application diagnostics
curl -v http://localhost:3000/health
docker exec app npm list
docker exec playwright-server playwright --version
```

## Security Considerations

### Production Security Checklist

- [ ] **Firewall Configuration**
  - [ ] UFW enabled with minimal required ports
  - [ ] SSH key-based authentication
  - [ ] Fail2Ban configured for intrusion prevention

- [ ] **SSL/TLS Configuration**
  - [ ] SSL certificates installed (Let's Encrypt recommended)
  - [ ] HTTPS redirect configured
  - [ ] Strong cipher suites enabled

- [ ] **Application Security**
  - [ ] Strong JWT and session secrets
  - [ ] Rate limiting enabled
  - [ ] CORS properly configured
  - [ ] Input validation implemented

- [ ] **Container Security**
  - [ ] Non-root user in containers
  - [ ] Minimal base images used
  - [ ] Regular image updates
  - [ ] Resource limits configured

- [ ] **Network Security**
  - [ ] Private Docker networks
  - [ ] IP whitelisting (if applicable)
  - [ ] VPN access (for sensitive environments)

### Security Hardening

#### Enable SSL/TLS
```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx

# Obtain certificate
sudo certbot --nginx -d your-domain.com

# Auto-renewal
sudo crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

#### Configure Fail2Ban
```bash
# Install Fail2Ban
sudo apt install fail2ban

# Configure
sudo tee /etc/fail2ban/jail.local > /dev/null <<EOF
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 3

[sshd]
enabled = true

[nginx-http-auth]
enabled = true
port = http,https
logpath = /var/log/nginx/error.log
EOF

sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

## Advanced Configuration

### High Availability Setup

For production environments requiring high availability:

#### Load Balancer Configuration
```yaml
# docker-compose.ha.yml
version: '3.8'
services:
  nginx-lb:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx-lb.conf:/etc/nginx/nginx.conf
    depends_on:
      - app1
      - app2

  app1:
    build: .
    environment:
      - NODE_ENV=production
      - INSTANCE_ID=app1

  app2:
    build: .
    environment:
      - NODE_ENV=production
      - INSTANCE_ID=app2
```

### Monitoring and Alerting

#### Prometheus and Grafana
```yaml
# Add to docker-compose.ubuntu.yml
  prometheus:
    image: prom/prometheus
    ports:
      - "9090:9090"
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml

  grafana:
    image: grafana/grafana
    ports:
      - "3001:3000"
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=admin
```

### Database Configuration

#### PostgreSQL Setup
```yaml
# Add to docker-compose.ubuntu.yml
  postgres:
    image: postgres:13
    environment:
      POSTGRES_DB: playwright_codegen
      POSTGRES_USER: playwright
      POSTGRES_PASSWORD: secure_password
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

volumes:
  postgres_data:
```

## Support and Resources

### Documentation
- [Playwright Documentation](https://playwright.dev/)
- [Docker Documentation](https://docs.docker.com/)
- [Ubuntu Server Guide](https://ubuntu.com/server/docs)
- [Nginx Documentation](https://nginx.org/en/docs/)

### Community Support
- [Playwright Discord](https://discord.gg/playwright-dev)
- [Stack Overflow](https://stackoverflow.com/questions/tagged/playwright)
- [GitHub Issues](https://github.com/microsoft/playwright/issues)

### Professional Support
For enterprise deployments, consider:
- Professional consulting services
- Managed hosting solutions
- Custom development and integration

---

## Conclusion

This guide provides a comprehensive approach to deploying the Playwright Codegen application on Ubuntu with remote Edge browser access. The deployment is production-ready with proper security, monitoring, and maintenance procedures.

For additional support or custom requirements, please refer to the troubleshooting section or seek professional assistance.

**Happy Testing! 🎭**