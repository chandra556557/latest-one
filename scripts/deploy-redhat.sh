#!/bin/bash

# Red Hat Production Deployment Script
# Deploys the AI Playwright Testing Suite on Red Hat Enterprise Linux

set -e  # Exit on any error

# Configuration
PROJECT_NAME="codegen-ai-suite"
DOCKER_COMPOSE_FILE="docker-compose.production.yml"
BACKUP_DIR="/opt/backups/${PROJECT_NAME}"
LOG_FILE="/var/log/${PROJECT_NAME}/deploy.log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1" | tee -a "$LOG_FILE"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE"
    exit 1
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1" | tee -a "$LOG_FILE"
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "$LOG_FILE"
}

# Check if running as root
check_root() {
    if [[ $EUID -eq 0 ]]; then
        error "This script should not be run as root. Please run as a regular user with sudo privileges."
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
    
    # Check available disk space (minimum 10GB)
    DISK_SPACE=$(df / | awk 'NR==2 {print $4}')
    DISK_SPACE_GB=$((DISK_SPACE / 1024 / 1024))
    if [ $DISK_SPACE_GB -lt 10 ]; then
        error "Minimum 10GB free disk space required. Found: ${DISK_SPACE_GB}GB"
    fi
    
    success "System requirements check passed"
}

# Install Docker and Docker Compose
install_docker() {
    log "Installing Docker and Docker Compose..."
    
    if command -v docker &> /dev/null; then
        log "Docker already installed"
    else
        # Install Docker using Red Hat's package manager
        sudo dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
        sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
        
        # Start and enable Docker service
        sudo systemctl start docker
        sudo systemctl enable docker
        
        # Add current user to docker group
        sudo usermod -aG docker $USER
        
        success "Docker installed successfully"
    fi
    
    # Verify Docker Compose
    if ! docker compose version &> /dev/null; then
        error "Docker Compose not available. Please install Docker Compose plugin."
    fi
}

# Setup firewall rules
setup_firewall() {
    log "Configuring firewall..."
    
    # Check if firewalld is running
    if systemctl is-active --quiet firewalld; then
        # Open required ports
        sudo firewall-cmd --permanent --add-port=80/tcp
        sudo firewall-cmd --permanent --add-port=443/tcp
        sudo firewall-cmd --permanent --add-port=3001/tcp
        sudo firewall-cmd --reload
        success "Firewall configured"
    else
        warning "Firewalld not running. Please configure firewall manually."
    fi
}

# Setup SSL certificates
setup_ssl() {
    log "Setting up SSL certificates..."
    
    SSL_DIR="./nginx/ssl"
    mkdir -p "$SSL_DIR"
    
    if [ ! -f "$SSL_DIR/cert.pem" ] || [ ! -f "$SSL_DIR/key.pem" ]; then
        log "Generating self-signed SSL certificate..."
        openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
            -keyout "$SSL_DIR/key.pem" \
            -out "$SSL_DIR/cert.pem" \
            -subj "/C=US/ST=State/L=City/O=Organization/CN=your-redhat-server.com"
        
        warning "Self-signed certificate generated. Replace with proper SSL certificate for production."
    else
        log "SSL certificates already exist"
    fi
}

# Create necessary directories
create_directories() {
    log "Creating necessary directories..."
    
    sudo mkdir -p /var/log/${PROJECT_NAME}
    sudo mkdir -p ${BACKUP_DIR}
    sudo mkdir -p ./data
    sudo mkdir -p ./logs
    sudo mkdir -p ./exports
    sudo mkdir -p ./reports
    
    # Set proper permissions
    sudo chown -R $USER:$USER ./data ./logs ./exports ./reports
    sudo chmod 755 ./data ./logs ./exports ./reports
    
    success "Directories created"
}

# Setup environment file
setup_environment() {
    log "Setting up environment configuration..."
    
    if [ ! -f ".env" ]; then
        if [ -f ".env.production" ]; then
            cp .env.production .env
            log "Copied .env.production to .env"
        else
            error ".env.production file not found. Please create it first."
        fi
    fi
    
    # Generate secure secrets if not set
    if grep -q "your-super-secure-jwt-secret" .env; then
        JWT_SECRET=$(openssl rand -base64 32)
        sed -i "s/your-super-secure-jwt-secret/${JWT_SECRET}/" .env
        log "Generated JWT secret"
    fi
    
    if grep -q "your-super-secure-session-secret" .env; then
        SESSION_SECRET=$(openssl rand -base64 32)
        sed -i "s/your-super-secure-session-secret/${SESSION_SECRET}/" .env
        log "Generated session secret"
    fi
    
    success "Environment configured"
}

# Build and deploy containers
deploy_containers() {
    log "Building and deploying containers..."
    
    # Pull latest images
    docker compose -f $DOCKER_COMPOSE_FILE pull
    
    # Build custom images
    docker compose -f $DOCKER_COMPOSE_FILE build --no-cache
    
    # Start services
    docker compose -f $DOCKER_COMPOSE_FILE up -d
    
    success "Containers deployed"
}

# Health check
health_check() {
    log "Performing health check..."
    
    # Wait for services to start
    sleep 30
    
    # Check backend health
    if curl -f http://localhost:3001/health &> /dev/null; then
        success "Backend service is healthy"
    else
        error "Backend service health check failed"
    fi
    
    # Check if containers are running
    if docker compose -f $DOCKER_COMPOSE_FILE ps | grep -q "Up"; then
        success "All containers are running"
    else
        error "Some containers are not running"
    fi
}

# Setup systemd service
setup_systemd() {
    log "Setting up systemd service..."
    
    cat > /tmp/${PROJECT_NAME}.service << EOF
[Unit]
Description=AI Playwright Testing Suite
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=$(pwd)
ExecStart=/usr/bin/docker compose -f $DOCKER_COMPOSE_FILE up -d
ExecStop=/usr/bin/docker compose -f $DOCKER_COMPOSE_FILE down
TimeoutStartSec=0
User=$USER
Group=$USER

[Install]
WantedBy=multi-user.target
EOF

    sudo mv /tmp/${PROJECT_NAME}.service /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl enable ${PROJECT_NAME}.service
    
    success "Systemd service configured"
}

# Create backup script
create_backup_script() {
    log "Creating backup script..."
    
    cat > backup.sh << 'EOF'
#!/bin/bash
# Backup script for AI Playwright Testing Suite

BACKUP_DIR="/opt/backups/codegen-ai-suite"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/backup_${DATE}.tar.gz"

mkdir -p "$BACKUP_DIR"

# Create backup
tar -czf "$BACKUP_FILE" \
    --exclude='node_modules' \
    --exclude='*.log' \
    --exclude='.git' \
    ./data ./exports ./reports .env

# Keep only last 7 backups
find "$BACKUP_DIR" -name "backup_*.tar.gz" -mtime +7 -delete

echo "Backup created: $BACKUP_FILE"
EOF

    chmod +x backup.sh
    
    # Add to crontab for daily backups
    (crontab -l 2>/dev/null; echo "0 2 * * * $(pwd)/backup.sh") | crontab -
    
    success "Backup script created and scheduled"
}

# Main deployment function
main() {
    log "Starting Red Hat deployment for AI Playwright Testing Suite"
    
    check_root
    check_requirements
    install_docker
    setup_firewall
    create_directories
    setup_ssl
    setup_environment
    deploy_containers
    health_check
    setup_systemd
    create_backup_script
    
    success "Deployment completed successfully!"
    
    echo ""
    echo "=== Deployment Summary ==="
    echo "• Backend URL: https://$(hostname):3001"
    echo "• Health Check: https://$(hostname):3001/health"
    echo "• Logs: docker compose -f $DOCKER_COMPOSE_FILE logs -f"
    echo "• Status: docker compose -f $DOCKER_COMPOSE_FILE ps"
    echo "• Stop: sudo systemctl stop ${PROJECT_NAME}"
    echo "• Start: sudo systemctl start ${PROJECT_NAME}"
    echo ""
    echo "Next steps:"
    echo "1. Update Chrome extension configuration to point to this server"
    echo "2. Replace self-signed SSL certificate with proper certificate"
    echo "3. Configure DNS to point to this server"
    echo "4. Test Chrome extension connectivity"
}

# Run main function
main "$@"