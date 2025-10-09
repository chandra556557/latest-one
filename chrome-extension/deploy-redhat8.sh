#!/bin/bash

# AI Playwright Chrome Extension - Red Hat 8 Deployment Script
# This script installs Chrome, deploys the extension, and configures the backend

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PROJECT_DIR="/opt/ai-playwright-extension"
BACKEND_PORT="3001"
CHROME_REPO_URL="https://dl.google.com/linux/chrome/rpm/stable/x86_64"
EXTENSION_DIR="$PROJECT_DIR/chrome-extension"

# Logging function
log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" >&2
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Check if running as root
check_root() {
    if [[ $EUID -eq 0 ]]; then
        error "This script should not be run as root for security reasons."
        error "Please run as a regular user with sudo privileges."
        exit 1
    fi
}

# Check Red Hat 8 version
check_os() {
    log "Checking operating system..."
    
    if [[ ! -f /etc/redhat-release ]]; then
        error "This script is designed for Red Hat Enterprise Linux 8"
        exit 1
    fi
    
    local version=$(cat /etc/redhat-release)
    if [[ ! "$version" =~ "Red Hat Enterprise Linux".*"8" ]]; then
        warning "This script is optimized for RHEL 8, but will attempt to continue"
        warning "Detected: $version"
    else
        success "Red Hat Enterprise Linux 8 detected"
    fi
}

# Install Google Chrome
install_chrome() {
    log "Installing Google Chrome..."
    
    # Check if Chrome is already installed
    if command -v google-chrome &> /dev/null; then
        success "Google Chrome is already installed"
        google-chrome --version
        return 0
    fi
    
    # Add Google Chrome repository
    log "Adding Google Chrome repository..."
    sudo dnf config-manager --add-repo $CHROME_REPO_URL/google-chrome.repo
    
    # Import Google's signing key
    log "Importing Google's signing key..."
    sudo rpm --import https://dl.google.com/linux/linux_signing_key.pub
    
    # Install Chrome
    log "Installing Google Chrome stable..."
    sudo dnf install -y google-chrome-stable
    
    # Verify installation
    if command -v google-chrome &> /dev/null; then
        success "Google Chrome installed successfully"
        google-chrome --version
    else
        error "Failed to install Google Chrome"
        exit 1
    fi
}

# Install Node.js and npm
install_nodejs() {
    log "Installing Node.js and npm..."
    
    # Check if Node.js is already installed
    if command -v node &> /dev/null && command -v npm &> /dev/null; then
        local node_version=$(node --version)
        local npm_version=$(npm --version)
        success "Node.js $node_version and npm $npm_version are already installed"
        return 0
    fi
    
    # Install Node.js 18.x (LTS)
    log "Installing Node.js 18.x LTS..."
    curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -
    sudo dnf install -y nodejs
    
    # Verify installation
    if command -v node &> /dev/null && command -v npm &> /dev/null; then
        success "Node.js $(node --version) and npm $(npm --version) installed successfully"
    else
        error "Failed to install Node.js and npm"
        exit 1
    fi
}

# Create project directory and set permissions
setup_project_directory() {
    log "Setting up project directory..."
    
    # Create project directory
    sudo mkdir -p "$PROJECT_DIR"
    sudo chown -R $USER:$USER "$PROJECT_DIR"
    
    success "Project directory created at $PROJECT_DIR"
}

# Deploy extension files
deploy_extension() {
    log "Deploying Chrome extension..."
    
    # Check if extension files exist in current directory
    if [[ ! -d "./chrome-extension" ]]; then
        error "Chrome extension directory not found in current location"
        error "Please run this script from the project root directory"
        exit 1
    fi
    
    # Copy extension files
    log "Copying extension files..."
    cp -r ./chrome-extension "$PROJECT_DIR/"
    
    # Set proper permissions
    chmod -R 755 "$EXTENSION_DIR"
    
    success "Extension files deployed to $EXTENSION_DIR"
}

# Deploy backend server
deploy_backend() {
    log "Deploying backend server..."
    
    # Copy backend files
    if [[ -d "./server" ]]; then
        cp -r ./server "$PROJECT_DIR/"
        success "Backend server files copied"
    else
        warning "Backend server directory not found, skipping..."
    fi
    
    # Copy package.json and other necessary files
    local files_to_copy=("package.json" "package-lock.json" "playwright.config.js")
    for file in "${files_to_copy[@]}"; do
        if [[ -f "./$file" ]]; then
            cp "./$file" "$PROJECT_DIR/"
            log "Copied $file"
        fi
    done
}

# Install backend dependencies
install_dependencies() {
    log "Installing backend dependencies..."
    
    cd "$PROJECT_DIR"
    
    # Install npm dependencies
    if [[ -f "package.json" ]]; then
        npm install
        success "Backend dependencies installed"
    else
        warning "No package.json found, skipping dependency installation"
    fi
    
    # Install Playwright browsers
    if command -v npx &> /dev/null; then
        log "Installing Playwright browsers..."
        npx playwright install
        success "Playwright browsers installed"
    fi
}

# Create systemd service for backend
create_backend_service() {
    log "Creating systemd service for backend..."
    
    local service_file="/etc/systemd/system/ai-playwright-backend.service"
    
    sudo tee "$service_file" > /dev/null <<EOF
[Unit]
Description=AI Playwright Backend Server
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$PROJECT_DIR
Environment=NODE_ENV=production
Environment=PORT=$BACKEND_PORT
ExecStart=/usr/bin/npm run dev:server
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

    # Reload systemd and enable service
    sudo systemctl daemon-reload
    sudo systemctl enable ai-playwright-backend.service
    
    success "Backend service created and enabled"
}

# Configure firewall
configure_firewall() {
    log "Configuring firewall..."
    
    # Check if firewalld is running
    if systemctl is-active --quiet firewalld; then
        log "Opening port $BACKEND_PORT for backend server..."
        sudo firewall-cmd --permanent --add-port=$BACKEND_PORT/tcp
        sudo firewall-cmd --reload
        success "Firewall configured to allow port $BACKEND_PORT"
    else
        warning "Firewalld is not running, skipping firewall configuration"
    fi
}

# Start backend service
start_backend() {
    log "Starting backend service..."
    
    sudo systemctl start ai-playwright-backend.service
    
    # Wait a moment for service to start
    sleep 3
    
    # Check service status
    if systemctl is-active --quiet ai-playwright-backend.service; then
        success "Backend service started successfully"
        
        # Test backend health
        log "Testing backend health..."
        if curl -s "http://localhost:$BACKEND_PORT/api/health" > /dev/null; then
            success "Backend health check passed"
        else
            warning "Backend health check failed, but service is running"
        fi
    else
        error "Failed to start backend service"
        sudo systemctl status ai-playwright-backend.service
        exit 1
    fi
}

# Create Chrome extension loading script
create_extension_loader() {
    log "Creating Chrome extension loading script..."
    
    local loader_script="$PROJECT_DIR/load-extension.sh"
    
    tee "$loader_script" > /dev/null <<EOF
#!/bin/bash

# Chrome Extension Loader for AI Playwright Testing Suite

EXTENSION_DIR="$EXTENSION_DIR"

echo "Loading AI Playwright Chrome Extension..."
echo "Extension directory: \$EXTENSION_DIR"

# Start Chrome with extension loaded
google-chrome \\
    --load-extension="\$EXTENSION_DIR" \\
    --new-window \\
    --disable-web-security \\
    --disable-features=VizDisplayCompositor \\
    --user-data-dir="/tmp/chrome-ai-playwright" \\
    "file://\$EXTENSION_DIR/test-page.html"

echo "Chrome started with AI Playwright extension loaded"
echo "Backend server should be running on http://localhost:$BACKEND_PORT"
EOF

    chmod +x "$loader_script"
    success "Extension loader script created at $loader_script"
}

# Create desktop shortcut
create_desktop_shortcut() {
    log "Creating desktop shortcut..."
    
    local desktop_file="$HOME/Desktop/AI-Playwright-Extension.desktop"
    
    tee "$desktop_file" > /dev/null <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=AI Playwright Extension
Comment=Launch Chrome with AI Playwright Testing Extension
Exec=$PROJECT_DIR/load-extension.sh
Icon=google-chrome
Terminal=false
Categories=Development;
EOF

    chmod +x "$desktop_file"
    success "Desktop shortcut created"
}

# Print deployment summary
print_summary() {
    echo ""
    echo "=========================================="
    echo -e "${GREEN}AI Playwright Extension Deployment Complete!${NC}"
    echo "=========================================="
    echo ""
    echo "📁 Project Directory: $PROJECT_DIR"
    echo "🌐 Backend Server: http://localhost:$BACKEND_PORT"
    echo "🔧 Extension Directory: $EXTENSION_DIR"
    echo ""
    echo "🚀 Quick Start:"
    echo "  1. Run: $PROJECT_DIR/load-extension.sh"
    echo "  2. Or use the desktop shortcut: AI Playwright Extension"
    echo "  3. Chrome will open with the extension loaded"
    echo ""
    echo "📋 Manual Chrome Extension Loading:"
    echo "  1. Open Chrome and go to chrome://extensions/"
    echo "  2. Enable 'Developer mode'"
    echo "  3. Click 'Load unpacked'"
    echo "  4. Select: $EXTENSION_DIR"
    echo ""
    echo "🔧 Service Management:"
    echo "  • Start backend: sudo systemctl start ai-playwright-backend"
    echo "  • Stop backend: sudo systemctl stop ai-playwright-backend"
    echo "  • Check status: sudo systemctl status ai-playwright-backend"
    echo "  • View logs: sudo journalctl -u ai-playwright-backend -f"
    echo ""
    echo "🌐 Backend Endpoints:"
    echo "  • Health: http://localhost:$BACKEND_PORT/api/health"
    echo "  • Dashboard: http://localhost:$BACKEND_PORT"
    echo ""
    echo "✅ Deployment completed successfully!"
}

# Main deployment function
main() {
    log "Starting AI Playwright Chrome Extension deployment on Red Hat 8..."
    
    check_root
    check_os
    install_chrome
    install_nodejs
    setup_project_directory
    deploy_extension
    deploy_backend
    install_dependencies
    create_backend_service
    configure_firewall
    start_backend
    create_extension_loader
    create_desktop_shortcut
    print_summary
}

# Run main function
main "$@"