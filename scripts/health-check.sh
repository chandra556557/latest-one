#!/bin/bash

# Codegen Application Health Check Script
# Monitors all components of the Red Hat deployment

set -euo pipefail

# Configuration
BACKEND_URL="${BACKEND_URL:-https://localhost:3001}"
HEALTH_ENDPOINT="/health"
API_ENDPOINT="/api/health"
TIMEOUT=10
VERBOSE=false
JSON_OUTPUT=false
ALERT_WEBHOOK=""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Health check results
declare -A HEALTH_STATUS
declare -A HEALTH_DETAILS

# Logging functions
log() {
    if [[ "$JSON_OUTPUT" == "false" ]]; then
        echo -e "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
    fi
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
Codegen Application Health Check Script

Usage: $0 [OPTIONS]

Options:
    -u, --url URL           Backend URL (default: https://localhost:3001)
    -t, --timeout SECONDS   Request timeout (default: 10)
    -v, --verbose          Enable verbose output
    -j, --json             Output results in JSON format
    -w, --webhook URL      Send alerts to webhook URL
    -h, --help             Show this help message

Examples:
    $0                                          # Basic health check
    $0 -u https://prod-server:3001 -v          # Verbose check on production
    $0 -j > health-report.json                 # JSON output to file
    $0 -w https://alerts.company.com/webhook   # Send alerts to webhook

EOF
}

# Parse command line arguments
parse_args() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            -u|--url)
                BACKEND_URL="$2"
                shift 2
                ;;
            -t|--timeout)
                TIMEOUT="$2"
                shift 2
                ;;
            -v|--verbose)
                VERBOSE=true
                shift
                ;;
            -j|--json)
                JSON_OUTPUT=true
                shift
                ;;
            -w|--webhook)
                ALERT_WEBHOOK="$2"
                shift 2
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

# Make HTTP request with error handling
make_request() {
    local url="$1"
    local method="${2:-GET}"
    local expected_status="${3:-200}"
    
    if command_exists curl; then
        local response
        local http_code
        
        response=$(curl -s -w "\n%{http_code}" --connect-timeout "$TIMEOUT" --max-time "$((TIMEOUT * 2))" -X "$method" "$url" 2>/dev/null || echo -e "\n000")
        http_code=$(echo "$response" | tail -n1)
        local body=$(echo "$response" | head -n -1)
        
        if [[ "$http_code" == "$expected_status" ]]; then
            echo "$body"
            return 0
        else
            if [[ "$VERBOSE" == "true" ]]; then
                log_error "HTTP $http_code for $url"
            fi
            return 1
        fi
    else
        log_error "curl command not found"
        return 1
    fi
}

# Check Docker containers
check_docker_containers() {
    local status="healthy"
    local details=""
    
    if command_exists docker; then
        if command_exists docker-compose; then
            local compose_file="docker-compose.production.yml"
            
            if [[ -f "$compose_file" ]]; then
                local containers
                containers=$(docker-compose -f "$compose_file" ps -q 2>/dev/null || echo "")
                
                if [[ -n "$containers" ]]; then
                    local running_count=0
                    local total_count=0
                    
                    while IFS= read -r container_id; do
                        if [[ -n "$container_id" ]]; then
                            total_count=$((total_count + 1))
                            local container_status
                            container_status=$(docker inspect --format='{{.State.Status}}' "$container_id" 2>/dev/null || echo "unknown")
                            
                            if [[ "$container_status" == "running" ]]; then
                                running_count=$((running_count + 1))
                            fi
                            
                            if [[ "$VERBOSE" == "true" ]]; then
                                local container_name
                                container_name=$(docker inspect --format='{{.Name}}' "$container_id" 2>/dev/null | sed 's/^.//' || echo "unknown")
                                details="$details\n  - $container_name: $container_status"
                            fi
                        fi
                    done <<< "$containers"
                    
                    if [[ $running_count -eq $total_count ]] && [[ $total_count -gt 0 ]]; then
                        details="All $total_count containers running$details"
                    else
                        status="unhealthy"
                        details="$running_count/$total_count containers running$details"
                    fi
                else
                    status="unhealthy"
                    details="No containers found"
                fi
            else
                status="warning"
                details="Docker compose file not found"
            fi
        else
            status="warning"
            details="docker-compose not available"
        fi
    else
        status="warning"
        details="Docker not available"
    fi
    
    HEALTH_STATUS["docker"]="$status"
    HEALTH_DETAILS["docker"]="$details"
}

# Check backend service health
check_backend_health() {
    local status="healthy"
    local details=""
    
    log_info "Checking backend health at $BACKEND_URL$HEALTH_ENDPOINT"
    
    local health_response
    if health_response=$(make_request "$BACKEND_URL$HEALTH_ENDPOINT"); then
        if command_exists jq && echo "$health_response" | jq . >/dev/null 2>&1; then
            local service_status
            local version
            local uptime
            
            service_status=$(echo "$health_response" | jq -r '.status // "unknown"')
            version=$(echo "$health_response" | jq -r '.version // "unknown"')
            uptime=$(echo "$health_response" | jq -r '.uptime // "unknown"')
            
            details="Status: $service_status, Version: $version, Uptime: $uptime"
            
            if [[ "$service_status" != "healthy" ]] && [[ "$service_status" != "ok" ]]; then
                status="unhealthy"
            fi
        else
            details="Health endpoint responded but invalid JSON"
            status="warning"
        fi
    else
        status="unhealthy"
        details="Health endpoint not accessible"
    fi
    
    HEALTH_STATUS["backend"]="$status"
    HEALTH_DETAILS["backend"]="$details"
}

# Check API endpoints
check_api_endpoints() {
    local status="healthy"
    local details=""
    
    log_info "Checking API endpoints"
    
    # Check API health endpoint
    if make_request "$BACKEND_URL$API_ENDPOINT" >/dev/null 2>&1; then
        details="API endpoints accessible"
    else
        status="warning"
        details="API health endpoint not accessible"
    fi
    
    HEALTH_STATUS["api"]="$status"
    HEALTH_DETAILS["api"]="$details"
}

# Check database connectivity
check_database() {
    local status="healthy"
    local details=""
    
    if command_exists docker; then
        # Try to connect to PostgreSQL container
        local db_container
        db_container=$(docker ps --filter "name=postgres" --format "{{.Names}}" | head -n1)
        
        if [[ -n "$db_container" ]]; then
            if docker exec "$db_container" pg_isready -U codegen >/dev/null 2>&1; then
                details="Database connection successful"
            else
                status="unhealthy"
                details="Database connection failed"
            fi
        else
            status="warning"
            details="Database container not found"
        fi
    else
        status="warning"
        details="Cannot check database (Docker not available)"
    fi
    
    HEALTH_STATUS["database"]="$status"
    HEALTH_DETAILS["database"]="$details"
}

# Check SSL certificate
check_ssl_certificate() {
    local status="healthy"
    local details=""
    
    if [[ "$BACKEND_URL" == https* ]]; then
        local hostname
        local port
        hostname=$(echo "$BACKEND_URL" | sed -E 's|https://([^:]+):?.*|\1|')
        port=$(echo "$BACKEND_URL" | sed -E 's|https://[^:]+:?([0-9]+)?.*|\1|')
        port=${port:-443}
        
        if command_exists openssl; then
            local cert_info
            if cert_info=$(echo | openssl s_client -connect "$hostname:$port" -servername "$hostname" 2>/dev/null | openssl x509 -noout -dates 2>/dev/null); then
                local not_after
                not_after=$(echo "$cert_info" | grep "notAfter" | cut -d= -f2)
                
                if [[ -n "$not_after" ]]; then
                    local expiry_date
                    expiry_date=$(date -d "$not_after" +%s 2>/dev/null || date -j -f "%b %d %H:%M:%S %Y %Z" "$not_after" +%s 2>/dev/null || echo "0")
                    local current_date
                    current_date=$(date +%s)
                    local days_until_expiry=$(( (expiry_date - current_date) / 86400 ))
                    
                    if [[ $days_until_expiry -lt 7 ]]; then
                        status="unhealthy"
                        details="SSL certificate expires in $days_until_expiry days"
                    elif [[ $days_until_expiry -lt 30 ]]; then
                        status="warning"
                        details="SSL certificate expires in $days_until_expiry days"
                    else
                        details="SSL certificate valid for $days_until_expiry days"
                    fi
                else
                    status="warning"
                    details="Could not parse certificate expiry"
                fi
            else
                status="unhealthy"
                details="SSL certificate check failed"
            fi
        else
            status="warning"
            details="openssl not available for certificate check"
        fi
    else
        status="warning"
        details="HTTP connection (no SSL)"
    fi
    
    HEALTH_STATUS["ssl"]="$status"
    HEALTH_DETAILS["ssl"]="$details"
}

# Check system resources
check_system_resources() {
    local status="healthy"
    local details=""
    
    # Check disk space
    local disk_usage
    disk_usage=$(df / | awk 'NR==2 {print $5}' | sed 's/%//')
    
    if [[ $disk_usage -gt 90 ]]; then
        status="unhealthy"
        details="Disk usage: ${disk_usage}% (critical)"
    elif [[ $disk_usage -gt 80 ]]; then
        status="warning"
        details="Disk usage: ${disk_usage}% (warning)"
    else
        details="Disk usage: ${disk_usage}%"
    fi
    
    # Check memory usage
    if command_exists free; then
        local memory_usage
        memory_usage=$(free | awk 'NR==2{printf "%.0f", $3*100/$2}')
        
        if [[ $memory_usage -gt 90 ]]; then
            if [[ "$status" != "unhealthy" ]]; then
                status="unhealthy"
            fi
            details="$details, Memory: ${memory_usage}% (critical)"
        elif [[ $memory_usage -gt 80 ]]; then
            if [[ "$status" == "healthy" ]]; then
                status="warning"
            fi
            details="$details, Memory: ${memory_usage}% (warning)"
        else
            details="$details, Memory: ${memory_usage}%"
        fi
    fi
    
    HEALTH_STATUS["system"]="$status"
    HEALTH_DETAILS["system"]="$details"
}

# Send alert to webhook
send_alert() {
    local message="$1"
    local severity="${2:-warning}"
    
    if [[ -n "$ALERT_WEBHOOK" ]] && command_exists curl; then
        local payload
        payload=$(cat << EOF
{
    "text": "Codegen Health Alert",
    "attachments": [
        {
            "color": "$([[ "$severity" == "error" ]] && echo "danger" || echo "warning")",
            "fields": [
                {
                    "title": "Severity",
                    "value": "$severity",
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
        
        curl -s -X POST -H "Content-Type: application/json" -d "$payload" "$ALERT_WEBHOOK" >/dev/null 2>&1 || true
    fi
}

# Generate JSON output
output_json() {
    local overall_status="healthy"
    local timestamp
    timestamp=$(date -Iseconds)
    
    # Determine overall status
    for component in "${!HEALTH_STATUS[@]}"; do
        if [[ "${HEALTH_STATUS[$component]}" == "unhealthy" ]]; then
            overall_status="unhealthy"
            break
        elif [[ "${HEALTH_STATUS[$component]}" == "warning" ]] && [[ "$overall_status" == "healthy" ]]; then
            overall_status="warning"
        fi
    done
    
    echo "{"
    echo "  \"timestamp\": \"$timestamp\","
    echo "  \"overall_status\": \"$overall_status\","
    echo "  \"backend_url\": \"$BACKEND_URL\","
    echo "  \"components\": {"
    
    local first=true
    for component in "${!HEALTH_STATUS[@]}"; do
        if [[ "$first" == "true" ]]; then
            first=false
        else
            echo ","
        fi
        echo -n "    \"$component\": {"
        echo -n "\"status\": \"${HEALTH_STATUS[$component]}\", "
        echo -n "\"details\": \"${HEALTH_DETAILS[$component]}\""
        echo -n "}"
    done
    
    echo ""
    echo "  }"
    echo "}"
}

# Generate text output
output_text() {
    local overall_status="healthy"
    
    # Determine overall status
    for component in "${!HEALTH_STATUS[@]}"; do
        if [[ "${HEALTH_STATUS[$component]}" == "unhealthy" ]]; then
            overall_status="unhealthy"
            break
        elif [[ "${HEALTH_STATUS[$component]}" == "warning" ]] && [[ "$overall_status" == "healthy" ]]; then
            overall_status="warning"
        fi
    done
    
    echo
    echo "=== Codegen Application Health Check ==="
    echo "Timestamp: $(date)"
    echo "Backend URL: $BACKEND_URL"
    echo
    
    case "$overall_status" in
        "healthy")
            log_success "Overall Status: HEALTHY"
            ;;
        "warning")
            log_warning "Overall Status: WARNING"
            ;;
        "unhealthy")
            log_error "Overall Status: UNHEALTHY"
            ;;
    esac
    
    echo
    echo "Component Status:"
    
    for component in docker backend api database ssl system; do
        if [[ -n "${HEALTH_STATUS[$component]:-}" ]]; then
            local status="${HEALTH_STATUS[$component]}"
            local details="${HEALTH_DETAILS[$component]}"
            
            case "$status" in
                "healthy")
                    echo -e "  ${GREEN}✓${NC} $component: $details"
                    ;;
                "warning")
                    echo -e "  ${YELLOW}⚠${NC} $component: $details"
                    ;;
                "unhealthy")
                    echo -e "  ${RED}✗${NC} $component: $details"
                    ;;
            esac
        fi
    done
    
    echo
    echo "========================================="
}

# Main health check function
run_health_checks() {
    log_info "Starting health checks..."
    
    check_docker_containers
    check_backend_health
    check_api_endpoints
    check_database
    check_ssl_certificate
    check_system_resources
    
    log_info "Health checks completed"
}

# Main execution
main() {
    # Run all health checks
    run_health_checks
    
    # Generate output
    if [[ "$JSON_OUTPUT" == "true" ]]; then
        output_json
    else
        output_text
    fi
    
    # Send alerts if needed
    local unhealthy_components=()
    local warning_components=()
    
    for component in "${!HEALTH_STATUS[@]}"; do
        case "${HEALTH_STATUS[$component]}" in
            "unhealthy")
                unhealthy_components+=("$component")
                ;;
            "warning")
                warning_components+=("$component")
                ;;
        esac
    done
    
    if [[ ${#unhealthy_components[@]} -gt 0 ]]; then
        local message="Unhealthy components: ${unhealthy_components[*]}"
        send_alert "$message" "error"
        exit 2
    elif [[ ${#warning_components[@]} -gt 0 ]]; then
        local message="Warning components: ${warning_components[*]}"
        send_alert "$message" "warning"
        exit 1
    fi
    
    exit 0
}

# Parse arguments and run
parse_args "$@"
main