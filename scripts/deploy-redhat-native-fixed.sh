#!/bin/bash

# Red Hat Native Deployment Script (No Docker) - FIXED VERSION
# Deploys the AI Playwright Testing Suite directly on Red Hat Enterprise Linux
# This version fixes the npm ENOENT package.json error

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

# Deploy application code - FIXED VERSION
deploy_application() {
    log "Deploying application code..."
    
    # Get the script directory to find the project root
    SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
    
    log "Script location: $SCRIPT_DIR"
    log "Project root: $PROJECT_ROOT"
    log "Target directory: $PROJECT_DIR"
    
    # Ensure we have the package.json file
    if [ ! -f "$PROJECT_ROOT/package.json" ]; then
        error "package.json not found in $PROJECT_ROOT. Please run this script from the project directory or ensure package.json exists."
    fi
    
    log "Found package.json at: $PROJECT_ROOT/package.json"
    
    # Copy application files (exclude .git, node_modules, and other unnecessary files)
    log "Copying application files..."
    rsync -av --progress \
          --exclude='.git' \
          --exclude='node_modules' \
          --exclude='dist' \
          --exclude='*.log' \
          --exclude='.env' \
          --exclude='reports' \
          --exclude='exports' \
          --exclude='.npm' \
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
    
    # Clear npm cache first
    sudo -u "$SERVICE_USER" npm cache clean --force
    
    # Install dependencies
    sudo -u "$SERVICE_USER" npm install --production --no-optional
    
    # Build frontend
    log "Building frontend application"
    sudo -u "$SERVICE_USER" npm run build
    
    success "Application deployed successfully"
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
        proxy_pass http://localhost:$BACKEND_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
    
    # Static files
    location /exports/ {
        alias $DATA_DIR/exports/;
        autoindex on;
    }
    
    location /reports/ {
        alias $DATA_DIR/reports/;
        autoindex on;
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
    
    systemctl enable firewalld
    systemctl start firewalld
    
    # Allow HTTP traffic
    firewall-cmd --permanent --add-service=http
    firewall-cmd --permanent --add-service=https
    
    # Allow custom ports if needed
    firewall-cmd --permanent --add-port=$BACKEND_PORT/tcp
    firewall-cmd --permanent --add-port=$FRONTEND_PORT/tcp
    
    firewall-cmd --reload
    
    success "Firewall configured"
}

# Setup log rotation
setup_logrotation() {
    log "Setting up log rotation..."
    
    cat > /etc/logrotate.d/${PROJECT_NAME} << EOF
$LOG_DIR/*.log {
    daily
    missingok
    rotate 52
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
    systemctl enable nginx
    systemctl enable ${PROJECT_NAME}-backend
    systemctl enable ${PROJECT_NAME}-frontend
    
    systemctl start nginx
    systemctl start ${PROJECT_NAME}-backend
    systemctl start ${PROJECT_NAME}-frontend
    
    success "Services started"
}

# Health check
health_check() {
    log "Performing health check..."
    
    sleep 10  # Wait for services to start
    
    # Check backend
    if curl -f http://localhost:$BACKEND_PORT/api/health &>/dev/null; then
        success "Backend is healthy"
    else
        warning "Backend health check failed"
    fi
    
    # Check frontend
    if curl -f http://localhost:$FRONTEND_PORT &>/dev/null; then
        success "Frontend is healthy"
    else
        warning "Frontend health check failed"
    fi
    
    # Check nginx
    if curl -f http://localhost &>/dev/null; then
        success "Nginx is serving requests"
    else
        warning "Nginx health check failed"
    fi
}

# Create management scripts
create_management_scripts() {
    log "Creating management scripts..."
    
    # Start script
    cat > /usr/local/bin/${PROJECT_NAME}-start << 'EOF'
#!/bin/bash
systemctl start codegen-ai-suite-backend codegen-ai-suite-frontend nginx
echo "Services started"
EOF
    
    # Stop script
    cat > /usr/local/bin/${PROJECT_NAME}-stop << 'EOF'
#!/bin/bash
systemctl stop codegen-ai-suite-backend codegen-ai-suite-frontend
echo "Services stopped"
EOF
    
    # Status script
    cat > /usr/local/bin/${PROJECT_NAME}-status << 'EOF'
#!/bin/bash
echo "=== Service Status ==="
systemctl status codegen-ai-suite-backend codegen-ai-suite-frontend nginx
echo ""
echo "=== Port Status ==="
netstat -tlnp | grep -E ':(3001|5173|80)'
EOF
    
    # Make scripts executable
    chmod +x /usr/local/bin/${PROJECT_NAME}-{start,stop,status}
    
    success "Management scripts created"
}

# Main installation function
main() {
    log "Starting Red Hat Native Deployment..."
    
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
    setup_logrotation
    start_services
    health_check
    create_management_scripts
    
    success "Deployment completed successfully!"
    
    echo ""
    echo "=== Deployment Summary ==="
    echo "Project Directory: $PROJECT_DIR"
    echo "Service User: $SERVICE_USER"
    echo "Backend Port: $BACKEND_PORT"
    echo "Frontend Port: $FRONTEND_PORT"
    echo "Web Interface: http://$(hostname -I | awk '{print $1}')"
    echo ""
    echo "=== Management Commands ==="
    echo "Start services: ${PROJECT_NAME}-start"
    echo "Stop services: ${PROJECT_NAME}-stop"
    echo "Check status: ${PROJECT_NAME}-status"
    echo ""
    echo "=== Log Files ==="
    echo "Backend logs: journalctl -u ${PROJECT_NAME}-backend -f"
    echo "Frontend logs: journalctl -u ${PROJECT_NAME}-frontend -f"
    echo "Nginx logs: /var/log/nginx/"
}

# Run main function
main "$@"