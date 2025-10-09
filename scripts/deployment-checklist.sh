#!/bin/bash

# Codegen Deployment Checklist and Validation Script
# Comprehensive validation of the entire deployment

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOYMENT_DIR="${DEPLOYMENT_DIR:-/opt/codegen}"
BACKEND_URL="${BACKEND_URL:-https://your-redhat-server.com:3001}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-codegen}"
DB_USER="${DB_USER:-codegen}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Counters
TOTAL_CHECKS=0
PASSED_CHECKS=0
FAILED_CHECKS=0
WARNING_CHECKS=0

# Results array
declare -a CHECK_RESULTS=()

# Logging functions
log() {
    echo -e "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
}

log_error() {
    log "${RED}✗ FAIL: $1${NC}"
    ((FAILED_CHECKS++))
    CHECK_RESULTS+=("FAIL: $1")
}

log_success() {
    log "${GREEN}✓ PASS: $1${NC}"
    ((PASSED_CHECKS++))
    CHECK_RESULTS+=("PASS: $1")
}

log_warning() {
    log "${YELLOW}⚠ WARN: $1${NC}"
    ((WARNING_CHECKS++))
    CHECK_RESULTS+=("WARN: $1")
}

log_info() {
    log "${BLUE}ℹ INFO: $1${NC}"
}

log_section() {
    echo
    log "${CYAN}=== $1 ===${NC}"
    echo
}

# Usage function
usage() {
    cat << EOF
Codegen Deployment Checklist and Validation Script

Usage: $0 [OPTIONS] [COMMAND]

Commands:
    check           Run all validation checks (default)
    quick           Run quick validation checks only
    full            Run full comprehensive validation
    report          Generate detailed validation report
    fix             Attempt to fix common issues (interactive)

Options:
    -d, --deployment-dir DIR    Deployment directory (default: /opt/codegen)
    -u, --backend-url URL       Backend URL (default: https://your-redhat-server.com:3001)
    --db-host HOST             Database host (default: localhost)
    --db-port PORT             Database port (default: 5432)
    --db-name NAME             Database name (default: codegen)
    --db-user USER             Database user (default: codegen)
    --json                     Output results in JSON format
    --no-color                 Disable colored output
    -v, --verbose              Enable verbose output
    -h, --help                 Show this help message

Examples:
    $0                                      # Run all checks
    $0 quick                               # Quick validation
    $0 --json > validation-report.json    # JSON output
    $0 fix                                 # Interactive fix mode

EOF
}

# Parse command line arguments
parse_args() {
    COMMAND="check"
    JSON_OUTPUT=false
    NO_COLOR=false
    VERBOSE=false
    
    while [[ $# -gt 0 ]]; do
        case $1 in
            check|quick|full|report|fix)
                COMMAND="$1"
                shift
                ;;
            -d|--deployment-dir)
                DEPLOYMENT_DIR="$2"
                shift 2
                ;;
            -u|--backend-url)
                BACKEND_URL="$2"
                shift 2
                ;;
            --db-host)
                DB_HOST="$2"
                shift 2
                ;;
            --db-port)
                DB_PORT="$2"
                shift 2
                ;;
            --db-name)
                DB_NAME="$2"
                shift 2
                ;;
            --db-user)
                DB_USER="$2"
                shift 2
                ;;
            --json)
                JSON_OUTPUT=true
                shift
                ;;
            --no-color)
                NO_COLOR=true
                RED=''
                GREEN=''
                YELLOW=''
                BLUE=''
                CYAN=''
                NC=''
                shift
                ;;
            -v|--verbose)
                VERBOSE=true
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

# Check if port is open
check_port() {
    local host="$1"
    local port="$2"
    local timeout="${3:-5}"
    
    if command_exists nc; then
        nc -z -w"$timeout" "$host" "$port" 2>/dev/null
    elif command_exists telnet; then
        timeout "$timeout" telnet "$host" "$port" </dev/null >/dev/null 2>&1
    else
        # Fallback using /dev/tcp
        timeout "$timeout" bash -c "exec 3<>/dev/tcp/$host/$port" 2>/dev/null
    fi
}

# Make HTTP request
make_http_request() {
    local url="$1"
    local timeout="${2:-10}"
    
    if command_exists curl; then
        curl -s --max-time "$timeout" --fail "$url" 2>/dev/null
    elif command_exists wget; then
        wget -q --timeout="$timeout" -O - "$url" 2>/dev/null
    else
        return 1
    fi
}

# System Requirements Check
check_system_requirements() {
    log_section "System Requirements"
    
    ((TOTAL_CHECKS++))
    if command_exists docker; then
        local docker_version=$(docker --version 2>/dev/null | cut -d' ' -f3 | cut -d',' -f1)
        log_success "Docker installed: $docker_version"
    else
        log_error "Docker not installed"
    fi
    
    ((TOTAL_CHECKS++))
    if command_exists docker-compose; then
        local compose_version=$(docker-compose --version 2>/dev/null | cut -d' ' -f3 | cut -d',' -f1)
        log_success "Docker Compose installed: $compose_version"
    else
        log_error "Docker Compose not installed"
    fi
    
    ((TOTAL_CHECKS++))
    if command_exists systemctl; then
        log_success "Systemd available"
    else
        log_error "Systemd not available"
    fi
    
    ((TOTAL_CHECKS++))
    if command_exists nginx; then
        local nginx_version=$(nginx -v 2>&1 | cut -d'/' -f2)
        log_success "Nginx installed: $nginx_version"
    else
        log_warning "Nginx not installed (optional for reverse proxy)"
    fi
    
    ((TOTAL_CHECKS++))
    if command_exists git; then
        local git_version=$(git --version | cut -d' ' -f3)
        log_success "Git installed: $git_version"
    else
        log_warning "Git not installed (needed for updates)"
    fi
}

# Directory Structure Check
check_directory_structure() {
    log_section "Directory Structure"
    
    local required_dirs=(
        "$DEPLOYMENT_DIR"
        "$DEPLOYMENT_DIR/data"
        "$DEPLOYMENT_DIR/logs"
        "$DEPLOYMENT_DIR/backups"
        "$DEPLOYMENT_DIR/exports"
        "$DEPLOYMENT_DIR/reports"
        "$DEPLOYMENT_DIR/scripts"
        "/var/log/codegen"
        "/etc/codegen"
    )
    
    for dir in "${required_dirs[@]}"; do
        ((TOTAL_CHECKS++))
        if [[ -d "$dir" ]]; then
            log_success "Directory exists: $dir"
        else
            log_error "Directory missing: $dir"
        fi
    done
    
    # Check file permissions
    ((TOTAL_CHECKS++))
    if [[ -r "$DEPLOYMENT_DIR" && -w "$DEPLOYMENT_DIR" && -x "$DEPLOYMENT_DIR" ]]; then
        log_success "Deployment directory permissions OK"
    else
        log_error "Deployment directory permissions incorrect"
    fi
}

# Configuration Files Check
check_configuration_files() {
    log_section "Configuration Files"
    
    local config_files=(
        "$DEPLOYMENT_DIR/docker-compose.yml"
        "$DEPLOYMENT_DIR/.env"
        "$DEPLOYMENT_DIR/nginx.conf"
        "$DEPLOYMENT_DIR/security-config.js"
        "$DEPLOYMENT_DIR/environment-manager.js"
    )
    
    for file in "${config_files[@]}"; do
        ((TOTAL_CHECKS++))
        if [[ -f "$file" ]]; then
            log_success "Configuration file exists: $(basename "$file")"
        else
            log_error "Configuration file missing: $(basename "$file")"
        fi
    done
    
    # Check environment variables
    ((TOTAL_CHECKS++))
    if [[ -f "$DEPLOYMENT_DIR/.env" ]]; then
        local required_vars=(
            "NODE_ENV"
            "DB_HOST"
            "DB_PORT"
            "DB_NAME"
            "DB_USER"
            "JWT_SECRET"
            "API_KEY"
        )
        
        local missing_vars=()
        for var in "${required_vars[@]}"; do
            if ! grep -q "^$var=" "$DEPLOYMENT_DIR/.env" 2>/dev/null; then
                missing_vars+=("$var")
            fi
        done
        
        if [[ ${#missing_vars[@]} -eq 0 ]]; then
            log_success "All required environment variables present"
        else
            log_error "Missing environment variables: ${missing_vars[*]}"
        fi
    fi
}

# Docker Services Check
check_docker_services() {
    log_section "Docker Services"
    
    ((TOTAL_CHECKS++))
    if systemctl is-active docker >/dev/null 2>&1; then
        log_success "Docker service running"
    else
        log_error "Docker service not running"
    fi
    
    # Check if containers are running
    if command_exists docker && docker info >/dev/null 2>&1; then
        local containers=(
            "codegen-backend"
            "codegen-db"
            "codegen-ai"
            "codegen-nginx"
        )
        
        for container in "${containers[@]}"; do
            ((TOTAL_CHECKS++))
            if docker ps --format "table {{.Names}}" | grep -q "$container"; then
                log_success "Container running: $container"
            else
                log_error "Container not running: $container"
            fi
        done
        
        # Check container health
        ((TOTAL_CHECKS++))
        local unhealthy_containers=$(docker ps --filter "health=unhealthy" --format "{{.Names}}" | wc -l)
        if [[ "$unhealthy_containers" -eq 0 ]]; then
            log_success "All containers healthy"
        else
            log_error "$unhealthy_containers unhealthy containers found"
        fi
    fi
}

# Systemd Services Check
check_systemd_services() {
    log_section "Systemd Services"
    
    local services=(
        "codegen.service"
        "codegen-monitoring.service"
        "codegen-backup.timer"
    )
    
    for service in "${services[@]}"; do
        ((TOTAL_CHECKS++))
        if systemctl is-enabled "$service" >/dev/null 2>&1; then
            log_success "Service enabled: $service"
        else
            log_error "Service not enabled: $service"
        fi
        
        ((TOTAL_CHECKS++))
        if systemctl is-active "$service" >/dev/null 2>&1; then
            log_success "Service active: $service"
        else
            log_error "Service not active: $service"
        fi
    done
    
    # Check backup timer
    ((TOTAL_CHECKS++))
    if systemctl list-timers codegen-backup.timer --no-pager | grep -q "codegen-backup.timer"; then
        log_success "Backup timer scheduled"
    else
        log_error "Backup timer not scheduled"
    fi
}

# Network Connectivity Check
check_network_connectivity() {
    log_section "Network Connectivity"
    
    # Check database connectivity
    ((TOTAL_CHECKS++))
    if check_port "$DB_HOST" "$DB_PORT" 5; then
        log_success "Database port accessible: $DB_HOST:$DB_PORT"
    else
        log_error "Database port not accessible: $DB_HOST:$DB_PORT"
    fi
    
    # Check backend API
    ((TOTAL_CHECKS++))
    local backend_host=$(echo "$BACKEND_URL" | sed 's|https\?://||' | cut -d':' -f1)
    local backend_port=$(echo "$BACKEND_URL" | sed 's|https\?://||' | cut -d':' -f2 | cut -d'/' -f1)
    
    if check_port "$backend_host" "$backend_port" 5; then
        log_success "Backend port accessible: $backend_host:$backend_port"
    else
        log_error "Backend port not accessible: $backend_host:$backend_port"
    fi
    
    # Check API endpoints
    ((TOTAL_CHECKS++))
    if make_http_request "$BACKEND_URL/health" 10; then
        log_success "Backend health endpoint responding"
    else
        log_error "Backend health endpoint not responding"
    fi
    
    # Check WebSocket endpoint
    ((TOTAL_CHECKS++))
    local ws_url=$(echo "$BACKEND_URL" | sed 's/http/ws/')/ws
    if command_exists wscat; then
        if timeout 5 wscat -c "$ws_url" --close 2>/dev/null; then
            log_success "WebSocket endpoint accessible"
        else
            log_error "WebSocket endpoint not accessible"
        fi
    else
        log_warning "WebSocket check skipped (wscat not installed)"
    fi
}

# SSL/TLS Certificate Check
check_ssl_certificates() {
    log_section "SSL/TLS Certificates"
    
    local cert_file="/etc/ssl/certs/codegen.crt"
    local key_file="/etc/ssl/private/codegen.key"
    
    ((TOTAL_CHECKS++))
    if [[ -f "$cert_file" ]]; then
        log_success "SSL certificate exists"
        
        # Check certificate validity
        ((TOTAL_CHECKS++))
        if openssl x509 -in "$cert_file" -noout -checkend 86400 2>/dev/null; then
            log_success "SSL certificate valid (expires in >24h)"
        else
            log_warning "SSL certificate expires within 24 hours"
        fi
    else
        log_warning "SSL certificate not found (using self-signed?)"
    fi
    
    ((TOTAL_CHECKS++))
    if [[ -f "$key_file" ]]; then
        log_success "SSL private key exists"
    else
        log_warning "SSL private key not found"
    fi
}

# Security Configuration Check
check_security_configuration() {
    log_section "Security Configuration"
    
    # Check firewall status
    ((TOTAL_CHECKS++))
    if command_exists firewall-cmd; then
        if firewall-cmd --state >/dev/null 2>&1; then
            log_success "Firewall active"
            
            # Check required ports
            local required_ports=("3001/tcp" "443/tcp" "80/tcp")
            for port in "${required_ports[@]}"; do
                ((TOTAL_CHECKS++))
                if firewall-cmd --list-ports | grep -q "$port"; then
                    log_success "Firewall port open: $port"
                else
                    log_error "Firewall port not open: $port"
                fi
            done
        else
            log_warning "Firewall not active"
        fi
    elif command_exists ufw; then
        if ufw status | grep -q "Status: active"; then
            log_success "UFW firewall active"
        else
            log_warning "UFW firewall not active"
        fi
    else
        log_warning "No firewall detected"
    fi
    
    # Check SELinux status
    ((TOTAL_CHECKS++))
    if command_exists getenforce; then
        local selinux_status=$(getenforce 2>/dev/null)
        if [[ "$selinux_status" == "Enforcing" ]]; then
            log_success "SELinux enforcing"
        elif [[ "$selinux_status" == "Permissive" ]]; then
            log_warning "SELinux permissive"
        else
            log_warning "SELinux disabled"
        fi
    else
        log_info "SELinux not available"
    fi
}

# Database Check
check_database() {
    log_section "Database"
    
    # Check if PostgreSQL is accessible
    ((TOTAL_CHECKS++))
    if command_exists psql; then
        if PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" >/dev/null 2>&1; then
            log_success "Database connection successful"
            
            # Check database tables
            ((TOTAL_CHECKS++))
            local table_count=$(PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | xargs)
            if [[ "$table_count" -gt 0 ]]; then
                log_success "Database tables exist ($table_count tables)"
            else
                log_warning "No database tables found"
            fi
        else
            log_error "Database connection failed"
        fi
    else
        log_warning "PostgreSQL client not installed (cannot test database)"
    fi
}

# Performance Check
check_performance() {
    log_section "Performance"
    
    # Check system resources
    ((TOTAL_CHECKS++))
    local cpu_usage=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | cut -d'%' -f1)
    if (( $(echo "$cpu_usage < 80" | bc -l) )); then
        log_success "CPU usage acceptable: ${cpu_usage}%"
    else
        log_warning "High CPU usage: ${cpu_usage}%"
    fi
    
    ((TOTAL_CHECKS++))
    local memory_usage=$(free | grep Mem | awk '{printf "%.1f", $3/$2 * 100.0}')
    if (( $(echo "$memory_usage < 85" | bc -l) )); then
        log_success "Memory usage acceptable: ${memory_usage}%"
    else
        log_warning "High memory usage: ${memory_usage}%"
    fi
    
    ((TOTAL_CHECKS++))
    local disk_usage=$(df "$DEPLOYMENT_DIR" | tail -1 | awk '{print $5}' | cut -d'%' -f1)
    if [[ "$disk_usage" -lt 85 ]]; then
        log_success "Disk usage acceptable: ${disk_usage}%"
    else
        log_warning "High disk usage: ${disk_usage}%"
    fi
}

# Log Files Check
check_log_files() {
    log_section "Log Files"
    
    local log_files=(
        "/var/log/codegen/application.log"
        "/var/log/codegen/monitoring.log"
        "$DEPLOYMENT_DIR/logs/backend.log"
        "$DEPLOYMENT_DIR/logs/nginx.log"
    )
    
    for log_file in "${log_files[@]}"; do
        ((TOTAL_CHECKS++))
        if [[ -f "$log_file" ]]; then
            log_success "Log file exists: $(basename "$log_file")"
            
            # Check for recent entries
            if [[ -s "$log_file" ]] && find "$log_file" -mmin -60 | grep -q .; then
                log_success "Log file has recent entries: $(basename "$log_file")"
            else
                log_warning "Log file has no recent entries: $(basename "$log_file")"
            fi
        else
            log_warning "Log file missing: $(basename "$log_file")"
        fi
    done
    
    # Check log rotation
    ((TOTAL_CHECKS++))
    if [[ -f "/etc/logrotate.d/codegen" ]]; then
        log_success "Log rotation configured"
    else
        log_warning "Log rotation not configured"
    fi
}

# Backup System Check
check_backup_system() {
    log_section "Backup System"
    
    ((TOTAL_CHECKS++))
    if [[ -f "$DEPLOYMENT_DIR/scripts/backup.sh" ]]; then
        log_success "Backup script exists"
        
        # Check if backup directory exists and has recent backups
        ((TOTAL_CHECKS++))
        if [[ -d "$DEPLOYMENT_DIR/backups" ]]; then
            local recent_backups=$(find "$DEPLOYMENT_DIR/backups" -name "*.tar.gz" -mtime -7 | wc -l)
            if [[ "$recent_backups" -gt 0 ]]; then
                log_success "Recent backups found ($recent_backups in last 7 days)"
            else
                log_warning "No recent backups found"
            fi
        else
            log_error "Backup directory not found"
        fi
    else
        log_error "Backup script not found"
    fi
    
    # Check backup timer
    ((TOTAL_CHECKS++))
    if systemctl is-active codegen-backup.timer >/dev/null 2>&1; then
        log_success "Backup timer active"
    else
        log_error "Backup timer not active"
    fi
}

# Generate summary report
generate_summary() {
    log_section "Validation Summary"
    
    echo
    log_info "Total Checks: $TOTAL_CHECKS"
    log_success "Passed: $PASSED_CHECKS"
    log_warning "Warnings: $WARNING_CHECKS"
    log_error "Failed: $FAILED_CHECKS"
    echo
    
    local success_rate=$((PASSED_CHECKS * 100 / TOTAL_CHECKS))
    
    if [[ "$FAILED_CHECKS" -eq 0 ]]; then
        log_success "✅ Deployment validation PASSED (${success_rate}% success rate)"
        if [[ "$WARNING_CHECKS" -gt 0 ]]; then
            log_warning "⚠️  $WARNING_CHECKS warnings found - review recommended"
        fi
    else
        log_error "❌ Deployment validation FAILED (${success_rate}% success rate)"
        log_error "🔧 $FAILED_CHECKS critical issues must be resolved"
    fi
    
    echo
}

# Generate JSON report
generate_json_report() {
    local timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    
    cat << EOF
{
  "timestamp": "$timestamp",
  "deployment_dir": "$DEPLOYMENT_DIR",
  "backend_url": "$BACKEND_URL",
  "summary": {
    "total_checks": $TOTAL_CHECKS,
    "passed": $PASSED_CHECKS,
    "warnings": $WARNING_CHECKS,
    "failed": $FAILED_CHECKS,
    "success_rate": $((PASSED_CHECKS * 100 / TOTAL_CHECKS))
  },
  "status": "$(if [[ $FAILED_CHECKS -eq 0 ]]; then echo "PASSED"; else echo "FAILED"; fi)",
  "results": [
EOF
    
    local first=true
    for result in "${CHECK_RESULTS[@]}"; do
        if [[ "$first" == "true" ]]; then
            first=false
        else
            echo ","
        fi
        
        local status=$(echo "$result" | cut -d':' -f1)
        local message=$(echo "$result" | cut -d':' -f2- | sed 's/^ *//')
        
        echo -n "    {\"status\": \"$status\", \"message\": \"$message\"}"
    done
    
    echo
    echo "  ]"
    echo "}"
}

# Quick validation (essential checks only)
quick_validation() {
    log_section "Quick Validation"
    
    # Essential system checks
    ((TOTAL_CHECKS++))
    if command_exists docker && systemctl is-active docker >/dev/null 2>&1; then
        log_success "Docker service running"
    else
        log_error "Docker service not running"
    fi
    
    ((TOTAL_CHECKS++))
    if systemctl is-active codegen.service >/dev/null 2>&1; then
        log_success "Codegen service running"
    else
        log_error "Codegen service not running"
    fi
    
    ((TOTAL_CHECKS++))
    if make_http_request "$BACKEND_URL/health" 5; then
        log_success "Backend API responding"
    else
        log_error "Backend API not responding"
    fi
    
    ((TOTAL_CHECKS++))
    if [[ -f "$DEPLOYMENT_DIR/.env" ]]; then
        log_success "Environment configuration exists"
    else
        log_error "Environment configuration missing"
    fi
}

# Full validation (all checks)
full_validation() {
    check_system_requirements
    check_directory_structure
    check_configuration_files
    check_docker_services
    check_systemd_services
    check_network_connectivity
    check_ssl_certificates
    check_security_configuration
    check_database
    check_performance
    check_log_files
    check_backup_system
}

# Interactive fix mode
interactive_fix() {
    log_section "Interactive Fix Mode"
    
    log_info "This mode will attempt to fix common deployment issues."
    log_warning "Some fixes may require manual intervention."
    echo
    
    read -p "Continue with interactive fix? (y/N): " -n 1 -r
    echo
    
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        log_info "Fix mode cancelled"
        return 0
    fi
    
    # Run quick validation first
    quick_validation
    
    if [[ "$FAILED_CHECKS" -eq 0 ]]; then
        log_success "No critical issues found"
        return 0
    fi
    
    log_info "Attempting to fix common issues..."
    
    # Fix Docker service
    if ! systemctl is-active docker >/dev/null 2>&1; then
        log_info "Starting Docker service..."
        systemctl start docker && log_success "Docker service started"
    fi
    
    # Fix Codegen service
    if ! systemctl is-active codegen.service >/dev/null 2>&1; then
        log_info "Starting Codegen service..."
        systemctl start codegen.service && log_success "Codegen service started"
    fi
    
    # Create missing directories
    local dirs=("$DEPLOYMENT_DIR/data" "$DEPLOYMENT_DIR/logs" "$DEPLOYMENT_DIR/backups")
    for dir in "${dirs[@]}"; do
        if [[ ! -d "$dir" ]]; then
            log_info "Creating directory: $dir"
            mkdir -p "$dir" && log_success "Directory created: $dir"
        fi
    done
    
    log_info "Fix attempts completed. Re-run validation to check results."
}

# Main execution
main() {
    case "$COMMAND" in
        "check")
            full_validation
            ;;
        "quick")
            quick_validation
            ;;
        "full")
            full_validation
            ;;
        "report")
            full_validation
            if [[ "$JSON_OUTPUT" == "true" ]]; then
                generate_json_report
            else
                generate_summary
            fi
            return 0
            ;;
        "fix")
            interactive_fix
            ;;
        *)
            log_error "Unknown command: $COMMAND"
            usage
            exit 1
            ;;
    esac
    
    # Generate summary unless JSON output requested
    if [[ "$JSON_OUTPUT" == "true" ]]; then
        generate_json_report
    else
        generate_summary
    fi
    
    # Exit with appropriate code
    if [[ "$FAILED_CHECKS" -gt 0 ]]; then
        exit 1
    else
        exit 0
    fi
}

# Parse arguments and run
parse_args "$@"
main