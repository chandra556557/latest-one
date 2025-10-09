#!/bin/bash

# Codegen Application Update Deployment Script
# Handles application updates, rollbacks, and zero-downtime deployments

set -euo pipefail

# Configuration
DEPLOYMENT_DIR="${DEPLOYMENT_DIR:-/opt/codegen}"
BACKUP_DIR="${BACKUP_DIR:-/opt/codegen/backups}"
DOCKER_COMPOSE_FILE="${DOCKER_COMPOSE_FILE:-docker-compose.production.yml}"
HEALTH_CHECK_URL="${HEALTH_CHECK_URL:-http://localhost:3001/health}"
HEALTH_CHECK_TIMEOUT="${HEALTH_CHECK_TIMEOUT:-30}"
ROLLBACK_TIMEOUT="${ROLLBACK_TIMEOUT:-300}"
UPDATE_TIMEOUT="${UPDATE_TIMEOUT:-600}"
NOTIFICATION_WEBHOOK="${NOTIFICATION_WEBHOOK:-}"
GIT_REPO="${GIT_REPO:-}"
GIT_BRANCH="${GIT_BRANCH:-main}"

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
Codegen Application Update Deployment Script

Usage: $0 [OPTIONS] COMMAND

Commands:
    update [VERSION]        Update to specific version or latest
    rollback [VERSION]      Rollback to previous or specific version
    status                  Show deployment status
    list-versions          List available versions
    health-check           Run health check
    restart                Restart services
    logs                   Show service logs

Options:
    -d, --deployment-dir DIR    Deployment directory (default: /opt/codegen)
    -b, --backup-dir DIR        Backup directory (default: /opt/codegen/backups)
    -f, --compose-file FILE     Docker compose file (default: docker-compose.production.yml)
    -u, --health-url URL        Health check URL (default: http://localhost:3001/health)
    -t, --timeout SEC           Update timeout in seconds (default: 600)
    -r, --git-repo URL          Git repository URL
    -B, --branch NAME           Git branch (default: main)
    -w, --webhook URL           Notification webhook URL
    --force                     Force update without confirmation
    --no-backup                 Skip backup creation
    --no-health-check          Skip health checks
    -v, --verbose              Enable verbose output
    -h, --help                 Show this help message

Examples:
    $0 update                               # Update to latest version
    $0 update v1.2.3                       # Update to specific version
    $0 rollback                             # Rollback to previous version
    $0 rollback v1.2.2                     # Rollback to specific version
    $0 status                               # Show current status
    $0 restart                              # Restart all services

Environment Variables:
    DEPLOYMENT_DIR          Deployment directory
    BACKUP_DIR              Backup directory
    DOCKER_COMPOSE_FILE     Docker compose file
    HEALTH_CHECK_URL        Health check URL
    HEALTH_CHECK_TIMEOUT    Health check timeout
    ROLLBACK_TIMEOUT        Rollback timeout
    UPDATE_TIMEOUT          Update timeout
    NOTIFICATION_WEBHOOK    Webhook URL for notifications
    GIT_REPO                Git repository URL
    GIT_BRANCH              Git branch

EOF
}

# Parse command line arguments
parse_args() {
    COMMAND=""
    VERSION=""
    FORCE_UPDATE=false
    NO_BACKUP=false
    NO_HEALTH_CHECK=false
    
    while [[ $# -gt 0 ]]; do
        case $1 in
            update|rollback|status|list-versions|health-check|restart|logs)
                COMMAND="$1"
                shift
                # Check if next argument is a version
                if [[ $# -gt 0 ]] && [[ ! "$1" =~ ^- ]]; then
                    VERSION="$1"
                    shift
                fi
                ;;
            -d|--deployment-dir)
                DEPLOYMENT_DIR="$2"
                shift 2
                ;;
            -b|--backup-dir)
                BACKUP_DIR="$2"
                shift 2
                ;;
            -f|--compose-file)
                DOCKER_COMPOSE_FILE="$2"
                shift 2
                ;;
            -u|--health-url)
                HEALTH_CHECK_URL="$2"
                shift 2
                ;;
            -t|--timeout)
                UPDATE_TIMEOUT="$2"
                shift 2
                ;;
            -r|--git-repo)
                GIT_REPO="$2"
                shift 2
                ;;
            -B|--branch)
                GIT_BRANCH="$2"
                shift 2
                ;;
            -w|--webhook)
                NOTIFICATION_WEBHOOK="$2"
                shift 2
                ;;
            --force)
                FORCE_UPDATE=true
                shift
                ;;
            --no-backup)
                NO_BACKUP=true
                shift
                ;;
            --no-health-check)
                NO_HEALTH_CHECK=true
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
    
    if [[ -z "$COMMAND" ]]; then
        log_error "No command specified"
        usage
        exit 1
    fi
}

# Check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Send notification
send_notification() {
    local message="$1"
    local status="${2:-info}"
    
    if [[ -n "$NOTIFICATION_WEBHOOK" ]] && command_exists curl; then
        local color
        case "$status" in
            "success") color="good" ;;
            "error") color="danger" ;;
            "warning") color="warning" ;;
            *) color="good" ;;
        esac
        
        local payload
        payload=$(cat << EOF
{
    "text": "Codegen Deployment Notification",
    "attachments": [
        {
            "color": "$color",
            "fields": [
                {
                    "title": "Status",
                    "value": "$status",
                    "short": true
                },
                {
                    "title": "Server",
                    "value": "$(hostname)",
                    "short": true
                },
                {
                    "title": "Command",
                    "value": "$COMMAND",
                    "short": true
                },
                {
                    "title": "Version",
                    "value": "${VERSION:-latest}",
                    "short": true
                },
                {
                    "title": "Message",
                    "value": "$message",
                    "short": false
                },
                {
                    "title": "Timestamp",
                    "value": "$(date -Iseconds)",
                    "short": true
                }
            ]
        }
    ]
}
EOF
        )
        
        curl -s -X POST -H "Content-Type: application/json" -d "$payload" "$NOTIFICATION_WEBHOOK" >/dev/null 2>&1 || true
    fi
}

# Health check function
run_health_check() {
    local max_attempts="${1:-10}"
    local attempt=1
    
    log_info "Running health check..."
    
    while [[ $attempt -le $max_attempts ]]; do
        if command_exists curl; then
            local response
            response=$(curl -s -o /dev/null -w "%{http_code}" "$HEALTH_CHECK_URL" 2>/dev/null || echo "000")
            
            if [[ "$response" == "200" ]]; then
                log_success "Health check passed (attempt $attempt/$max_attempts)"
                return 0
            else
                log_warning "Health check failed with status $response (attempt $attempt/$max_attempts)"
            fi
        else
            log_warning "curl not available, skipping health check"
            return 0
        fi
        
        if [[ $attempt -lt $max_attempts ]]; then
            sleep 3
        fi
        
        ((attempt++))
    done
    
    log_error "Health check failed after $max_attempts attempts"
    return 1
}

# Get current version
get_current_version() {
    if [[ -f "$DEPLOYMENT_DIR/.version" ]]; then
        cat "$DEPLOYMENT_DIR/.version"
    else
        echo "unknown"
    fi
}

# Set current version
set_current_version() {
    local version="$1"
    echo "$version" > "$DEPLOYMENT_DIR/.version"
}

# Create backup
create_backup() {
    if [[ "$NO_BACKUP" == "true" ]]; then
        log_info "Skipping backup creation"
        return 0
    fi
    
    local timestamp
    timestamp=$(date +%Y%m%d_%H%M%S)
    local backup_name="deployment_${timestamp}"
    local backup_path="$BACKUP_DIR/$backup_name"
    
    log_info "Creating backup: $backup_name"
    
    mkdir -p "$backup_path"
    
    # Backup current deployment
    if [[ -d "$DEPLOYMENT_DIR" ]]; then
        cp -r "$DEPLOYMENT_DIR"/* "$backup_path/" 2>/dev/null || true
    fi
    
    # Create backup manifest
    cat > "$backup_path/manifest.json" << EOF
{
    "backup_name": "$backup_name",
    "timestamp": "$(date -Iseconds)",
    "version": "$(get_current_version)",
    "hostname": "$(hostname)",
    "command": "$COMMAND",
    "git_commit": "$(cd "$DEPLOYMENT_DIR" && git rev-parse HEAD 2>/dev/null || echo 'unknown')"
}
EOF
    
    # Compress backup
    if command_exists tar; then
        cd "$BACKUP_DIR"
        tar -czf "${backup_name}.tar.gz" "$backup_name"
        rm -rf "$backup_name"
        log_success "Backup created: ${backup_name}.tar.gz"
    else
        log_success "Backup created: $backup_name"
    fi
    
    # Cleanup old backups (keep last 10)
    cd "$BACKUP_DIR"
    ls -t deployment_*.tar.gz 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null || true
    ls -t deployment_* 2>/dev/null | tail -n +11 | xargs rm -rf 2>/dev/null || true
}

# Update from Git repository
update_from_git() {
    local target_version="$1"
    
    if [[ -z "$GIT_REPO" ]]; then
        log_error "Git repository not configured"
        return 1
    fi
    
    log_info "Updating from Git repository: $GIT_REPO"
    
    cd "$DEPLOYMENT_DIR"
    
    # Fetch latest changes
    if [[ -d ".git" ]]; then
        git fetch origin
    else
        log_error "Not a Git repository"
        return 1
    fi
    
    # Determine target commit/tag
    local target_ref
    if [[ -n "$target_version" ]]; then
        target_ref="$target_version"
    else
        target_ref="origin/$GIT_BRANCH"
    fi
    
    # Check if target exists
    if ! git rev-parse --verify "$target_ref" >/dev/null 2>&1; then
        log_error "Target version/branch not found: $target_ref"
        return 1
    fi
    
    # Checkout target version
    log_info "Checking out: $target_ref"
    git checkout "$target_ref"
    
    # Update submodules if any
    if [[ -f ".gitmodules" ]]; then
        git submodule update --init --recursive
    fi
    
    # Get actual version/commit
    local actual_version
    actual_version=$(git describe --tags --always 2>/dev/null || git rev-parse --short HEAD)
    
    log_success "Updated to version: $actual_version"
    set_current_version "$actual_version"
}

# Build and deploy
build_and_deploy() {
    log_info "Building and deploying application..."
    
    cd "$DEPLOYMENT_DIR"
    
    # Stop services gracefully
    if [[ -f "$DOCKER_COMPOSE_FILE" ]]; then
        log_info "Stopping services..."
        docker-compose -f "$DOCKER_COMPOSE_FILE" down --timeout 30 || true
    fi
    
    # Build new images
    log_info "Building Docker images..."
    if ! docker-compose -f "$DOCKER_COMPOSE_FILE" build --no-cache; then
        log_error "Docker build failed"
        return 1
    fi
    
    # Start services
    log_info "Starting services..."
    if ! docker-compose -f "$DOCKER_COMPOSE_FILE" up -d; then
        log_error "Failed to start services"
        return 1
    fi
    
    # Wait for services to be ready
    log_info "Waiting for services to be ready..."
    sleep 10
    
    # Run health check
    if [[ "$NO_HEALTH_CHECK" != "true" ]]; then
        if ! run_health_check 20; then
            log_error "Health check failed after deployment"
            return 1
        fi
    fi
    
    log_success "Deployment completed successfully"
}

# Rollback to previous version
rollback_deployment() {
    local target_version="$1"
    
    log_info "Starting rollback process..."
    send_notification "Rollback started" "info"
    
    # Find backup to rollback to
    local backup_file=""
    
    if [[ -n "$target_version" ]]; then
        # Look for specific version backup
        backup_file=$(find "$BACKUP_DIR" -name "deployment_*.tar.gz" -exec tar -tzf {} manifest.json \; -print 2>/dev/null | \
                     while read -r manifest_path && read -r backup_path; do
                         if tar -xzf "$backup_path" -O "$manifest_path" 2>/dev/null | jq -r '.version' | grep -q "$target_version"; then
                             echo "$backup_path"
                             break
                         fi
                     done | head -n1)
    else
        # Use most recent backup
        backup_file=$(ls -t "$BACKUP_DIR"/deployment_*.tar.gz 2>/dev/null | head -n1)
    fi
    
    if [[ -z "$backup_file" ]] || [[ ! -f "$backup_file" ]]; then
        log_error "No suitable backup found for rollback"
        return 1
    fi
    
    log_info "Rolling back using backup: $(basename "$backup_file")"
    
    # Create current state backup before rollback
    create_backup
    
    # Stop current services
    cd "$DEPLOYMENT_DIR"
    if [[ -f "$DOCKER_COMPOSE_FILE" ]]; then
        log_info "Stopping current services..."
        docker-compose -f "$DOCKER_COMPOSE_FILE" down --timeout 30 || true
    fi
    
    # Extract backup
    log_info "Restoring from backup..."
    cd "$DEPLOYMENT_DIR"
    tar -xzf "$backup_file" --strip-components=1
    
    # Start services
    log_info "Starting restored services..."
    if ! docker-compose -f "$DOCKER_COMPOSE_FILE" up -d; then
        log_error "Failed to start restored services"
        return 1
    fi
    
    # Wait and health check
    sleep 10
    if [[ "$NO_HEALTH_CHECK" != "true" ]]; then
        if ! run_health_check 20; then
            log_error "Health check failed after rollback"
            return 1
        fi
    fi
    
    # Update version info
    if [[ -f "manifest.json" ]]; then
        local restored_version
        restored_version=$(jq -r '.version' manifest.json 2>/dev/null || echo "unknown")
        set_current_version "$restored_version"
        log_success "Rollback completed to version: $restored_version"
    else
        log_success "Rollback completed"
    fi
    
    send_notification "Rollback completed successfully" "success"
}

# Update deployment
update_deployment() {
    local target_version="$1"
    
    log_info "Starting update process..."
    send_notification "Update started" "info"
    
    # Confirmation prompt
    if [[ "$FORCE_UPDATE" != "true" ]]; then
        local current_version
        current_version=$(get_current_version)
        
        echo
        log_info "Current version: $current_version"
        log_info "Target version: ${target_version:-latest}"
        echo
        
        read -p "Continue with update? (y/N): " -n 1 -r
        echo
        
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            log_info "Update cancelled by user"
            exit 0
        fi
    fi
    
    # Create backup
    create_backup
    
    # Update from Git if configured
    if [[ -n "$GIT_REPO" ]]; then
        if ! update_from_git "$target_version"; then
            log_error "Git update failed"
            return 1
        fi
    fi
    
    # Build and deploy
    if ! timeout "$UPDATE_TIMEOUT" build_and_deploy; then
        log_error "Update deployment failed or timed out"
        
        # Auto-rollback on failure
        log_warning "Attempting automatic rollback..."
        if rollback_deployment; then
            log_warning "Automatic rollback completed"
            send_notification "Update failed, automatic rollback completed" "warning"
        else
            log_error "Automatic rollback also failed"
            send_notification "Update and rollback both failed" "error"
        fi
        
        return 1
    fi
    
    log_success "Update completed successfully"
    send_notification "Update completed successfully" "success"
}

# Show deployment status
show_status() {
    log_info "Deployment Status"
    echo "===================="
    
    local current_version
    current_version=$(get_current_version)
    echo "Current Version: $current_version"
    echo "Deployment Directory: $DEPLOYMENT_DIR"
    echo "Hostname: $(hostname)"
    echo "Timestamp: $(date -Iseconds)"
    
    # Git information
    if [[ -d "$DEPLOYMENT_DIR/.git" ]]; then
        cd "$DEPLOYMENT_DIR"
        echo "Git Branch: $(git branch --show-current 2>/dev/null || echo 'unknown')"
        echo "Git Commit: $(git rev-parse --short HEAD 2>/dev/null || echo 'unknown')"
        echo "Git Remote: $(git remote get-url origin 2>/dev/null || echo 'unknown')"
    fi
    
    # Docker services status
    echo
    echo "Docker Services:"
    if [[ -f "$DEPLOYMENT_DIR/$DOCKER_COMPOSE_FILE" ]]; then
        cd "$DEPLOYMENT_DIR"
        docker-compose -f "$DOCKER_COMPOSE_FILE" ps
    else
        echo "  Docker compose file not found"
    fi
    
    # Health check
    echo
    echo "Health Check:"
    if run_health_check 3; then
        echo "  Status: Healthy"
    else
        echo "  Status: Unhealthy"
    fi
    
    # Recent backups
    echo
    echo "Recent Backups:"
    if [[ -d "$BACKUP_DIR" ]]; then
        ls -lt "$BACKUP_DIR"/deployment_*.tar.gz 2>/dev/null | head -n 5 | while read -r line; do
            echo "  $line"
        done
    else
        echo "  No backups found"
    fi
}

# List available versions
list_versions() {
    log_info "Available Versions"
    echo "=================="
    
    # Git tags/branches
    if [[ -n "$GIT_REPO" ]] && [[ -d "$DEPLOYMENT_DIR/.git" ]]; then
        cd "$DEPLOYMENT_DIR"
        
        echo "Git Tags:"
        git tag -l --sort=-version:refname | head -n 10 | while read -r tag; do
            echo "  $tag"
        done
        
        echo
        echo "Git Branches:"
        git branch -r | grep -v HEAD | sed 's/origin\///' | head -n 10 | while read -r branch; do
            echo "  $branch"
        done
    fi
    
    # Backup versions
    echo
    echo "Backup Versions:"
    if [[ -d "$BACKUP_DIR" ]]; then
        find "$BACKUP_DIR" -name "deployment_*.tar.gz" -exec tar -xzf {} -O manifest.json \; 2>/dev/null | \
        jq -r '.version + " (" + .timestamp + ")"' | head -n 10 | while read -r version; do
            echo "  $version"
        done
    else
        echo "  No backups found"
    fi
}

# Restart services
restart_services() {
    log_info "Restarting services..."
    
    cd "$DEPLOYMENT_DIR"
    
    if [[ -f "$DOCKER_COMPOSE_FILE" ]]; then
        # Graceful restart
        docker-compose -f "$DOCKER_COMPOSE_FILE" restart
        
        # Wait and health check
        sleep 10
        if [[ "$NO_HEALTH_CHECK" != "true" ]]; then
            if run_health_check 10; then
                log_success "Services restarted successfully"
            else
                log_error "Services restarted but health check failed"
                return 1
            fi
        else
            log_success "Services restarted"
        fi
    else
        log_error "Docker compose file not found"
        return 1
    fi
}

# Show service logs
show_logs() {
    log_info "Service Logs"
    echo "============"
    
    cd "$DEPLOYMENT_DIR"
    
    if [[ -f "$DOCKER_COMPOSE_FILE" ]]; then
        docker-compose -f "$DOCKER_COMPOSE_FILE" logs --tail=50 --follow
    else
        log_error "Docker compose file not found"
        return 1
    fi
}

# Main execution
main() {
    # Ensure directories exist
    mkdir -p "$DEPLOYMENT_DIR" "$BACKUP_DIR"
    
    # Check dependencies
    local missing_deps=()
    
    if ! command_exists docker; then
        missing_deps+=("docker")
    fi
    
    if ! command_exists docker-compose; then
        missing_deps+=("docker-compose")
    fi
    
    if ! command_exists jq; then
        missing_deps+=("jq")
    fi
    
    if [[ ${#missing_deps[@]} -gt 0 ]]; then
        log_error "Missing dependencies: ${missing_deps[*]}"
        exit 1
    fi
    
    # Execute command
    case "$COMMAND" in
        "update")
            update_deployment "$VERSION"
            ;;
        "rollback")
            rollback_deployment "$VERSION"
            ;;
        "status")
            show_status
            ;;
        "list-versions")
            list_versions
            ;;
        "health-check")
            run_health_check 5
            ;;
        "restart")
            restart_services
            ;;
        "logs")
            show_logs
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
main