#!/bin/bash

# Codegen Application Backup Script
# Creates comprehensive backups of the Red Hat deployment

set -euo pipefail

# Configuration
BACKUP_BASE_DIR="${BACKUP_BASE_DIR:-/opt/codegen/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
COMPRESS_BACKUPS="${COMPRESS_BACKUPS:-true}"
ENCRYPT_BACKUPS="${ENCRYPT_BACKUPS:-false}"
ENCRYPTION_KEY_FILE="${ENCRYPTION_KEY_FILE:-/etc/codegen/backup.key}"
REMOTE_BACKUP="${REMOTE_BACKUP:-false}"
REMOTE_HOST="${REMOTE_HOST:-}"
REMOTE_USER="${REMOTE_USER:-}"
REMOTE_PATH="${REMOTE_PATH:-}"
NOTIFICATION_WEBHOOK="${NOTIFICATION_WEBHOOK:-}"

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
Codegen Application Backup Script

Usage: $0 [OPTIONS]

Options:
    -d, --backup-dir DIR    Backup directory (default: /opt/codegen/backups)
    -r, --retention DAYS    Retention period in days (default: 30)
    -c, --compress          Enable compression (default: true)
    -e, --encrypt           Enable encryption (default: false)
    -k, --key-file FILE     Encryption key file (default: /etc/codegen/backup.key)
    --remote-host HOST      Remote backup host
    --remote-user USER      Remote backup user
    --remote-path PATH      Remote backup path
    -w, --webhook URL       Notification webhook URL
    -v, --verbose          Enable verbose output
    -h, --help             Show this help message

Examples:
    $0                                          # Basic backup
    $0 -d /backup/codegen -r 60               # Custom directory and retention
    $0 -e -k /path/to/key                     # Encrypted backup
    $0 --remote-host backup.company.com       # Remote backup

Environment Variables:
    BACKUP_BASE_DIR         Base backup directory
    RETENTION_DAYS          Backup retention period
    COMPRESS_BACKUPS        Enable compression (true/false)
    ENCRYPT_BACKUPS         Enable encryption (true/false)
    ENCRYPTION_KEY_FILE     Path to encryption key file
    REMOTE_BACKUP           Enable remote backup (true/false)
    REMOTE_HOST             Remote backup hostname
    REMOTE_USER             Remote backup username
    REMOTE_PATH             Remote backup path
    NOTIFICATION_WEBHOOK    Webhook URL for notifications

EOF
}

# Parse command line arguments
parse_args() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            -d|--backup-dir)
                BACKUP_BASE_DIR="$2"
                shift 2
                ;;
            -r|--retention)
                RETENTION_DAYS="$2"
                shift 2
                ;;
            -c|--compress)
                COMPRESS_BACKUPS=true
                shift
                ;;
            -e|--encrypt)
                ENCRYPT_BACKUPS=true
                shift
                ;;
            -k|--key-file)
                ENCRYPTION_KEY_FILE="$2"
                shift 2
                ;;
            --remote-host)
                REMOTE_HOST="$2"
                REMOTE_BACKUP=true
                shift 2
                ;;
            --remote-user)
                REMOTE_USER="$2"
                shift 2
                ;;
            --remote-path)
                REMOTE_PATH="$2"
                shift 2
                ;;
            -w|--webhook)
                NOTIFICATION_WEBHOOK="$2"
                shift 2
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
    "text": "Codegen Backup Notification",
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

# Create backup directory structure
create_backup_structure() {
    local timestamp="$1"
    local backup_dir="$BACKUP_BASE_DIR/$timestamp"
    
    log_info "Creating backup directory structure: $backup_dir"
    
    mkdir -p "$backup_dir"/{database,config,logs,data,docker}
    
    echo "$backup_dir"
}

# Backup database
backup_database() {
    local backup_dir="$1"
    local db_backup_file="$backup_dir/database/postgres_backup.sql"
    
    log_info "Backing up PostgreSQL database..."
    
    if command_exists docker; then
        local db_container
        db_container=$(docker ps --filter "name=postgres" --format "{{.Names}}" | head -n1)
        
        if [[ -n "$db_container" ]]; then
            # Create database backup
            if docker exec "$db_container" pg_dumpall -U codegen > "$db_backup_file"; then
                log_success "Database backup completed: $db_backup_file"
                
                # Get database size info
                local db_size
                db_size=$(docker exec "$db_container" psql -U codegen -c "SELECT pg_size_pretty(pg_database_size('codegen_production'));" -t | xargs)
                echo "Database size: $db_size" > "$backup_dir/database/info.txt"
                
                # Backup database configuration
                docker exec "$db_container" cat /var/lib/postgresql/data/postgresql.conf > "$backup_dir/database/postgresql.conf" 2>/dev/null || true
                docker exec "$db_container" cat /var/lib/postgresql/data/pg_hba.conf > "$backup_dir/database/pg_hba.conf" 2>/dev/null || true
            else
                log_error "Database backup failed"
                return 1
            fi
        else
            log_warning "PostgreSQL container not found, skipping database backup"
        fi
    else
        log_warning "Docker not available, skipping database backup"
    fi
}

# Backup configuration files
backup_configuration() {
    local backup_dir="$1"
    
    log_info "Backing up configuration files..."
    
    # Application configuration
    if [[ -f ".env.production" ]]; then
        cp ".env.production" "$backup_dir/config/"
        log_success "Backed up .env.production"
    fi
    
    if [[ -f "docker-compose.production.yml" ]]; then
        cp "docker-compose.production.yml" "$backup_dir/config/"
        log_success "Backed up docker-compose.production.yml"
    fi
    
    if [[ -f "nginx.conf" ]]; then
        cp "nginx.conf" "$backup_dir/config/"
        log_success "Backed up nginx.conf"
    fi
    
    # SSL certificates
    if [[ -d "/etc/ssl/certs" ]]; then
        mkdir -p "$backup_dir/config/ssl"
        cp /etc/ssl/certs/codegen.* "$backup_dir/config/ssl/" 2>/dev/null || true
        cp /etc/ssl/private/codegen.* "$backup_dir/config/ssl/" 2>/dev/null || true
        log_success "Backed up SSL certificates"
    fi
    
    # System configuration
    cp /etc/hosts "$backup_dir/config/" 2>/dev/null || true
    cp /etc/hostname "$backup_dir/config/" 2>/dev/null || true
    
    # Create configuration manifest
    cat > "$backup_dir/config/manifest.txt" << EOF
Configuration Backup Manifest
Generated: $(date -Iseconds)
Hostname: $(hostname)
OS: $(cat /etc/os-release | grep PRETTY_NAME | cut -d'"' -f2)
Docker Version: $(docker --version 2>/dev/null || echo "Not available")
Docker Compose Version: $(docker-compose --version 2>/dev/null || echo "Not available")
EOF
}

# Backup application data
backup_application_data() {
    local backup_dir="$1"
    
    log_info "Backing up application data..."
    
    # Backup data directories
    local data_dirs=("./data" "./uploads" "./exports" "./reports")
    
    for dir in "${data_dirs[@]}"; do
        if [[ -d "$dir" ]]; then
            cp -r "$dir" "$backup_dir/data/" 2>/dev/null || true
            log_success "Backed up $dir"
        fi
    done
    
    # Backup Docker volumes
    if command_exists docker; then
        local volumes
        volumes=$(docker volume ls --filter "name=codegen" --format "{{.Name}}" 2>/dev/null || echo "")
        
        if [[ -n "$volumes" ]]; then
            mkdir -p "$backup_dir/docker/volumes"
            
            while IFS= read -r volume; do
                if [[ -n "$volume" ]]; then
                    local volume_path
                    volume_path=$(docker volume inspect "$volume" --format "{{.Mountpoint}}" 2>/dev/null || echo "")
                    
                    if [[ -n "$volume_path" ]] && [[ -d "$volume_path" ]]; then
                        tar -czf "$backup_dir/docker/volumes/${volume}.tar.gz" -C "$volume_path" . 2>/dev/null || true
                        log_success "Backed up Docker volume: $volume"
                    fi
                fi
            done <<< "$volumes"
        fi
    fi
}

# Backup logs
backup_logs() {
    local backup_dir="$1"
    
    log_info "Backing up logs..."
    
    # Application logs
    local log_dirs=("/var/log/codegen" "./logs")
    
    for dir in "${log_dirs[@]}"; do
        if [[ -d "$dir" ]]; then
            cp -r "$dir" "$backup_dir/logs/" 2>/dev/null || true
            log_success "Backed up logs from $dir"
        fi
    done
    
    # Docker container logs
    if command_exists docker; then
        local containers
        containers=$(docker ps --filter "name=codegen" --format "{{.Names}}" 2>/dev/null || echo "")
        
        if [[ -n "$containers" ]]; then
            mkdir -p "$backup_dir/logs/docker"
            
            while IFS= read -r container; do
                if [[ -n "$container" ]]; then
                    docker logs "$container" > "$backup_dir/logs/docker/${container}.log" 2>&1 || true
                    log_success "Backed up Docker logs for: $container"
                fi
            done <<< "$containers"
        fi
    fi
    
    # System logs (last 7 days)
    if [[ -f "/var/log/messages" ]]; then
        journalctl --since "7 days ago" > "$backup_dir/logs/system.log" 2>/dev/null || true
        log_success "Backed up system logs"
    fi
}

# Backup Docker images
backup_docker_images() {
    local backup_dir="$1"
    
    log_info "Backing up Docker images..."
    
    if command_exists docker; then
        local images
        images=$(docker images --filter "reference=*codegen*" --format "{{.Repository}}:{{.Tag}}" 2>/dev/null || echo "")
        
        if [[ -n "$images" ]]; then
            mkdir -p "$backup_dir/docker/images"
            
            while IFS= read -r image; do
                if [[ -n "$image" ]] && [[ "$image" != "<none>:<none>" ]]; then
                    local image_file
                    image_file=$(echo "$image" | tr '/:' '_')
                    
                    if docker save "$image" | gzip > "$backup_dir/docker/images/${image_file}.tar.gz"; then
                        log_success "Backed up Docker image: $image"
                    else
                        log_warning "Failed to backup Docker image: $image"
                    fi
                fi
            done <<< "$images"
        fi
        
        # Backup docker-compose configuration
        if [[ -f "docker-compose.production.yml" ]]; then
            cp "docker-compose.production.yml" "$backup_dir/docker/"
        fi
    fi
}

# Compress backup
compress_backup() {
    local backup_dir="$1"
    local compressed_file="${backup_dir}.tar.gz"
    
    if [[ "$COMPRESS_BACKUPS" == "true" ]]; then
        log_info "Compressing backup..."
        
        if tar -czf "$compressed_file" -C "$(dirname "$backup_dir")" "$(basename "$backup_dir")"; then
            rm -rf "$backup_dir"
            log_success "Backup compressed: $compressed_file"
            echo "$compressed_file"
        else
            log_error "Backup compression failed"
            return 1
        fi
    else
        echo "$backup_dir"
    fi
}

# Encrypt backup
encrypt_backup() {
    local backup_file="$1"
    local encrypted_file="${backup_file}.enc"
    
    if [[ "$ENCRYPT_BACKUPS" == "true" ]]; then
        log_info "Encrypting backup..."
        
        if [[ ! -f "$ENCRYPTION_KEY_FILE" ]]; then
            log_info "Generating encryption key..."
            openssl rand -base64 32 > "$ENCRYPTION_KEY_FILE"
            chmod 600 "$ENCRYPTION_KEY_FILE"
        fi
        
        if command_exists openssl; then
            if openssl enc -aes-256-cbc -salt -in "$backup_file" -out "$encrypted_file" -pass file:"$ENCRYPTION_KEY_FILE"; then
                rm -f "$backup_file"
                log_success "Backup encrypted: $encrypted_file"
                echo "$encrypted_file"
            else
                log_error "Backup encryption failed"
                return 1
            fi
        else
            log_warning "OpenSSL not available, skipping encryption"
            echo "$backup_file"
        fi
    else
        echo "$backup_file"
    fi
}

# Upload to remote location
upload_remote() {
    local backup_file="$1"
    
    if [[ "$REMOTE_BACKUP" == "true" ]] && [[ -n "$REMOTE_HOST" ]]; then
        log_info "Uploading backup to remote location..."
        
        local remote_destination="${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PATH}/$(basename "$backup_file")"
        
        if command_exists rsync; then
            if rsync -avz --progress "$backup_file" "$remote_destination"; then
                log_success "Backup uploaded to: $remote_destination"
            else
                log_error "Remote backup upload failed"
                return 1
            fi
        elif command_exists scp; then
            if scp "$backup_file" "$remote_destination"; then
                log_success "Backup uploaded to: $remote_destination"
            else
                log_error "Remote backup upload failed"
                return 1
            fi
        else
            log_warning "Neither rsync nor scp available, skipping remote backup"
        fi
    fi
}

# Clean old backups
cleanup_old_backups() {
    log_info "Cleaning up old backups (retention: $RETENTION_DAYS days)..."
    
    if [[ -d "$BACKUP_BASE_DIR" ]]; then
        find "$BACKUP_BASE_DIR" -type f -name "*.tar.gz*" -mtime +$RETENTION_DAYS -delete 2>/dev/null || true
        find "$BACKUP_BASE_DIR" -type d -empty -delete 2>/dev/null || true
        
        local remaining_backups
        remaining_backups=$(find "$BACKUP_BASE_DIR" -type f -name "*.tar.gz*" | wc -l)
        log_success "Cleanup completed. Remaining backups: $remaining_backups"
    fi
}

# Generate backup report
generate_report() {
    local backup_file="$1"
    local start_time="$2"
    local end_time="$3"
    
    local backup_size
    backup_size=$(du -h "$backup_file" | cut -f1)
    
    local duration=$((end_time - start_time))
    
    cat > "${backup_file}.report" << EOF
Codegen Backup Report
====================

Backup Details:
- File: $(basename "$backup_file")
- Size: $backup_size
- Created: $(date -d "@$start_time")
- Duration: ${duration} seconds
- Hostname: $(hostname)
- Backup Type: $(if [[ "$COMPRESS_BACKUPS" == "true" ]]; then echo "Compressed"; fi)$(if [[ "$ENCRYPT_BACKUPS" == "true" ]]; then echo " Encrypted"; fi)

Components Backed Up:
- Database (PostgreSQL)
- Configuration files
- Application data
- System logs
- Docker containers and images

Retention Policy: $RETENTION_DAYS days

$(if [[ "$REMOTE_BACKUP" == "true" ]]; then
    echo "Remote Backup: Enabled"
    echo "Remote Host: $REMOTE_HOST"
else
    echo "Remote Backup: Disabled"
fi)

Generated: $(date -Iseconds)
EOF

    log_success "Backup report generated: ${backup_file}.report"
}

# Main backup function
run_backup() {
    local start_time
    start_time=$(date +%s)
    
    local timestamp
    timestamp=$(date +%Y%m%d_%H%M%S)
    
    log_info "Starting backup process..."
    send_notification "Backup process started" "info"
    
    # Create backup directory
    local backup_dir
    backup_dir=$(create_backup_structure "$timestamp")
    
    # Perform backups
    backup_database "$backup_dir" || { log_error "Database backup failed"; return 1; }
    backup_configuration "$backup_dir"
    backup_application_data "$backup_dir"
    backup_logs "$backup_dir"
    backup_docker_images "$backup_dir"
    
    # Compress backup
    local final_backup
    final_backup=$(compress_backup "$backup_dir") || { log_error "Backup compression failed"; return 1; }
    
    # Encrypt backup
    final_backup=$(encrypt_backup "$final_backup") || { log_error "Backup encryption failed"; return 1; }
    
    # Upload to remote location
    upload_remote "$final_backup" || log_warning "Remote backup upload failed"
    
    # Generate report
    local end_time
    end_time=$(date +%s)
    generate_report "$final_backup" "$start_time" "$end_time"
    
    # Cleanup old backups
    cleanup_old_backups
    
    local backup_size
    backup_size=$(du -h "$final_backup" | cut -f1)
    
    log_success "Backup completed successfully!"
    log_info "Backup file: $final_backup"
    log_info "Backup size: $backup_size"
    
    send_notification "Backup completed successfully. Size: $backup_size" "success"
}

# Error handling
handle_error() {
    local exit_code=$?
    log_error "Backup process failed with exit code: $exit_code"
    send_notification "Backup process failed" "error"
    exit $exit_code
}

# Main execution
main() {
    # Set up error handling
    trap handle_error ERR
    
    # Ensure backup directory exists
    mkdir -p "$BACKUP_BASE_DIR"
    
    # Check dependencies
    local missing_deps=()
    
    if ! command_exists tar; then
        missing_deps+=("tar")
    fi
    
    if [[ "$ENCRYPT_BACKUPS" == "true" ]] && ! command_exists openssl; then
        missing_deps+=("openssl")
    fi
    
    if [[ ${#missing_deps[@]} -gt 0 ]]; then
        log_error "Missing dependencies: ${missing_deps[*]}"
        exit 1
    fi
    
    # Run backup
    run_backup
    
    log_success "All backup operations completed successfully!"
}

# Parse arguments and run
parse_args "$@"
main