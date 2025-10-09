#!/bin/bash

# Red Hat Native Deployment Script (No Docker)
# Deploys the AI Playwright Testing Suite directly on Red Hat Enterprise Linux

set -e  # Exit on any error

# Configuration
PROJECT_NAME="codegen-ai-suite"
PROJECT_DIR="/opt/${PROJECT_NAME}"
SERVICE_USER="codegen"
BACKEND_PORT="3001"
FRONTEND_PORT="5173"
LOG_DIR="/var/log/${PROJECT_NAME}"
DATA_DIR="/var/lib/${PROJECT_NAME}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
    exit 1
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Check if running as root
check_root() {
    if [[ $EUID -ne 0 ]]; then
        error "This script must be run as root for system-wide installation"
    fi
}

# Check system requirements
check_requirements() {
    log "Checking system requirements..."
    
    # Check Red Hat version
    if ! grep -q "Red Hat" /etc/redhat-release 2>/dev/null; then
        warning "This script is optimized for Red Hat Enterprise Linux"
    fi
    
    # Check available memory (minimum 2GB)
    MEMORY_KB=$(grep MemTotal /proc/meminfo | awk '{print $2}')
    MEMORY_GB=$((MEMORY_KB / 1024 / 1024))
    if [ $MEMORY_GB -lt 2 ]; then
        error "Minimum 2GB RAM required. Found: ${MEMORY_GB}GB"
    fi
    
    # Check available disk space (minimum 5GB)
    DISK_SPACE=$(df / | awk 'NR==2 {print $4}')
    DISK_SPACE_GB=$((DISK_SPACE / 1024 / 1024))
    if [ $DISK_SPACE_GB -lt 5 ]; then
        error "Minimum 5GB free disk space required. Found: ${DISK_SPACE_GB}GB"
    fi
    
    success "System requirements check passed"
}

# Install Node.js and npm
install_nodejs() {
    log "Installing Node.js and npm..."
    
    if command -v node &> /dev/null; then
        NODE_VERSION=$(node --version)
        log "Node.js already installed: $NODE_VERSION"
    else
        # Install Node.js 18.x from NodeSource repository
        curl -fsSL https://rpm.nodesource.com/setup_18.x | bash -
        dnf install -y nodejs
        
        success "Node.js installed successfully"
    fi
    
    # Verify installation
    node --version
    npm --version
}

# Install system dependencies
install_dependencies() {
    log "Installing system dependencies..."
    
    # Update system
    dnf update -y
    
    # Install required packages
    dnf install -y \
        curl \
        wget \
        git \
        nginx \
        sqlite \
        openssl \
        firewalld \
        logrotate \
        rsync
    
    success "System dependencies installed"
}

# Create service user
create_service_user() {
    log "Creating service user..."
    
    if id "$SERVICE_USER" &>/dev/null; then
        log "User $SERVICE_USER already exists"
    else
        useradd -r -s /bin/false -d "$PROJECT_DIR" "$SERVICE_USER"
        success "Service user $SERVICE_USER created"
    fi
}

# Create directories
create_directories() {
    log "Creating project directories..."
    
    mkdir -p "$PROJECT_DIR"
    mkdir -p "$LOG_DIR"
    mkdir -p "$DATA_DIR"
    mkdir -p "$DATA_DIR/exports"
    mkdir -p "$DATA_DIR/reports"
    mkdir -p "$DATA_DIR/database"
    
    # Set ownership
    chown -R "$SERVICE_USER:$SERVICE_USER" "$PROJECT_DIR" "$LOG_DIR" "$DATA_DIR"
    chmod 755 "$PROJECT_DIR" "$LOG_DIR" "$DATA_DIR"
    
    success "Directories created"
}

# Deploy application code
deploy_application() {
    log "Deploying application code..."
    
    # Get the script directory to find the project root
    SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
    
    log "Copying files from: $PROJECT_ROOT"
    log "Copying files to: $PROJECT_DIR"
    
    # Ensure we have the package.json file
    if [ ! -f "$PROJECT_ROOT/package.json" ]; then
        error "package.json not found in $PROJECT_ROOT"
    fi
    
    # Copy application files (exclude .git, node_modules, and other unnecessary files)
    rsync -av --exclude='.git' --exclude='node_modules' --exclude='dist' --exclude='*.log' \
          --exclude='.env' --exclude='reports' --exclude='exports' \
          "$PROJECT_ROOT/" "$PROJECT_DIR/"
    
    # Verify package.json was copied
    if [ ! -f "$PROJECT_DIR/package.json" ]; then
        error "Failed to copy package.json to $PROJECT_DIR"
    fi
    
    log "Package.json successfully copied to $PROJECT_DIR"
    
    # Set ownership
    chown -R "$SERVICE_USER:$SERVICE_USER" "$PROJECT_DIR"
    
    # Install dependencies as service user
    cd "$PROJECT_DIR"
    log "Installing npm dependencies in $PROJECT_DIR"
    sudo -u "$SERVICE_USER" npm install --production
    
    # Build frontend
    log "Building frontend application"
    sudo -u "$SERVICE_USER" npm run build
    
    success "Application deployed"
}

# Configure environment
setup_environment() {
    log "Setting up environment configuration..."
    
    cat > "$PROJECT_DIR/.env" << EOF
NODE_ENV=production
PORT=$BACKEND_PORT
VITE_PORT=$FRONTEND_PORT
DATABASE_PATH=$DATA_DIR/database/codegen.db
EXPORTS_DIR=$DATA_DIR/exports
REPORTS_DIR=$DATA_DIR/reports
LOG_LEVEL=info
EOF
    
    chown "$SERVICE_USER:$SERVICE_USER" "$PROJECT_DIR/.env"
    chmod 600 "$PROJECT_DIR/.env"
    
    success "Environment configured"
}

# Create systemd services
create_systemd_services() {
    log "Creating systemd services..."
    
    # Backend service
    cat > /etc/systemd/system/${PROJECT_NAME}-backend.service << EOF
[Unit]
Description=AI Playwright Testing Suite Backend
After=network.target

[Service]
Type=simple
User=$SERVICE_USER
Group=$SERVICE_USER
WorkingDirectory=$PROJECT_DIR
Environment=NODE_ENV=production
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=${PROJECT_NAME}-backend

[Install]
WantedBy=multi-user.target
EOF

    # Frontend service (using serve to serve built files)
    npm install -g serve
    
    cat > /etc/systemd/system/${PROJECT_NAME}-frontend.service << EOF
[Unit]
Description=AI Playwright Testing Suite Frontend
After=network.target

[Service]
Type=simple
User=$SERVICE_USER
Group=$SERVICE_USER
WorkingDirectory=$PROJECT_DIR
ExecStart=/usr/bin/serve -s dist -l $FRONTEND_PORT
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=${PROJECT_NAME}-frontend

[Install]
WantedBy=multi-user.target
EOF
    
    # Reload systemd
    systemctl daemon-reload
    
    success "Systemd services created"
}

# Configure nginx
configure_nginx() {
    log "Configuring nginx..."
    
    cat > /etc/nginx/conf.d/${PROJECT_NAME}.conf << EOF
server {
    listen 80;
    server_name _;
    
    # Frontend
    location / {
        proxy_pass http://localhost:$FRONTEND_PORT;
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
        proxy_pass http://localhost:$BACKEND_PORT/;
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
        proxy_pass http://localhost:$BACKEND_PORT/health;
        access_log off;
    }
}
EOF
    
    # Test nginx configuration
    nginx -t
    
    success "Nginx configured"
}

# Setup firewall
setup_firewall() {
    log "Configuring firewall..."
    
    systemctl start firewalld
    systemctl enable firewalld
    
    # Open required ports
    firewall-cmd --permanent --add-port=80/tcp
    firewall-cmd --permanent --add-port=443/tcp
    firewall-cmd --permanent --add-service=http
    firewall-cmd --permanent --add-service=https
    firewall-cmd --reload
    
    success "Firewall configured"
}

# Setup log rotation
setup_logging() {
    log "Setting up log rotation..."
    
    cat > /etc/logrotate.d/${PROJECT_NAME} << EOF
$LOG_DIR/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 $SERVICE_USER $SERVICE_USER
    postrotate
        systemctl reload ${PROJECT_NAME}-backend ${PROJECT_NAME}-frontend
    endscript
}
EOF
    
    success "Log rotation configured"
}

# Start services
start_services() {
    log "Starting services..."
    
    # Enable and start services
    systemctl enable ${PROJECT_NAME}-backend
    systemctl enable ${PROJECT_NAME}-frontend
    systemctl enable nginx
    
    systemctl start ${PROJECT_NAME}-backend
    systemctl start ${PROJECT_NAME}-frontend
    systemctl start nginx
    
    success "Services started"
}

# Health check
health_check() {
    log "Performing health check..."
    
    # Wait for services to start
    sleep 10
    
    # Check backend
    if curl -f http://localhost:$BACKEND_PORT/health &> /dev/null; then
        success "Backend service is healthy"
    else
        error "Backend service health check failed"
    fi
    
    # Check frontend through nginx
    if curl -f http://localhost/ &> /dev/null; then
        success "Frontend service is accessible"
    else
        warning "Frontend service may not be fully ready"
    fi
    
    # Check service status
    systemctl is-active ${PROJECT_NAME}-backend
    systemctl is-active ${PROJECT_NAME}-frontend
    systemctl is-active nginx
}

# Create management scripts
create_management_scripts() {
    log "Creating management scripts..."
    
    # Status script
    cat > /usr/local/bin/${PROJECT_NAME}-status << 'EOF'
#!/bin/bash
echo "=== AI Playwright Testing Suite Status ==="
echo "Backend Service:"
systemctl status codegen-ai-suite-backend --no-pager -l
echo ""
echo "Frontend Service:"
systemctl status codegen-ai-suite-frontend --no-pager -l
echo ""
echo "Nginx Service:"
systemctl status nginx --no-pager -l
echo ""
echo "Ports:"
ss -tlnp | grep -E ':(80|3001|5173)'
EOF
    
    chmod +x /usr/local/bin/${PROJECT_NAME}-status
    
    success "Management scripts created"
}

# Main deployment function
main() {
    log "Starting Red Hat native deployment for AI Playwright Testing Suite"
    
    check_root
    check_requirements
    install_dependencies
    install_nodejs
    create_service_user
    create_directories
    deploy_application
    setup_environment
    create_systemd_services
    configure_nginx
    setup_firewall
    setup_logging
    start_services
    health_check
    create_management_scripts
    
    success "Native deployment completed successfully!"
    
    echo ""
    echo "=== Deployment Summary ==="
    echo "• Application URL: http://$(hostname)"
    echo "• Backend API: http://$(hostname)/api/"
    echo "• Health Check: http://$(hostname)/health"
    echo "• Status: ${PROJECT_NAME}-status"
    echo "• Logs: journalctl -u ${PROJECT_NAME}-backend -f"
    echo "• Stop: systemctl stop ${PROJECT_NAME}-backend ${PROJECT_NAME}-frontend"
    echo "• Start: systemctl start ${PROJECT_NAME}-backend ${PROJECT_NAME}-frontend"
    echo ""
    echo "Service Management:"
    echo "• Backend: systemctl [start|stop|restart|status] ${PROJECT_NAME}-backend"
    echo "• Frontend: systemctl [start|stop|restart|status] ${PROJECT_NAME}-frontend"
    echo "• Nginx: systemctl [start|stop|restart|status] nginx"
    echo ""
    echo "Next steps:"
    echo "1. Configure SSL certificate for HTTPS"
    echo "2. Update Chrome extension to point to this server"
    echo "3. Test all functionality"
}

# Run main function
main "$@"