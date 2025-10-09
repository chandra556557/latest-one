#!/bin/bash

# Codegen Systemd Services Installation Script
# Installs and configures systemd services for the Codegen application

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOYMENT_DIR="${DEPLOYMENT_DIR:-/opt/codegen}"
SERVICE_USER="${SERVICE_USER:-codegen}"
SERVICE_GROUP="${SERVICE_GROUP:-codegen}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging functions
log() {
    echo -e "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
}

log_error() {
    log "${RED}ERROR: $1${NC}" >&2
}

log_success() {
    log "${GREEN}SUCCESS: $1${NC}"
}

log_warning() {
    log "${YELLOW}WARNING: $1${NC}"
}

log_info() {
    log "${BLUE}INFO: $1${NC}"
}

# Usage function
usage() {
    cat << EOF
Codegen Systemd Services Installation Script

Usage: $0 [OPTIONS] [COMMAND]

Commands:
    install         Install all systemd services (default)
    uninstall       Remove all systemd services
    status          Show status of all services
    start           Start all services
    stop            Stop all services
    restart         Restart all services
    enable          Enable all services for auto-start
    disable         Disable auto-start for all services

Options:
    -d, --deployment-dir DIR    Deployment directory (default: /opt/codegen)
    -u, --user USER            Service user (default: codegen)
    -g, --group GROUP          Service group (default: codegen)
    --force                    Force installation without confirmation
    -v, --verbose              Enable verbose output
    -h, --help                 Show this help message

Examples:
    $0 install                              # Install all services
    $0 -u myuser -g mygroup install        # Install with custom user/group
    $0 status                               # Show service status
    $0 restart                              # Restart all services

EOF
}

# Parse command line arguments
parse_args() {
    COMMAND="install"
    FORCE_INSTALL=false
    
    while [[ $# -gt 0 ]]; do
        case $1 in
            install|uninstall|status|start|stop|restart|enable|disable)
                COMMAND="$1"
                shift
                ;;
            -d|--deployment-dir)
                DEPLOYMENT_DIR="$2"
                shift 2
                ;;
            -u|--user)
                SERVICE_USER="$2"
                shift 2
                ;;
            -g|--group)
                SERVICE_GROUP="$2"
                shift 2
                ;;
            --force)
                FORCE_INSTALL=true
                shift
                ;;
            -v|--verbose)
                set -x
                shift
                ;;
            -h|--help)
                usage
                exit 0
                ;;
            *)
                log_error "Unknown option: $1"
                usage
                exit 1
                ;;
        esac
    done
}

# Check if running as root
check_root() {
    if [[ $EUID -ne 0 ]]; then
        log_error "This script must be run as root"
        exit 1
    fi
}

# Check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check system requirements
check_requirements() {
    log_info "Checking system requirements..."
    
    # Check if systemd is available
    if ! command_exists systemctl; then
        log_error "systemd is not available on this system"
        exit 1
    fi
    
    # Check if Docker is installed
    if ! command_exists docker; then
        log_error "Docker is not installed"
        exit 1
    fi
    
    # Check if Docker Compose is installed
    if ! command_exists docker-compose; then
        log_error "Docker Compose is not installed"
        exit 1
    fi
    
    # Check if deployment directory exists
    if [[ ! -d "$DEPLOYMENT_DIR" ]]; then
        log_error "Deployment directory does not exist: $DEPLOYMENT_DIR"
        exit 1
    fi
    
    log_success "System requirements check passed"
}

# Create service user and group
create_service_user() {
    log_info "Creating service user and group..."
    
    # Create group if it doesn't exist
    if ! getent group "$SERVICE_GROUP" >/dev/null 2>&1; then
        groupadd --system "$SERVICE_GROUP"
        log_success "Created group: $SERVICE_GROUP"
    else
        log_info "Group already exists: $SERVICE_GROUP"
    fi
    
    # Create user if it doesn't exist
    if ! getent passwd "$SERVICE_USER" >/dev/null 2>&1; then
        useradd --system --gid "$SERVICE_GROUP" --home-dir "$DEPLOYMENT_DIR" \
                --shell /bin/bash --comment "Codegen Application User" "$SERVICE_USER"
        log_success "Created user: $SERVICE_USER"
    else
        log_info "User already exists: $SERVICE_USER"
    fi
    
    # Add user to docker group
    if getent group docker >/dev/null 2>&1; then
        usermod -aG docker "$SERVICE_USER"
        log_success "Added $SERVICE_USER to docker group"
    fi
}

# Set up directory permissions
setup_permissions() {
    log_info "Setting up directory permissions..."
    
    # Create required directories
    local dirs=(
        "$DEPLOYMENT_DIR"
        "$DEPLOYMENT_DIR/data"
        "$DEPLOYMENT_DIR/logs"
        "$DEPLOYMENT_DIR/backups"
        "$DEPLOYMENT_DIR/exports"
        "$DEPLOYMENT_DIR/reports"
        "/var/log/codegen"
        "/etc/codegen"
    )
    
    for dir in "${dirs[@]}"; do
        mkdir -p "$dir"
        chown "$SERVICE_USER:$SERVICE_GROUP" "$dir"
        chmod 755 "$dir"
    done
    
    # Set ownership of deployment directory
    chown -R "$SERVICE_USER:$SERVICE_GROUP" "$DEPLOYMENT_DIR"
    
    # Make scripts executable
    find "$DEPLOYMENT_DIR/scripts" -name "*.sh" -exec chmod +x {} \; 2>/dev/null || true
    
    log_success "Directory permissions configured"
}

# Install systemd service files
install_services() {
    log_info "Installing systemd service files..."
    
    local services=(
        "codegen.service"
        "codegen-monitoring.service"
        "codegen-backup.service"
        "codegen-backup.timer"
    )
    
    for service in "${services[@]}"; do
        local source_file="$SCRIPT_DIR/$service"
        local target_file="/etc/systemd/system/$service"
        
        if [[ -f "$source_file" ]]; then
            # Update service file with actual paths and user
            sed -e "s|/opt/codegen|$DEPLOYMENT_DIR|g" \
                -e "s|User=codegen|User=$SERVICE_USER|g" \
                -e "s|Group=codegen|Group=$SERVICE_GROUP|g" \
                "$source_file" > "$target_file"
            
            chmod 644 "$target_file"
            log_success "Installed: $service"
        else
            log_error "Service file not found: $source_file"
            return 1
        fi
    done
    
    # Reload systemd daemon
    systemctl daemon-reload
    log_success "Systemd daemon reloaded"
}

# Uninstall systemd service files
uninstall_services() {
    log_info "Uninstalling systemd service files..."
    
    local services=(
        "codegen.service"
        "codegen-monitoring.service"
        "codegen-backup.service"
        "codegen-backup.timer"
    )
    
    for service in "${services[@]}"; do
        local service_file="/etc/systemd/system/$service"
        
        # Stop and disable service
        systemctl stop "$service" 2>/dev/null || true
        systemctl disable "$service" 2>/dev/null || true
        
        # Remove service file
        if [[ -f "$service_file" ]]; then
            rm -f "$service_file"
            log_success "Removed: $service"
        fi
    done
    
    # Reload systemd daemon
    systemctl daemon-reload
    log_success "Systemd daemon reloaded"
}

# Enable services
enable_services() {
    log_info "Enabling systemd services..."
    
    local services=(
        "codegen.service"
        "codegen-monitoring.service"
        "codegen-backup.timer"
    )
    
    for service in "${services[@]}"; do
        if systemctl enable "$service"; then
            log_success "Enabled: $service"
        else
            log_error "Failed to enable: $service"
        fi
    done
}

# Disable services
disable_services() {
    log_info "Disabling systemd services..."
    
    local services=(
        "codegen.service"
        "codegen-monitoring.service"
        "codegen-backup.timer"
    )
    
    for service in "${services[@]}"; do
        if systemctl disable "$service" 2>/dev/null; then
            log_success "Disabled: $service"
        else
            log_info "Service not enabled: $service"
        fi
    done
}

# Start services
start_services() {
    log_info "Starting systemd services..."
    
    local services=(
        "codegen.service"
        "codegen-monitoring.service"
        "codegen-backup.timer"
    )
    
    for service in "${services[@]}"; do
        if systemctl start "$service"; then
            log_success "Started: $service"
        else
            log_error "Failed to start: $service"
        fi
    done
}

# Stop services
stop_services() {
    log_info "Stopping systemd services..."
    
    local services=(
        "codegen-backup.timer"
        "codegen-monitoring.service"
        "codegen.service"
    )
    
    for service in "${services[@]}"; do
        if systemctl stop "$service" 2>/dev/null; then
            log_success "Stopped: $service"
        else
            log_info "Service not running: $service"
        fi
    done
}

# Restart services
restart_services() {
    log_info "Restarting systemd services..."
    
    stop_services
    sleep 5
    start_services
}

# Show service status
show_status() {
    log_info "Systemd service status:"
    echo
    
    local services=(
        "codegen.service"
        "codegen-monitoring.service"
        "codegen-backup.service"
        "codegen-backup.timer"
    )
    
    for service in "${services[@]}"; do
        echo "=== $service ==="
        systemctl status "$service" --no-pager -l || true
        echo
    done
    
    # Show timer status
    echo "=== Timer Status ==="
    systemctl list-timers codegen-backup.timer --no-pager || true
    echo
    
    # Show recent logs
    echo "=== Recent Logs ==="
    journalctl -u codegen.service -n 10 --no-pager || true
}

# Create configuration files
create_config_files() {
    log_info "Creating configuration files..."
    
    # Create logrotate configuration
    cat > /etc/logrotate.d/codegen << 'EOF'
/var/log/codegen/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 codegen codegen
    postrotate
        systemctl reload codegen-monitoring.service 2>/dev/null || true
    endscript
}
EOF
    
    log_success "Created logrotate configuration"
    
    # Create rsyslog configuration for centralized logging
    cat > /etc/rsyslog.d/50-codegen.conf << 'EOF'
# Codegen application logging
:programname, isequal, "codegen" /var/log/codegen/application.log
:programname, isequal, "codegen-monitoring" /var/log/codegen/monitoring.log
& stop
EOF
    
    # Restart rsyslog
    systemctl restart rsyslog 2>/dev/null || true
    log_success "Created rsyslog configuration"
}

# Validate installation
validate_installation() {
    log_info "Validating installation..."
    
    local services=(
        "codegen.service"
        "codegen-monitoring.service"
        "codegen-backup.timer"
    )
    
    local validation_passed=true
    
    for service in "${services[@]}"; do
        if systemctl is-enabled "$service" >/dev/null 2>&1; then
            log_success "Service enabled: $service"
        else
            log_error "Service not enabled: $service"
            validation_passed=false
        fi
        
        if systemctl is-active "$service" >/dev/null 2>&1; then
            log_success "Service active: $service"
        else
            log_warning "Service not active: $service"
        fi
    done
    
    # Check if backup timer is scheduled
    if systemctl list-timers codegen-backup.timer --no-pager | grep -q "codegen-backup.timer"; then
        log_success "Backup timer scheduled"
    else
        log_error "Backup timer not scheduled"
        validation_passed=false
    fi
    
    if [[ "$validation_passed" == "true" ]]; then
        log_success "Installation validation passed"
    else
        log_error "Installation validation failed"
        return 1
    fi
}

# Main installation function
install_all() {
    log_info "Starting Codegen systemd services installation..."
    
    # Confirmation prompt
    if [[ "$FORCE_INSTALL" != "true" ]]; then
        echo
        log_info "This will install Codegen systemd services with the following configuration:"
        log_info "  Deployment Directory: $DEPLOYMENT_DIR"
        log_info "  Service User: $SERVICE_USER"
        log_info "  Service Group: $SERVICE_GROUP"
        echo
        
        read -p "Continue with installation? (y/N): " -n 1 -r
        echo
        
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            log_info "Installation cancelled by user"
            exit 0
        fi
    fi
    
    # Run installation steps
    check_requirements
    create_service_user
    setup_permissions
    install_services
    create_config_files
    enable_services
    start_services
    
    # Validate installation
    sleep 5
    validate_installation
    
    log_success "Codegen systemd services installation completed!"
    
    # Show next steps
    echo
    log_info "Next steps:"
    log_info "1. Check service status: systemctl status codegen.service"
    log_info "2. View logs: journalctl -u codegen.service -f"
    log_info "3. Monitor application: systemctl status codegen-monitoring.service"
    log_info "4. Check backup schedule: systemctl list-timers codegen-backup.timer"
}

# Main execution
main() {
    case "$COMMAND" in
        "install")
            install_all
            ;;
        "uninstall")
            uninstall_services
            ;;
        "status")
            show_status
            ;;
        "start")
            start_services
            ;;
        "stop")
            stop_services
            ;;
        "restart")
            restart_services
            ;;
        "enable")
            enable_services
            ;;
        "disable")
            disable_services
            ;;
        *)
            log_error "Unknown command: $COMMAND"
            usage
            exit 1
            ;;
    esac
}

# Parse arguments and run
parse_args "$@"
check_root
main