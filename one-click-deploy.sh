#!/bin/bash

# 🚀 ONE-CLICK UBUNTU DEPLOYMENT SCRIPT
# This script does EVERYTHING automatically - no manual steps needed!

set -e

# Colors for beautiful output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Configuration
APP_NAME="playwright-codegen"
APP_DIR="/opt/$APP_NAME"
SERVICE_USER="playwright"

# Function to print beautiful status messages
print_header() {
    echo -e "\n${PURPLE}================================${NC}"
    echo -e "${PURPLE}🚀 $1${NC}"
    echo -e "${PURPLE}================================${NC}\n"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Get server IP automatically
get_server_ip() {
    SERVER_IP=$(ip route get 8.8.8.8 | awk -F"src " 'NR==1{split($2,a," ");print a[1]}')
    if [ -z "$SERVER_IP" ]; then
        SERVER_IP=$(hostname -I | awk '{print $1}')
    fi
    echo $SERVER_IP
}

print_header "ONE-CLICK PLAYWRIGHT CODEGEN DEPLOYMENT"

# Check if running as root
if [[ $EUID -ne 0 ]]; then
   print_error "This script must be run as root (use sudo)"
   exit 1
fi

print_info "Starting automatic deployment..."

# Step 1: Update system
print_header "UPDATING UBUNTU SYSTEM"
apt update -y && apt upgrade -y
print_success "System updated successfully"

# Step 2: Install Docker
print_header "INSTALLING DOCKER"
if ! command -v docker &> /dev/null; then
    print_info "Installing Docker..."
    apt install -y apt-transport-https ca-certificates curl software-properties-common
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | apt-key add -
    add-apt-repository "deb [arch=amd64] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable"
    apt update -y
    apt install -y docker-ce docker-ce-cli containerd.io
    systemctl start docker
    systemctl enable docker
    print_success "Docker installed and started"
else
    print_success "Docker already installed"
fi

# Step 3: Install Docker Compose
print_header "INSTALLING DOCKER COMPOSE"
if ! command -v docker-compose &> /dev/null; then
    print_info "Installing Docker Compose..."
    curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    chmod +x /usr/local/bin/docker-compose
    print_success "Docker Compose installed"
else
    print_success "Docker Compose already installed"
fi

# Step 4: Create application directory
print_header "SETTING UP APPLICATION"
print_info "Creating application directory..."
mkdir -p $APP_DIR
cp -r * $APP_DIR/
cd $APP_DIR

# Step 5: Create service user
print_info "Creating service user..."
if ! id "$SERVICE_USER" &>/dev/null; then
    useradd -r -s /bin/false $SERVICE_USER
    print_success "Service user created"
else
    print_success "Service user already exists"
fi

# Step 6: Set permissions
print_info "Setting permissions..."
chown -R $SERVICE_USER:$SERVICE_USER $APP_DIR
chmod +x $APP_DIR/deploy-ubuntu.sh
print_success "Permissions set"

# Step 7: Configure environment
print_header "CONFIGURING ENVIRONMENT"
SERVER_IP=$(get_server_ip)
print_info "Detected server IP: $SERVER_IP"

# Create production environment file
cat > $APP_DIR/.env.production << EOF
# Production Environment Configuration
NODE_ENV=production
PORT=3000
HOST=0.0.0.0

# Application Configuration
APP_NAME=playwright-codegen
APP_VERSION=1.0.0

# Playwright Server Configuration
PLAYWRIGHT_SERVER_URL=ws://playwright-server:53333/playwright
PLAYWRIGHT_EXTERNAL_URL=ws://$SERVER_IP:53333/playwright

# Browser Configuration
BROWSER_TYPE=msedge
DEFAULT_BROWSER=msedge
BROWSER_TIMEOUT=30000
PLAYWRIGHT_HEADLESS=true

# Security Configuration
CORS_ORIGIN=*
ALLOWED_ORIGINS=http://localhost:*,https://localhost:*,http://*:3000,https://*:3000,http://$SERVER_IP:*,https://$SERVER_IP:*

# Database Configuration
DB_PATH=/app/data/database.sqlite
DB_BACKUP_PATH=/app/data/backups

# Logging Configuration
LOG_LEVEL=info
LOG_FILE=/app/logs/app.log

# Performance Configuration
MAX_CONCURRENT_SESSIONS=10
SESSION_TIMEOUT=300000
CLEANUP_INTERVAL=60000

# AI Services Configuration
AI_ENABLED=true
VISUAL_AI_ENABLED=true
HEALING_ENABLED=true
PREDICTIVE_HEALING_ENABLED=true

# Export Configuration
EXPORT_PATH=/app/exports
MAX_EXPORT_SIZE=100MB

# Health Check Configuration
HEALTH_CHECK_INTERVAL=30000
HEALTH_CHECK_TIMEOUT=5000
EOF

print_success "Environment configured with server IP: $SERVER_IP"

# Step 8: Configure firewall
print_header "CONFIGURING FIREWALL"
print_info "Opening required ports..."
ufw --force enable
ufw allow 22/tcp
ufw allow 3000/tcp
ufw allow 53333/tcp
ufw reload
print_success "Firewall configured (ports 3000, 53333 opened)"

# Step 9: Build and start application
print_header "BUILDING AND STARTING APPLICATION"
print_info "Building Docker images..."
cd $APP_DIR
docker-compose -f docker-compose.ubuntu.yml build --no-cache

print_info "Starting application services..."
docker-compose -f docker-compose.ubuntu.yml up -d

# Step 10: Wait for services to be ready
print_info "Waiting for services to start..."
sleep 30

# Step 11: Health check
print_header "PERFORMING HEALTH CHECKS"
print_info "Checking application health..."

# Check if containers are running
cd $APP_DIR
if docker-compose -f docker-compose.ubuntu.yml ps | grep -q "Up"; then
    print_success "Docker containers are running"
else
    print_error "Some containers failed to start"
    docker-compose -f docker-compose.ubuntu.yml logs
    exit 1
fi

# Check application health endpoint
if curl -f http://localhost:3000/health > /dev/null 2>&1; then
    print_success "Application health check passed"
else
    print_warning "Application health check failed, but containers are running"
fi

# Step 12: Create management scripts
print_header "CREATING MANAGEMENT SCRIPTS"

# Create start script
cat > $APP_DIR/start.sh << 'EOF'
#!/bin/bash
cd /opt/playwright-codegen
docker-compose -f docker-compose.ubuntu.yml up -d
echo "✅ Application started"
EOF

# Create stop script
cat > $APP_DIR/stop.sh << 'EOF'
#!/bin/bash
cd /opt/playwright-codegen
docker-compose -f docker-compose.ubuntu.yml down
echo "✅ Application stopped"
EOF

# Create restart script
cat > $APP_DIR/restart.sh << 'EOF'
#!/bin/bash
cd /opt/playwright-codegen
docker-compose -f docker-compose.ubuntu.yml restart
echo "✅ Application restarted"
EOF

# Create status script
cat > $APP_DIR/status.sh << 'EOF'
#!/bin/bash
cd /opt/playwright-codegen
echo "=== Container Status ==="
docker-compose -f docker-compose.ubuntu.yml ps
echo ""
echo "=== Application Health ==="
curl -s http://localhost:3000/health || echo "Health check failed"
echo ""
echo "=== Logs (last 20 lines) ==="
docker-compose -f docker-compose.ubuntu.yml logs --tail=20
EOF

# Make scripts executable
chmod +x $APP_DIR/*.sh
print_success "Management scripts created"

# Step 13: Create systemd service
print_header "CREATING SYSTEM SERVICE"
cat > /etc/systemd/system/playwright-codegen.service << EOF
[Unit]
Description=Playwright Codegen Application
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=$APP_DIR
ExecStart=/usr/local/bin/docker-compose -f docker-compose.ubuntu.yml up -d
ExecStop=/usr/local/bin/docker-compose -f docker-compose.ubuntu.yml down
TimeoutStartSec=0
User=root

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable playwright-codegen.service
print_success "System service created and enabled"

# Final success message
print_header "🎉 DEPLOYMENT COMPLETED SUCCESSFULLY! 🎉"

echo -e "${GREEN}"
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║                    🚀 DEPLOYMENT COMPLETE! 🚀                ║"
echo "╠══════════════════════════════════════════════════════════════╣"
echo "║                                                              ║"
echo "║  ✅ Docker installed and configured                          ║"
echo "║  ✅ Application built and started                            ║"
echo "║  ✅ Firewall configured                                      ║"
echo "║  ✅ System service created                                   ║"
echo "║  ✅ Management scripts ready                                 ║"
echo "║                                                              ║"
echo "║  🌐 Access your application at:                              ║"
echo "║     http://$SERVER_IP:3000                           ║"
echo "║                                                              ║"
echo "║  📋 Management Commands:                                     ║"
echo "║     $APP_DIR/start.sh    - Start application        ║"
echo "║     $APP_DIR/stop.sh     - Stop application         ║"
echo "║     $APP_DIR/restart.sh  - Restart application      ║"
echo "║     $APP_DIR/status.sh   - Check status             ║"
echo "║                                                              ║"
echo "║  🔧 System Service:                                          ║"
echo "║     systemctl start playwright-codegen                      ║"
echo "║     systemctl stop playwright-codegen                       ║"
echo "║     systemctl status playwright-codegen                     ║"
echo "║                                                              ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

print_success "🎉 ONE-CLICK DEPLOYMENT COMPLETED! Your Playwright Codegen application is ready!"
print_info "🌐 Open your browser and go to: http://$SERVER_IP:3000"