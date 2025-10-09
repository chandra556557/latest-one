#!/bin/bash

# Codegen Application Monitoring Script
# Monitors system health, application performance, and sends alerts

set -euo pipefail

# Configuration
MONITOR_INTERVAL="${MONITOR_INTERVAL:-60}"
LOG_FILE="${LOG_FILE:-/var/log/codegen/monitoring.log}"
ALERT_WEBHOOK="${ALERT_WEBHOOK:-}"
METRICS_FILE="${METRICS_FILE:-/var/log/codegen/metrics.json}"
CPU_THRESHOLD="${CPU_THRESHOLD:-80}"
MEMORY_THRESHOLD="${MEMORY_THRESHOLD:-85}"
DISK_THRESHOLD="${DISK_THRESHOLD:-90}"
RESPONSE_TIME_THRESHOLD="${RESPONSE_TIME_THRESHOLD:-5000}"
ERROR_RATE_THRESHOLD="${ERROR_RATE_THRESHOLD:-5}"
BACKEND_URL="${BACKEND_URL:-http://localhost:3001}"
CHECK_INTERVAL="${CHECK_INTERVAL:-300}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging functions
log() {
    local message="$1"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    echo -e "[$timestamp] $message" | tee -a "$LOG_FILE"
}

log_error() {
    log "${RED}ERROR: $1${NC}"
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
Codegen Application Monitoring Script

Usage: $0 [OPTIONS] [COMMAND]

Commands:
    start           Start continuous monitoring (default)
    check           Run single health check
    metrics         Display current metrics
    alerts          Test alert system
    status          Show monitoring status
    stop            Stop monitoring daemon

Options:
    -i, --interval SEC      Monitoring interval in seconds (default: 60)
    -l, --log-file FILE     Log file path (default: /var/log/codegen/monitoring.log)
    -m, --metrics FILE      Metrics file path (default: /var/log/codegen/metrics.json)
    -w, --webhook URL       Alert webhook URL
    -u, --backend-url URL   Backend URL to monitor (default: http://localhost:3001)
    --cpu-threshold PCT     CPU usage alert threshold (default: 80)
    --memory-threshold PCT  Memory usage alert threshold (default: 85)
    --disk-threshold PCT    Disk usage alert threshold (default: 90)
    --response-threshold MS Response time alert threshold (default: 5000)
    --error-threshold PCT   Error rate alert threshold (default: 5)
    -v, --verbose          Enable verbose output
    -h, --help             Show this help message

Examples:
    $0 start                                    # Start monitoring
    $0 check                                    # Single health check
    $0 metrics                                  # Show current metrics
    $0 -i 30 -w http://alerts.company.com      # Custom interval and webhook

Environment Variables:
    MONITOR_INTERVAL        Monitoring interval in seconds
    LOG_FILE               Log file path
    ALERT_WEBHOOK          Webhook URL for alerts
    METRICS_FILE           Metrics file path
    CPU_THRESHOLD          CPU usage alert threshold
    MEMORY_THRESHOLD       Memory usage alert threshold
    DISK_THRESHOLD         Disk usage alert threshold
    RESPONSE_TIME_THRESHOLD Response time alert threshold
    ERROR_RATE_THRESHOLD   Error rate alert threshold
    BACKEND_URL            Backend URL to monitor

EOF
}

# Parse command line arguments
parse_args() {
    COMMAND="start"
    
    while [[ $# -gt 0 ]]; do
        case $1 in
            start|check|metrics|alerts|status|stop)
                COMMAND="$1"
                shift
                ;;
            -i|--interval)
                MONITOR_INTERVAL="$2"
                shift 2
                ;;
            -l|--log-file)
                LOG_FILE="$2"
                shift 2
                ;;
            -m|--metrics)
                METRICS_FILE="$2"
                shift 2
                ;;
            -w|--webhook)
                ALERT_WEBHOOK="$2"
                shift 2
                ;;
            -u|--backend-url)
                BACKEND_URL="$2"
                shift 2
                ;;
            --cpu-threshold)
                CPU_THRESHOLD="$2"
                shift 2
                ;;
            --memory-threshold)
                MEMORY_THRESHOLD="$2"
                shift 2
                ;;
            --disk-threshold)
                DISK_THRESHOLD="$2"
                shift 2
                ;;
            --response-threshold)
                RESPONSE_TIME_THRESHOLD="$2"
                shift 2
                ;;
            --error-threshold)
                ERROR_RATE_THRESHOLD="$2"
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

# Send alert notification
send_alert() {
    local title="$1"
    local message="$2"
    local severity="${3:-warning}"
    local timestamp=$(date -Iseconds)
    
    log_warning "ALERT: $title - $message"
    
    if [[ -n "$ALERT_WEBHOOK" ]] && command_exists curl; then
        local color
        case "$severity" in
            "critical") color="danger" ;;
            "warning") color="warning" ;;
            "info") color="good" ;;
            *) color="warning" ;;
        esac
        
        local payload
        payload=$(cat << EOF
{
    "text": "Codegen Monitoring Alert",
    "attachments": [
        {
            "color": "$color",
            "fields": [
                {
                    "title": "Alert",
                    "value": "$title",
                    "short": true
                },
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
                    "title": "Timestamp",
                    "value": "$timestamp",
                    "short": true
                },
                {
                    "title": "Details",
                    "value": "$message",
                    "short": false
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

# Get system metrics
get_system_metrics() {
    local metrics="{}"
    
    # CPU usage
    if command_exists top; then
        local cpu_usage
        cpu_usage=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | sed 's/%us,//' | sed 's/,//')
        metrics=$(echo "$metrics" | jq --arg cpu "$cpu_usage" '. + {cpu_usage: $cpu}')
    fi
    
    # Memory usage
    if command_exists free; then
        local memory_info
        memory_info=$(free -m | awk 'NR==2{printf "%.1f", $3*100/$2}')
        metrics=$(echo "$metrics" | jq --arg mem "$memory_info" '. + {memory_usage: $mem}')
    fi
    
    # Disk usage
    local disk_usage
    disk_usage=$(df -h / | awk 'NR==2{print $5}' | sed 's/%//')
    metrics=$(echo "$metrics" | jq --arg disk "$disk_usage" '. + {disk_usage: $disk}')
    
    # Load average
    local load_avg
    load_avg=$(uptime | awk -F'load average:' '{print $2}' | sed 's/^ *//')
    metrics=$(echo "$metrics" | jq --arg load "$load_avg" '. + {load_average: $load}')
    
    # Network connections
    if command_exists netstat; then
        local connections
        connections=$(netstat -an | grep :3001 | wc -l)
        metrics=$(echo "$metrics" | jq --arg conn "$connections" '. + {active_connections: ($conn | tonumber)}')
    fi
    
    # Docker container status
    if command_exists docker; then
        local running_containers
        running_containers=$(docker ps --filter "name=codegen" --format "{{.Names}}" | wc -l)
        metrics=$(echo "$metrics" | jq --arg containers "$running_containers" '. + {running_containers: ($containers | tonumber)}')
        
        # Container resource usage
        local container_stats
        container_stats=$(docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}" 2>/dev/null | grep codegen || echo "")
        if [[ -n "$container_stats" ]]; then
            metrics=$(echo "$metrics" | jq --arg stats "$container_stats" '. + {container_stats: $stats}')
        fi
    fi
    
    # Add timestamp
    local timestamp=$(date -Iseconds)
    metrics=$(echo "$metrics" | jq --arg ts "$timestamp" '. + {timestamp: $ts}')
    
    echo "$metrics"
}

# Check application health
check_application_health() {
    local health_status="{}"
    local timestamp=$(date -Iseconds)
    
    # Backend health check
    if command_exists curl; then
        local backend_response
        local backend_time
        local backend_status
        
        backend_response=$(curl -s -w "%{http_code}:%{time_total}" -o /dev/null "$BACKEND_URL/health" 2>/dev/null || echo "000:0")
        backend_status=$(echo "$backend_response" | cut -d: -f1)
        backend_time=$(echo "$backend_response" | cut -d: -f2)
        backend_time_ms=$(echo "$backend_time * 1000" | bc -l 2>/dev/null | cut -d. -f1)
        
        health_status=$(echo "$health_status" | jq --arg status "$backend_status" --arg time "$backend_time_ms" '. + {
            backend: {
                status_code: ($status | tonumber),
                response_time_ms: ($time | tonumber),
                healthy: ($status == "200")
            }
        }')
        
        # API endpoints check
        local api_endpoints=("/api/health" "/api/status" "/api/version")
        local api_results="[]"
        
        for endpoint in "${api_endpoints[@]}"; do
            local api_response
            local api_status
            local api_time
            
            api_response=$(curl -s -w "%{http_code}:%{time_total}" -o /dev/null "$BACKEND_URL$endpoint" 2>/dev/null || echo "000:0")
            api_status=$(echo "$api_response" | cut -d: -f1)
            api_time=$(echo "$api_response" | cut -d: -f2)
            api_time_ms=$(echo "$api_time * 1000" | bc -l 2>/dev/null | cut -d. -f1)
            
            api_results=$(echo "$api_results" | jq --arg endpoint "$endpoint" --arg status "$api_status" --arg time "$api_time_ms" '. + [{
                endpoint: $endpoint,
                status_code: ($status | tonumber),
                response_time_ms: ($time | tonumber),
                healthy: ($status == "200")
            }]')
        done
        
        health_status=$(echo "$health_status" | jq --argjson apis "$api_results" '. + {api_endpoints: $apis}')
    fi
    
    # Database connectivity check
    if command_exists docker; then
        local db_container
        db_container=$(docker ps --filter "name=postgres" --format "{{.Names}}" | head -n1)
        
        if [[ -n "$db_container" ]]; then
            local db_status
            if docker exec "$db_container" pg_isready -U codegen >/dev/null 2>&1; then
                db_status="healthy"
            else
                db_status="unhealthy"
            fi
            
            health_status=$(echo "$health_status" | jq --arg status "$db_status" '. + {
                database: {
                    status: $status,
                    healthy: ($status == "healthy")
                }
            }')
        fi
    fi
    
    # SSL certificate check
    if command_exists openssl; then
        local cert_file="/etc/ssl/certs/codegen.crt"
        if [[ -f "$cert_file" ]]; then
            local cert_expiry
            cert_expiry=$(openssl x509 -in "$cert_file" -noout -enddate 2>/dev/null | cut -d= -f2)
            local days_until_expiry
            days_until_expiry=$(( ($(date -d "$cert_expiry" +%s) - $(date +%s)) / 86400 ))
            
            health_status=$(echo "$health_status" | jq --arg expiry "$cert_expiry" --arg days "$days_until_expiry" '. + {
                ssl_certificate: {
                    expiry_date: $expiry,
                    days_until_expiry: ($days | tonumber),
                    healthy: (($days | tonumber) > 30)
                }
            }')
        fi
    fi
    
    # Add timestamp
    health_status=$(echo "$health_status" | jq --arg ts "$timestamp" '. + {timestamp: $ts}')
    
    echo "$health_status"
}

# Check thresholds and send alerts
check_thresholds() {
    local metrics="$1"
    local health="$2"
    
    # CPU threshold check
    local cpu_usage
    cpu_usage=$(echo "$metrics" | jq -r '.cpu_usage // "0"' | sed 's/%//')
    if (( $(echo "$cpu_usage > $CPU_THRESHOLD" | bc -l) )); then
        send_alert "High CPU Usage" "CPU usage is ${cpu_usage}% (threshold: ${CPU_THRESHOLD}%)" "warning"
    fi
    
    # Memory threshold check
    local memory_usage
    memory_usage=$(echo "$metrics" | jq -r '.memory_usage // "0"')
    if (( $(echo "$memory_usage > $MEMORY_THRESHOLD" | bc -l) )); then
        send_alert "High Memory Usage" "Memory usage is ${memory_usage}% (threshold: ${MEMORY_THRESHOLD}%)" "warning"
    fi
    
    # Disk threshold check
    local disk_usage
    disk_usage=$(echo "$metrics" | jq -r '.disk_usage // "0"')
    if (( $(echo "$disk_usage > $DISK_THRESHOLD" | bc -l) )); then
        send_alert "High Disk Usage" "Disk usage is ${disk_usage}% (threshold: ${DISK_THRESHOLD}%)" "critical"
    fi
    
    # Backend response time check
    local response_time
    response_time=$(echo "$health" | jq -r '.backend.response_time_ms // 0')
    if (( response_time > RESPONSE_TIME_THRESHOLD )); then
        send_alert "Slow Backend Response" "Backend response time is ${response_time}ms (threshold: ${RESPONSE_TIME_THRESHOLD}ms)" "warning"
    fi
    
    # Backend health check
    local backend_healthy
    backend_healthy=$(echo "$health" | jq -r '.backend.healthy // false')
    if [[ "$backend_healthy" != "true" ]]; then
        local status_code
        status_code=$(echo "$health" | jq -r '.backend.status_code // 0')
        send_alert "Backend Unhealthy" "Backend health check failed with status code: $status_code" "critical"
    fi
    
    # Database health check
    local db_healthy
    db_healthy=$(echo "$health" | jq -r '.database.healthy // false')
    if [[ "$db_healthy" != "true" ]]; then
        send_alert "Database Unhealthy" "Database connectivity check failed" "critical"
    fi
    
    # SSL certificate expiry check
    local cert_days
    cert_days=$(echo "$health" | jq -r '.ssl_certificate.days_until_expiry // 999')
    if (( cert_days < 30 )); then
        send_alert "SSL Certificate Expiring" "SSL certificate expires in $cert_days days" "warning"
    fi
    
    # Container count check
    local running_containers
    running_containers=$(echo "$metrics" | jq -r '.running_containers // 0')
    if (( running_containers == 0 )); then
        send_alert "No Running Containers" "No Codegen containers are currently running" "critical"
    fi
}

# Save metrics to file
save_metrics() {
    local metrics="$1"
    local health="$2"
    
    # Ensure metrics directory exists
    mkdir -p "$(dirname "$METRICS_FILE")"
    
    # Combine metrics and health data
    local combined_data
    combined_data=$(echo "$metrics" | jq --argjson health "$health" '. + {health: $health}')
    
    # Append to metrics file
    echo "$combined_data" >> "$METRICS_FILE"
    
    # Keep only recent metrics (last 7 days)
    local cutoff_date
    cutoff_date=$(date -d "$RETENTION_DAYS days ago" -Iseconds)
    
    # Create temporary file with recent metrics
    local temp_file
    temp_file=$(mktemp)
    
    while IFS= read -r line; do
        local line_timestamp
        line_timestamp=$(echo "$line" | jq -r '.timestamp // ""')
        
        if [[ -n "$line_timestamp" ]] && [[ "$line_timestamp" > "$cutoff_date" ]]; then
            echo "$line" >> "$temp_file"
        fi
    done < "$METRICS_FILE"
    
    # Replace metrics file with filtered data
    mv "$temp_file" "$METRICS_FILE"
}

# Display current metrics
display_metrics() {
    log_info "Collecting current metrics..."
    
    local metrics
    metrics=$(get_system_metrics)
    
    local health
    health=$(check_application_health)
    
    echo
    echo "=== System Metrics ==="
    echo "$metrics" | jq -r '
        "CPU Usage: " + (.cpu_usage // "N/A") +
        "\nMemory Usage: " + (.memory_usage // "N/A") + "%" +
        "\nDisk Usage: " + (.disk_usage // "N/A") + "%" +
        "\nLoad Average: " + (.load_average // "N/A") +
        "\nActive Connections: " + (.active_connections // 0 | tostring) +
        "\nRunning Containers: " + (.running_containers // 0 | tostring)
    '
    
    echo
    echo "=== Application Health ==="
    echo "$health" | jq -r '
        "Backend Status: " + (.backend.status_code // 0 | tostring) + " (" + (.backend.response_time_ms // 0 | tostring) + "ms)" +
        "\nDatabase: " + (.database.status // "N/A") +
        "\nSSL Certificate: " + (if .ssl_certificate.days_until_expiry then (.ssl_certificate.days_until_expiry | tostring) + " days until expiry" else "N/A" end)
    '
    
    echo
    echo "=== API Endpoints ==="
    echo "$health" | jq -r '.api_endpoints[]? | "  " + .endpoint + ": " + (.status_code | tostring) + " (" + (.response_time_ms | tostring) + "ms)"'
}

# Run single health check
run_health_check() {
    log_info "Running health check..."
    
    local metrics
    metrics=$(get_system_metrics)
    
    local health
    health=$(check_application_health)
    
    # Check thresholds
    check_thresholds "$metrics" "$health"
    
    # Save metrics
    save_metrics "$metrics" "$health"
    
    # Display summary
    local overall_status="healthy"
    
    # Check if any critical issues
    local backend_healthy
    backend_healthy=$(echo "$health" | jq -r '.backend.healthy // false')
    
    local db_healthy
    db_healthy=$(echo "$health" | jq -r '.database.healthy // false')
    
    if [[ "$backend_healthy" != "true" ]] || [[ "$db_healthy" != "true" ]]; then
        overall_status="unhealthy"
    fi
    
    if [[ "$overall_status" == "healthy" ]]; then
        log_success "Health check completed - System is healthy"
    else
        log_error "Health check completed - System has issues"
    fi
    
    return 0
}

# Start continuous monitoring
start_monitoring() {
    log_info "Starting continuous monitoring (interval: ${MONITOR_INTERVAL}s)..."
    
    # Create PID file
    local pid_file="/var/run/codegen-monitor.pid"
    echo $$ > "$pid_file"
    
    # Cleanup function
    cleanup() {
        log_info "Stopping monitoring..."
        rm -f "$pid_file"
        exit 0
    }
    
    # Set up signal handlers
    trap cleanup SIGTERM SIGINT
    
    # Main monitoring loop
    while true; do
        run_health_check
        sleep "$MONITOR_INTERVAL"
    done
}

# Stop monitoring daemon
stop_monitoring() {
    local pid_file="/var/run/codegen-monitor.pid"
    
    if [[ -f "$pid_file" ]]; then
        local pid
        pid=$(cat "$pid_file")
        
        if kill -0 "$pid" 2>/dev/null; then
            log_info "Stopping monitoring daemon (PID: $pid)..."
            kill "$pid"
            rm -f "$pid_file"
            log_success "Monitoring daemon stopped"
        else
            log_warning "Monitoring daemon not running"
            rm -f "$pid_file"
        fi
    else
        log_warning "No monitoring daemon found"
    fi
}

# Show monitoring status
show_status() {
    local pid_file="/var/run/codegen-monitor.pid"
    
    if [[ -f "$pid_file" ]]; then
        local pid
        pid=$(cat "$pid_file")
        
        if kill -0 "$pid" 2>/dev/null; then
            log_info "Monitoring daemon is running (PID: $pid)"
            
            # Show recent metrics
            if [[ -f "$METRICS_FILE" ]]; then
                echo
                echo "Recent metrics:"
                tail -n 1 "$METRICS_FILE" | jq -r '
                    "  Timestamp: " + .timestamp +
                    "\n  CPU: " + (.cpu_usage // "N/A") +
                    "\n  Memory: " + (.memory_usage // "N/A") + "%" +
                    "\n  Disk: " + (.disk_usage // "N/A") + "%" +
                    "\n  Backend: " + (if .health.backend.healthy then "healthy" else "unhealthy" end)
                '
            fi
        else
            log_warning "Monitoring daemon not running (stale PID file)"
            rm -f "$pid_file"
        fi
    else
        log_info "Monitoring daemon is not running"
    fi
}

# Test alert system
test_alerts() {
    log_info "Testing alert system..."
    
    if [[ -n "$ALERT_WEBHOOK" ]]; then
        send_alert "Test Alert" "This is a test alert from the monitoring system" "info"
        log_success "Test alert sent"
    else
        log_warning "No alert webhook configured"
    fi
}

# Initialize logging
init_logging() {
    # Ensure log directory exists
    mkdir -p "$(dirname "$LOG_FILE")"
    
    # Rotate log if it's too large (>10MB)
    if [[ -f "$LOG_FILE" ]] && [[ $(stat -f%z "$LOG_FILE" 2>/dev/null || stat -c%s "$LOG_FILE" 2>/dev/null || echo 0) -gt 10485760 ]]; then
        mv "$LOG_FILE" "${LOG_FILE}.old"
        touch "$LOG_FILE"
    fi
}

# Main execution
main() {
    # Initialize logging
    init_logging
    
    # Check dependencies
    local missing_deps=()
    
    if ! command_exists jq; then
        missing_deps+=("jq")
    fi
    
    if ! command_exists bc; then
        missing_deps+=("bc")
    fi
    
    if [[ ${#missing_deps[@]} -gt 0 ]]; then
        log_error "Missing dependencies: ${missing_deps[*]}"
        exit 1
    fi
    
    # Execute command
    case "$COMMAND" in
        "start")
            start_monitoring
            ;;
        "check")
            run_health_check
            ;;
        "metrics")
            display_metrics
            ;;
        "alerts")
            test_alerts
            ;;
        "status")
            show_status
            ;;
        "stop")
            stop_monitoring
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