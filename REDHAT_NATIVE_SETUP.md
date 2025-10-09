# RedHat Native Setup Guide (No Docker)

This guide provides instructions for deploying the AI Playwright Testing Suite directly on Red Hat Enterprise Linux without Docker containers.

## 🚀 Quick Start

### Prerequisites
- Red Hat Enterprise Linux 8+ or CentOS 8+
- Root access to the server
- Minimum 2GB RAM and 5GB disk space
- Internet connectivity for package downloads

### One-Command Installation

```bash
# Download and run the native deployment script
curl -fsSL https://raw.githubusercontent.com/your-repo/project/main/scripts/deploy-redhat-native.sh | sudo bash
```

Or manually:

```bash
# Make the script executable
chmod +x scripts/deploy-redhat-native.sh

# Run as root
sudo ./scripts/deploy-redhat-native.sh
```

## 📋 What Gets Installed

### System Components
- **Node.js 18.x** - JavaScript runtime
- **npm** - Package manager
- **nginx** - Web server and reverse proxy
- **SQLite** - Database
- **systemd services** - Service management
- **firewalld** - Firewall configuration

### Application Services
- **Backend Service** (`codegen-ai-suite-backend`)
  - Runs on port 3001
  - Handles API requests and test generation
  - Manages database operations

- **Frontend Service** (`codegen-ai-suite-frontend`)
  - Runs on port 5173
  - Serves the React application
  - Provides the user interface

- **Nginx Proxy**
  - Runs on port 80
  - Routes requests to appropriate services
  - Handles static file serving

## 🔧 Manual Installation Steps

If you prefer to install manually or need to customize the installation:

### 1. Install System Dependencies

```bash
# Update system
sudo dnf update -y

# Install required packages
sudo dnf install -y curl wget git nginx sqlite openssl firewalld logrotate
```

### 2. Install Node.js

```bash
# Add NodeSource repository
curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -

# Install Node.js and npm
sudo dnf install -y nodejs

# Verify installation
node --version
npm --version
```

### 3. Create Service User

```bash
# Create dedicated user for the application
sudo useradd -r -s /bin/false -d /opt/codegen-ai-suite codegen
```

### 4. Setup Application

```bash
# Create directories
sudo mkdir -p /opt/codegen-ai-suite
sudo mkdir -p /var/log/codegen-ai-suite
sudo mkdir -p /var/lib/codegen-ai-suite/{exports,reports,database}

# Copy application files
sudo cp -r . /opt/codegen-ai-suite/

# Set ownership
sudo chown -R codegen:codegen /opt/codegen-ai-suite /var/log/codegen-ai-suite /var/lib/codegen-ai-suite

# Install dependencies
cd /opt/codegen-ai-suite
sudo -u codegen npm install --production
sudo -u codegen npm run build
```

### 5. Configure Environment

```bash
# Create environment file
sudo tee /opt/codegen-ai-suite/.env << EOF
NODE_ENV=production
PORT=3001
VITE_PORT=5173
DATABASE_PATH=/var/lib/codegen-ai-suite/database/codegen.db
EXPORTS_DIR=/var/lib/codegen-ai-suite/exports
REPORTS_DIR=/var/lib/codegen-ai-suite/reports
LOG_LEVEL=info
EOF

sudo chown codegen:codegen /opt/codegen-ai-suite/.env
sudo chmod 600 /opt/codegen-ai-suite/.env
```

### 6. Create Systemd Services

**Backend Service:**
```bash
sudo tee /etc/systemd/system/codegen-ai-suite-backend.service << EOF
[Unit]
Description=AI Playwright Testing Suite Backend
After=network.target

[Service]
Type=simple
User=codegen
Group=codegen
WorkingDirectory=/opt/codegen-ai-suite
Environment=NODE_ENV=production
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=codegen-ai-suite-backend

[Install]
WantedBy=multi-user.target
EOF
```

**Frontend Service:**
```bash
# Install serve globally
sudo npm install -g serve

sudo tee /etc/systemd/system/codegen-ai-suite-frontend.service << EOF
[Unit]
Description=AI Playwright Testing Suite Frontend
After=network.target

[Service]
Type=simple
User=codegen
Group=codegen
WorkingDirectory=/opt/codegen-ai-suite
ExecStart=/usr/bin/serve -s dist -l 5173
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=codegen-ai-suite-frontend

[Install]
WantedBy=multi-user.target
EOF
```

### 7. Configure Nginx

```bash
sudo tee /etc/nginx/conf.d/codegen-ai-suite.conf << EOF
server {
    listen 80;
    server_name _;
    
    # Frontend
    location / {
        proxy_pass http://localhost:5173;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
    
    # Backend API
    location /api/ {
        proxy_pass http://localhost:3001/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
    
    # Health check
    location /health {
        proxy_pass http://localhost:3001/health;
        access_log off;
    }
}
EOF

# Test nginx configuration
sudo nginx -t
```

### 8. Configure Firewall

```bash
# Start and enable firewall
sudo systemctl start firewalld
sudo systemctl enable firewalld

# Open required ports
sudo firewall-cmd --permanent --add-port=80/tcp
sudo firewall-cmd --permanent --add-port=443/tcp
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --reload
```

### 9. Start Services

```bash
# Reload systemd
sudo systemctl daemon-reload

# Enable services
sudo systemctl enable codegen-ai-suite-backend
sudo systemctl enable codegen-ai-suite-frontend
sudo systemctl enable nginx

# Start services
sudo systemctl start codegen-ai-suite-backend
sudo systemctl start codegen-ai-suite-frontend
sudo systemctl start nginx
```

## 🔍 Verification

### Check Service Status
```bash
# Check all services
sudo systemctl status codegen-ai-suite-backend
sudo systemctl status codegen-ai-suite-frontend
sudo systemctl status nginx

# Check if services are listening on correct ports
sudo ss -tlnp | grep -E ':(80|3001|5173)'
```

### Health Checks
```bash
# Backend health check
curl http://localhost:3001/health

# Frontend accessibility
curl http://localhost/

# Full application test
curl -I http://$(hostname)/
```

## 🛠️ Service Management

### Start/Stop Services
```bash
# Start all services
sudo systemctl start codegen-ai-suite-backend codegen-ai-suite-frontend nginx

# Stop all services
sudo systemctl stop codegen-ai-suite-backend codegen-ai-suite-frontend nginx

# Restart services
sudo systemctl restart codegen-ai-suite-backend codegen-ai-suite-frontend nginx
```

### View Logs
```bash
# Backend logs
sudo journalctl -u codegen-ai-suite-backend -f

# Frontend logs
sudo journalctl -u codegen-ai-suite-frontend -f

# Nginx logs
sudo journalctl -u nginx -f

# All application logs
sudo journalctl -u codegen-ai-suite-* -f
```

## 📊 Monitoring

### System Resources
```bash
# Check memory usage
free -h

# Check disk usage
df -h

# Check CPU usage
top -p $(pgrep -f "node|nginx")
```

### Application Metrics
```bash
# Check process status
ps aux | grep -E "(node|nginx)"

# Check network connections
sudo netstat -tlnp | grep -E ':(80|3001|5173)'

# Check application logs for errors
sudo journalctl -u codegen-ai-suite-* --since "1 hour ago" | grep -i error
```

## 🔧 Troubleshooting

### Common Issues

**Services won't start:**
```bash
# Check service status
sudo systemctl status codegen-ai-suite-backend

# Check logs for errors
sudo journalctl -u codegen-ai-suite-backend -n 50

# Check file permissions
ls -la /opt/codegen-ai-suite/
```

**Port conflicts:**
```bash
# Check what's using the ports
sudo ss -tlnp | grep -E ':(80|3001|5173)'

# Kill conflicting processes if needed
sudo pkill -f "process-name"
```

**Database issues:**
```bash
# Check database file permissions
ls -la /var/lib/codegen-ai-suite/database/

# Check if database is accessible
sqlite3 /var/lib/codegen-ai-suite/database/codegen.db ".tables"
```

**Nginx configuration issues:**
```bash
# Test nginx configuration
sudo nginx -t

# Reload nginx configuration
sudo systemctl reload nginx
```

## 🔒 Security Considerations

### SSL/HTTPS Setup
```bash
# Install certbot for Let's Encrypt
sudo dnf install -y certbot python3-certbot-nginx

# Get SSL certificate
sudo certbot --nginx -d your-domain.com

# Auto-renewal
sudo systemctl enable certbot-renew.timer
```

### Firewall Rules
```bash
# View current rules
sudo firewall-cmd --list-all

# Add specific IP restrictions if needed
sudo firewall-cmd --permanent --add-rich-rule="rule family='ipv4' source address='192.168.1.0/24' port protocol='tcp' port='80' accept"
```

## 📈 Performance Optimization

### Node.js Optimization
```bash
# Increase Node.js memory limit if needed
# Edit systemd service file and add:
# Environment=NODE_OPTIONS="--max-old-space-size=2048"
```

### Nginx Optimization
```bash
# Add to nginx configuration for better performance
# worker_processes auto;
# worker_connections 1024;
# gzip on;
# gzip_types text/plain application/json application/javascript text/css;
```

## 🔄 Updates and Maintenance

### Application Updates
```bash
# Stop services
sudo systemctl stop codegen-ai-suite-backend codegen-ai-suite-frontend

# Backup current version
sudo cp -r /opt/codegen-ai-suite /opt/codegen-ai-suite.backup.$(date +%Y%m%d)

# Update code
cd /opt/codegen-ai-suite
sudo -u codegen git pull origin main
sudo -u codegen npm install --production
sudo -u codegen npm run build

# Start services
sudo systemctl start codegen-ai-suite-backend codegen-ai-suite-frontend
```

### System Maintenance
```bash
# Update system packages
sudo dnf update -y

# Clean up old logs
sudo journalctl --vacuum-time=30d

# Check disk space
df -h
```

## 📞 Support

If you encounter issues:

1. Check the logs: `sudo journalctl -u codegen-ai-suite-* -f`
2. Verify service status: `sudo systemctl status codegen-ai-suite-*`
3. Test connectivity: `curl http://localhost:3001/health`
4. Check firewall: `sudo firewall-cmd --list-all`

For additional support, refer to the main project documentation or create an issue in the project repository.