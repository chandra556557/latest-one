#!/bin/bash

# AI Playwright Extension Health Check Script for Red Hat 8
# This script performs comprehensive health checks for the deployed system

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
BACKEND_URL="http://localhost:3001"
EXTENSION_PATH="/opt/ai-playwright-extension/chrome-extension"
SERVICE_NAME="ai-playwright-backend"
CONFIG_FILE="/opt/ai-playwright-extension/chrome-extension/production-config.json"

# Logging
LOG_FILE="/var/log/ai-playwright-health-check.log"
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')

# Functions
log_message() {
    echo "[$TIMESTAMP] $1" | sudo tee -a "$LOG_FILE" > /dev/null
    echo -e "$1"
}

print_header() {
    echo -e "\n${BLUE}=== $1 ===${NC}"
    log_message "=== $1 ==="
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
    log_message "SUCCESS: $1"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
    log_message "WARNING: $1"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
    log_message "ERROR: $1"
}

check_command() {
    if command -v "$1" &> /dev/null; then
        print_success "$1 is installed"
        return 0
    else
        print_error "$1 is not installed"
        return 1
    fi
}

check_service() {
    if systemctl is-active --quiet "$1"; then
        print_success "Service $1 is running"
        return 0
    else
        print_error "Service $1 is not running"
        return 1
    fi
}

check_port() {
    if netstat -tlnp 2>/dev/null | grep -q ":$1 "; then
        print_success "Port $1 is open and listening"
        return 0
    else
        print_error "Port $1 is not listening"
        return 1
    fi
}

check_url() {
    local url="$1"
    local expected_status="${2:-200}"
    
    if curl -s -o /dev/null -w "%{http_code}" "$url" | grep -q "$expected_status"; then
        print_success "URL $url is accessible (HTTP $expected_status)"
        return 0
    else
        print_error "URL $url is not accessible or returned unexpected status"
        return 1
    fi
}

check_file() {
    if [[ -f "$1" ]]; then
        print_success "File $1 exists"
        return 0
    else
        print_error "File $1 does not exist"
        return 1
    fi
}

check_directory() {
    if [[ -d "$1" ]]; then
        print_success "Directory $1 exists"
        return 0
    else
        print_error "Directory $1 does not exist"
        return 1
    fi
}

# Main health check function
main() {
    log_message "Starting AI Playwright Extension Health Check"
    
    local errors=0
    local warnings=0
    
    # System Requirements Check
    print_header "System Requirements"
    
    # Check OS
    if [[ -f /etc/redhat-release ]]; then
        local os_version=$(cat /etc/redhat-release)
        print_success "Running on: $os_version"
    else
        print_warning "Not running on Red Hat Enterprise Linux"
        ((warnings++))
    fi
    
    # Check available memory
    local memory_gb=$(free -g | awk '/^Mem:/{print $2}')
    if [[ $memory_gb -ge 4 ]]; then
        print_success "Memory: ${memory_gb}GB (sufficient)"
    else
        print_warning "Memory: ${memory_gb}GB (recommended: 4GB+)"
        ((warnings++))
    fi
    
    # Check disk space
    local disk_space=$(df -h /opt | awk 'NR==2{print $4}')
    print_success "Available disk space in /opt: $disk_space"
    
    # Dependencies Check
    print_header "Dependencies"
    
    check_command "node" || ((errors++))
    check_command "npm" || ((errors++))
    check_command "google-chrome" || ((errors++))
    check_command "curl" || ((errors++))
    check_command "systemctl" || ((errors++))
    
    # Version checks
    if command -v node &> /dev/null; then
        local node_version=$(node --version)
        print_success "Node.js version: $node_version"
    fi
    
    if command -v google-chrome &> /dev/null; then
        local chrome_version=$(google-chrome --version 2>/dev/null || echo "Unknown")
        print_success "Chrome version: $chrome_version"
    fi
    
    # File System Check
    print_header "File System"
    
    check_directory "/opt/ai-playwright-extension" || ((errors++))
    check_directory "$EXTENSION_PATH" || ((errors++))
    check_file "$EXTENSION_PATH/manifest.json" || ((errors++))
    check_file "$EXTENSION_PATH/background.js" || ((errors++))
    check_file "$EXTENSION_PATH/content-script.js" || ((errors++))
    check_file "$EXTENSION_PATH/popup.html" || ((errors++))
    
    # Check configuration file
    if check_file "$CONFIG_FILE"; then
        if jq empty "$CONFIG_FILE" 2>/dev/null; then
            print_success "Configuration file is valid JSON"
        else
            print_error "Configuration file contains invalid JSON"
            ((errors++))
        fi
    else
        ((errors++))
    fi
    
    # Service Check
    print_header "Backend Service"
    
    check_service "$SERVICE_NAME" || ((errors++))
    
    # Check service logs for errors
    if systemctl is-active --quiet "$SERVICE_NAME"; then
        local error_count=$(journalctl -u "$SERVICE_NAME" --since "1 hour ago" | grep -i error | wc -l)
        if [[ $error_count -eq 0 ]]; then
            print_success "No errors in service logs (last hour)"
        else
            print_warning "$error_count errors found in service logs (last hour)"
            ((warnings++))
        fi
    fi
    
    # Network Check
    print_header "Network Connectivity"
    
    check_port "3001" || ((errors++))
    
    # Check firewall
    if firewall-cmd --list-ports 2>/dev/null | grep -q "3001/tcp"; then
        print_success "Port 3001 is open in firewall"
    else
        print_error "Port 3001 is not open in firewall"
        ((errors++))
    fi
    
    # Backend API Check
    print_header "Backend API"
    
    if check_url "$BACKEND_URL/api/health"; then
        # Check API response content
        local api_response=$(curl -s "$BACKEND_URL/api/health" 2>/dev/null)
        if echo "$api_response" | jq -e '.status == "healthy"' >/dev/null 2>&1; then
            print_success "Backend API health check passed"
            
            # Check individual services
            local services=("playwright" "testRunner" "healingEngine" "codegen")
            for service in "${services[@]}"; do
                if echo "$api_response" | jq -e ".services.$service == true" >/dev/null 2>&1; then
                    print_success "Service $service is healthy"
                else
                    print_error "Service $service is not healthy"
                    ((errors++))
                fi
            done
        else
            print_error "Backend API returned unhealthy status"
            ((errors++))
        fi
    else
        ((errors++))
    fi
    
    # Chrome Extension Check
    print_header "Chrome Extension"
    
    # Validate manifest.json
    if [[ -f "$EXTENSION_PATH/manifest.json" ]]; then
        if jq empty "$EXTENSION_PATH/manifest.json" 2>/dev/null; then
            print_success "Extension manifest.json is valid"
            
            # Check manifest version
            local manifest_version=$(jq -r '.manifest_version' "$EXTENSION_PATH/manifest.json")
            if [[ "$manifest_version" == "3" ]]; then
                print_success "Using Manifest V3 (recommended)"
            else
                print_warning "Using Manifest V$manifest_version (V3 recommended)"
                ((warnings++))
            fi
            
            # Check required permissions
            local permissions=("activeTab" "storage" "scripting")
            for permission in "${permissions[@]}"; do
                if jq -e ".permissions | contains([\"$permission\"])" "$EXTENSION_PATH/manifest.json" >/dev/null 2>&1; then
                    print_success "Permission '$permission' is granted"
                else
                    print_error "Permission '$permission' is missing"
                    ((errors++))
                fi
            done
        else
            print_error "Extension manifest.json is invalid JSON"
            ((errors++))
        fi
    fi
    
    # Check icon files
    local icons=("icon16.svg" "icon32.svg" "icon48.svg" "icon128.svg")
    for icon in "${icons[@]}"; do
        check_file "$EXTENSION_PATH/icons/$icon" || ((warnings++))
    done
    
    # Performance Check
    print_header "Performance Metrics"
    
    # Check CPU usage
    local cpu_usage=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | cut -d'%' -f1)
    print_success "CPU usage: ${cpu_usage}%"
    
    # Check memory usage
    local memory_usage=$(free | grep Mem | awk '{printf("%.1f", $3/$2 * 100.0)}')
    print_success "Memory usage: ${memory_usage}%"
    
    # Check backend process
    if pgrep -f "npm run dev:server" >/dev/null; then
        local backend_pid=$(pgrep -f "npm run dev:server")
        local backend_memory=$(ps -p "$backend_pid" -o %mem --no-headers 2>/dev/null | tr -d ' ')
        print_success "Backend process memory usage: ${backend_memory}%"
    else
        print_warning "Backend process not found via pgrep"
        ((warnings++))
    fi
    
    # Security Check
    print_header "Security"
    
    # Check file permissions
    local extension_perms=$(stat -c "%a" "$EXTENSION_PATH" 2>/dev/null)
    if [[ "$extension_perms" == "755" ]]; then
        print_success "Extension directory permissions are correct (755)"
    else
        print_warning "Extension directory permissions: $extension_perms (recommended: 755)"
        ((warnings++))
    fi
    
    # Check for running Chrome processes
    if pgrep -f "google-chrome" >/dev/null; then
        local chrome_count=$(pgrep -f "google-chrome" | wc -l)
        print_success "Chrome processes running: $chrome_count"
    else
        print_warning "No Chrome processes detected"
        ((warnings++))
    fi
    
    # Summary
    print_header "Health Check Summary"
    
    if [[ $errors -eq 0 && $warnings -eq 0 ]]; then
        print_success "All checks passed! System is healthy."
        log_message "Health check completed successfully"
        exit 0
    elif [[ $errors -eq 0 ]]; then
        print_warning "System is functional with $warnings warnings"
        log_message "Health check completed with $warnings warnings"
        exit 1
    else
        print_error "System has $errors errors and $warnings warnings"
        log_message "Health check failed with $errors errors and $warnings warnings"
        
        echo -e "\n${YELLOW}Troubleshooting suggestions:${NC}"
        echo "1. Check service logs: sudo journalctl -u $SERVICE_NAME -f"
        echo "2. Verify firewall: sudo firewall-cmd --list-all"
        echo "3. Test backend manually: curl $BACKEND_URL/api/health"
        echo "4. Check Chrome extension: chrome://extensions/"
        echo "5. Review deployment guide: /opt/ai-playwright-extension/chrome-extension/REDHAT8_DEPLOYMENT.md"
        
        exit 2
    fi
}

# Script execution
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
    # Create log directory if it doesn't exist
    sudo mkdir -p "$(dirname "$LOG_FILE")"
    sudo touch "$LOG_FILE"
    sudo chmod 666 "$LOG_FILE"
    
    echo -e "${BLUE}AI Playwright Extension Health Check${NC}"
    echo -e "${BLUE}====================================${NC}"
    echo "Timestamp: $TIMESTAMP"
    echo "Log file: $LOG_FILE"
    echo ""
    
    main "$@"
fi