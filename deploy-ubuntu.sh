#!/bin/bash

# Ubuntu Deployment Script for Playwright Codegen Application
# This script sets up the application on Ubuntu server for remote access

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
APP_NAME="playwright-codegen"
APP_DIR="/opt/$APP_NAME"
SERVICE_USER="playwright"
DOCKER_COMPOSE_FILE="docker-compose.ubuntu.yml"

echo -e "${BLUE}🚀 Starting Ubuntu Deployment for Playwright Codegen Application${NC}"

# Function to print status
print_status() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Check if running as root
if [[ $EUID -ne 0 ]]; then
   print_error "This script must be run as root (use sudo)"
   exit 1
fi

print_status "Updating Ubuntu system packages..."
apt update && apt upgrade -y

print_status "Installing required system packages..."
apt install -y \
    curl \
    wget \
    git \
    unzip \
    software-properties-common \
    apt-transport-https \
    ca-certificates \
    gnupg \
    lsb-release \
    ufw \
    htop \
    nano

# Install Docker
print_status "Installing Docker..."
if ! command -v docker &> /dev/null; then
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | tee /etc/apt/sources.list.d/docker.list > /dev/null
    apt update
    apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
    systemctl enable docker
    systemctl start docker
    print_status "Docker installed successfully"
else
    print_status "Docker already installed"
fi

# Install Docker Compose (standalone)
print_status "Installing Docker Compose..."
if ! command -v docker-compose &> /dev/null; then
    curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    chmod +x /usr/local/bin/docker-compose
    print_status "Docker Compose installed successfully"
else
    print_status "Docker Compose already installed"
fi

# Create service user
print_status "Creating service user..."
if ! id "$SERVICE_USER" &>/dev/null; then
    useradd -r -s /bin/bash -d $APP_DIR -m $SERVICE_USER
    usermod -aG docker $SERVICE_USER
    print_status "Service user '$SERVICE_USER' created"
else
    print_status "Service user '$SERVICE_USER' already exists"
fi

# Create application directory
print_status "Setting up application directory..."
mkdir -p $APP_DIR
chown -R $SERVICE_USER:$SERVICE_USER $APP_DIR

# Configure firewall
print_status "Configuring firewall..."
ufw --force enable
ufw allow ssh
ufw allow 3000/tcp comment "Playwright Codegen App"
ufw allow 53333/tcp comment "Playwright WebSocket Server"
ufw allow 80/tcp comment "HTTP"
ufw allow 443/tcp comment "HTTPS"
print_status "Firewall configured"

# Create environment file
print_status "Creating environment configuration..."
cat > $APP_DIR/.env.production << EOF
# Application Configuration
NODE_ENV=production
PORT=3000
HOST=0.0.0.0

# Playwright Server Configuration
PLAYWRIGHT_SERVER_URL=ws://playwright-server:53333/playwright
BROWSER_TYPE=msedge

# CORS Configuration
CORS_ORIGIN=*
ALLOWED_ORIGINS=http://localhost:*,https://localhost:*,http://*:3000,https://*:3000

# Security Configuration
JWT_SECRET=$(openssl rand -hex 32)
API_KEY_REQUIRED=false
RATE_LIMITING=true

# Database Configuration (if using PostgreSQL)
DB_TYPE=sqlite
DB_PATH=/app/data/database.sqlite

# Logging
LOG_LEVEL=info
LOG_FILE=/app/logs/application.log

# Feature Flags
AI_ENABLED=true
HEALING_ENABLED=true
CODEGEN_ENABLED=true
EOF

chown $SERVICE_USER:$SERVICE_USER $APP_DIR/.env.production
print_status "Environment file created"

# Create directories
print_status "Creating application directories..."
mkdir -p $APP_DIR/{logs,data,recordings,test-results,uploads}
chown -R $SERVICE_USER:$SERVICE_USER $APP_DIR

# Create systemd service
print_status "Creating systemd service..."
cat > /etc/systemd/system/$APP_NAME.service << EOF
[Unit]
Description=Playwright Codegen Application
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=$APP_DIR
User=$SERVICE_USER
Group=$SERVICE_USER
ExecStart=/usr/local/bin/docker-compose -f $DOCKER_COMPOSE_FILE up -d
ExecStop=/usr/local/bin/docker-compose -f $DOCKER_COMPOSE_FILE down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable $APP_NAME.service
print_status "Systemd service created"

# Create nginx configuration (if needed)
print_status "Creating nginx configuration..."
mkdir -p $APP_DIR/nginx
cat > $APP_DIR/nginx/nginx.conf << EOF
events {
    worker_connections 1024;
}

http {
    upstream app {
        server app:3000;
    }

    upstream playwright {
        server playwright-server:53333;
    }

    server {
        listen 80;
        server_name _;

        # Main application
        location / {
            proxy_pass http://app;
            proxy_http_version 1.1;
            proxy_set_header Upgrade \$http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host \$host;
            proxy_set_header X-Real-IP \$remote_addr;
            proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto \$scheme;
            proxy_cache_bypass \$http_upgrade;
        }

        # Playwright WebSocket
        location /playwright {
            proxy_pass http://playwright;
            proxy_http_version 1.1;
            proxy_set_header Upgrade \$http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header Host \$host;
            proxy_set_header X-Real-IP \$remote_addr;
            proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto \$scheme;
        }
    }
}
EOF

chown -R $SERVICE_USER:$SERVICE_USER $APP_DIR/nginx
print_status "Nginx configuration created"

# Create deployment helper scripts
print_status "Creating helper scripts..."

# Start script
cat > $APP_DIR/start.sh << 'EOF'
#!/bin/bash
cd /opt/playwright-codegen
docker-compose -f docker-compose.ubuntu.yml up -d
echo "Application started. Access at: http://$(hostname -I | awk '{print $1}'):3000"
EOF

# Stop script
cat > $APP_DIR/stop.sh << 'EOF'
#!/bin/bash
cd /opt/playwright-codegen
docker-compose -f docker-compose.ubuntu.yml down
echo "Application stopped"
EOF

# Status script
cat > $APP_DIR/status.sh << 'EOF'
#!/bin/bash
cd /opt/playwright-codegen
echo "=== Docker Containers ==="
docker-compose -f docker-compose.ubuntu.yml ps
echo ""
echo "=== System Resources ==="
docker stats --no-stream
echo ""
echo "=== Application Logs ==="
docker-compose -f docker-compose.ubuntu.yml logs --tail=20
EOF

# Update script
cat > $APP_DIR/update.sh << 'EOF'
#!/bin/bash
cd /opt/playwright-codegen
echo "Stopping application..."
docker-compose -f docker-compose.ubuntu.yml down
echo "Pulling latest images..."
docker-compose -f docker-compose.ubuntu.yml pull
echo "Starting application..."
docker-compose -f docker-compose.ubuntu.yml up -d
echo "Update completed"
EOF

chmod +x $APP_DIR/*.sh
chown $SERVICE_USER:$SERVICE_USER $APP_DIR/*.sh
print_status "Helper scripts created"

# Get server IP
SERVER_IP=$(hostname -I | awk '{print $1}')

print_status "Deployment completed successfully!"
echo ""
echo -e "${BLUE}📋 Deployment Summary:${NC}"
echo -e "   • Application Directory: $APP_DIR"
echo -e "   • Service User: $SERVICE_USER"
echo -e "   • Docker Compose File: $DOCKER_COMPOSE_FILE"
echo -e "   • Server IP: $SERVER_IP"
echo ""
echo -e "${BLUE}🌐 Access Information:${NC}"
echo -e "   • Web Application: http://$SERVER_IP:3000"
echo -e "   • Playwright WebSocket: ws://$SERVER_IP:53333/playwright"
echo -e "   • Health Check: http://$SERVER_IP:3000/health"
echo ""
echo -e "${BLUE}🔧 Management Commands:${NC}"
echo -e "   • Start: sudo systemctl start $APP_NAME"
echo -e "   • Stop: sudo systemctl stop $APP_NAME"
echo -e "   • Status: sudo systemctl status $APP_NAME"
echo -e "   • Logs: sudo journalctl -u $APP_NAME -f"
echo ""
echo -e "${BLUE}📁 Helper Scripts (in $APP_DIR):${NC}"
echo -e "   • ./start.sh - Start the application"
echo -e "   • ./stop.sh - Stop the application"
echo -e "   • ./status.sh - Check application status"
echo -e "   • ./update.sh - Update application"
echo ""
echo -e "${YELLOW}⚠️  Next Steps:${NC}"
echo -e "   1. Copy your application code to: $APP_DIR"
echo -e "   2. Copy the docker-compose.ubuntu.yml file to: $APP_DIR"
echo -e "   3. Run: sudo systemctl start $APP_NAME"
echo -e "   4. Configure your local client to connect to: http://$SERVER_IP:3000"
echo ""
echo -e "${GREEN}✅ Ubuntu deployment setup completed!${NC}"