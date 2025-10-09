#!/bin/bash

# Chrome Extension Environment Setup Script for Linux/macOS
# Configures Chrome extension to connect to Red Hat production server

set -euo pipefail

# Default values
ENVIRONMENT="production"
TEST_CONNECTION=false
VERBOSE=false

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
EXTENSION_PATH="./chrome-extension"
CONFIG_FILE="$EXTENSION_PATH/config.js"
MANIFEST_FILE="$EXTENSION_PATH/manifest.json"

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
Chrome Extension Environment Setup Script

Usage: $0 -s SERVER_URL [OPTIONS]

Required:
    -s, --server-url URL    Red Hat server URL (e.g., https://your-server.com:3001)

Options:
    -e, --environment ENV   Environment name (default: production)
    -t, --test-connection   Test connection to server before setup
    -v, --verbose          Enable verbose output
    -h, --help             Show this help message

Examples:
    $0 -s https://redhat-server.company.com:3001
    $0 -s https://10.0.1.100:3001 -t -e production
    $0 --server-url https://codegen.internal.com:3001 --test-connection

EOF
}

# Parse command line arguments
parse_args() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            -s|--server-url)
                SERVER_URL="$2"
                shift 2
                ;;
            -e|--environment)
                ENVIRONMENT="$2"
                shift 2
                ;;
            -t|--test-connection)
                TEST_CONNECTION=true
                shift
                ;;
            -v|--verbose)
                VERBOSE=true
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

    if [[ -z "${SERVER_URL:-}" ]]; then
        log_error "Server URL is required"
        usage
        exit 1
    fi
}

# Validate server URL format
validate_server_url() {
    if [[ ! "$SERVER_URL" =~ ^https?:// ]]; then
        log_error "Server URL must start with http:// or https://"
        exit 1
    fi
    
    log_info "Validating server URL: $SERVER_URL"
}

# Test server connection
test_server_connection() {
    log_info "Testing connection to server: $SERVER_URL"
    
    # Test health endpoint
    if curl -f -s --connect-timeout 10 --max-time 30 "$SERVER_URL/health" > /dev/null; then
        log_success "Server health check passed"
        
        # Get server info
        local health_response
        health_response=$(curl -s --connect-timeout 10 --max-time 30 "$SERVER_URL/health" || echo "{}")
        
        if command -v jq > /dev/null; then
            local status version
            status=$(echo "$health_response" | jq -r '.status // "unknown"')
            version=$(echo "$health_response" | jq -r '.version // "unknown"')
            log_info "Server status: $status"
            log_info "Server version: $version"
        fi
    else
        log_error "Failed to connect to server health endpoint"
        return 1
    fi
    
    # Test API endpoint
    if curl -f -s --connect-timeout 10 --max-time 30 "$SERVER_URL/api/health" > /dev/null; then
        log_success "API endpoint accessible"
    else
        log_warning "API endpoint test failed (this may be normal)"
    fi
    
    return 0
}

# Update Chrome extension configuration
update_extension_config() {
    log_info "Updating Chrome extension configuration..."
    
    if [[ ! -d "$EXTENSION_PATH" ]]; then
        log_error "Chrome extension directory not found: $EXTENSION_PATH"
        exit 1
    fi
    
    # Create WebSocket URL from HTTP URL
    local ws_url
    ws_url=$(echo "$SERVER_URL" | sed 's/^https:/wss:/' | sed 's/^http:/ws:/')
    
    # Update config.js
    if [[ -f "$CONFIG_FILE" ]]; then
        log_info "Updating existing config.js"
        
        # Backup original
        cp "$CONFIG_FILE" "$CONFIG_FILE.backup"
        
        # Update production environment URLs
        sed -i.tmp "s|backendUrl: 'https://your-redhat-server\.com:3001'|backendUrl: '$SERVER_URL'|g" "$CONFIG_FILE"
        sed -i.tmp "s|wsUrl: 'wss://your-redhat-server\.com:3001'|wsUrl: '$ws_url'|g" "$CONFIG_FILE"
        
        # Clean up temporary file
        rm -f "$CONFIG_FILE.tmp"
        
        log_success "Updated config.js"
    else
        log_warning "config.js not found, creating new configuration..."
        
        cat > "$CONFIG_FILE" << EOF
// Chrome Extension Configuration - Auto-generated
class ExtensionConfig {
    constructor() {
        this.environments = {
            development: {
                backendUrl: 'http://localhost:3001',
                wsUrl: 'ws://localhost:3001',
                name: 'Development'
            },
            production: {
                backendUrl: '$SERVER_URL',
                wsUrl: '$ws_url',
                name: 'Production'
            }
        };
        this.currentEnvironment = Promise.resolve('$ENVIRONMENT');
    }
    
    async getConfig() {
        const env = await this.currentEnvironment;
        return this.environments[env];
    }
    
    async getBackendUrl() {
        const config = await this.getConfig();
        return config.backendUrl;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = ExtensionConfig;
} else {
    window.ExtensionConfig = ExtensionConfig;
}
EOF
        
        log_success "Created new config.js"
    fi
    
    # Update manifest.json host permissions
    if [[ -f "$MANIFEST_FILE" ]]; then
        log_info "Updating manifest.json host permissions"
        
        # Backup original
        cp "$MANIFEST_FILE" "$MANIFEST_FILE.backup"
        
        local server_permission="$SERVER_URL/*"
        
        # Check if permission already exists
        if ! grep -q "$server_permission" "$MANIFEST_FILE"; then
            # Add new host permission using jq if available, otherwise use sed
            if command -v jq > /dev/null; then
                local temp_manifest
                temp_manifest=$(jq --arg perm "$server_permission" '.host_permissions += [$perm]' "$MANIFEST_FILE")
                echo "$temp_manifest" > "$MANIFEST_FILE"
            else
                # Fallback to sed (less reliable but works without jq)
                sed -i.tmp "s|\"host_permissions\": \[|\"host_permissions\": [\n    \"$server_permission\",|" "$MANIFEST_FILE"
                rm -f "$MANIFEST_FILE.tmp"
            fi
            log_success "Updated manifest.json host permissions"
        else
            log_info "Host permissions already configured"
        fi
    fi
}

# Create Chrome extension package
create_extension_package() {
    log_info "Creating Chrome extension package..."
    
    local package_path="./chrome-extension-production.zip"
    
    # Remove existing package
    [[ -f "$package_path" ]] && rm -f "$package_path"
    
    # Create zip package excluding development files
    (cd "$EXTENSION_PATH" && zip -r "../chrome-extension-production.zip" . \
        -x "*.md" "*.log" "node_modules/*" ".git/*" "package.json" "package-lock.json" \
        "*.backup" "*.tmp")
    
    log_success "Chrome extension package created: $package_path"
}

# Generate installation instructions
generate_instructions() {
    local instructions_file="./CHROME_EXTENSION_SETUP.txt"
    
    cat > "$instructions_file" << EOF
Chrome Extension Installation Instructions
========================================

1. Open Chrome and navigate to: chrome://extensions/
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked" button
4. Select the chrome-extension folder: $(pwd)/chrome-extension
   OR
   Click "Load packed" and select: chrome-extension-production.zip

5. The extension should now appear in your extensions list
6. Click the extension icon in the toolbar to open the popup
7. Verify the server connection shows: $SERVER_URL

Configuration Details:
- Server URL: $SERVER_URL
- Environment: $ENVIRONMENT
- Health Check: $SERVER_URL/health

Troubleshooting:
- If connection fails, check firewall settings
- Ensure the server is accessible from your network
- Verify SSL certificate if using HTTPS
- Check browser console for error messages
- Review extension console in chrome://extensions/

For support, check the server logs and extension console.

Generated on: $(date)
EOF
    
    log_success "Installation instructions saved to: $instructions_file"
}

# Cleanup function
cleanup() {
    if [[ "$VERBOSE" == "true" ]]; then
        log_info "Cleaning up temporary files..."
    fi
    
    # Remove any temporary files
    find "$EXTENSION_PATH" -name "*.tmp" -delete 2>/dev/null || true
}

# Main execution function
main() {
    log_info "Chrome Extension Environment Setup"
    log_info "Server URL: $SERVER_URL"
    log_info "Environment: $ENVIRONMENT"
    
    # Validate server URL
    validate_server_url
    
    # Test connection if requested
    if [[ "$TEST_CONNECTION" == "true" ]]; then
        if ! test_server_connection; then
            log_error "Server connection test failed"
            exit 1
        fi
    fi
    
    # Update extension configuration
    update_extension_config
    
    # Create extension package
    create_extension_package
    
    # Generate instructions
    generate_instructions
    
    log_success "Chrome extension environment setup completed!"
    echo
    log_info "Next steps:"
    log_info "1. Install the Chrome extension using the generated instructions"
    log_info "2. Test the connection from the extension popup"
    log_info "3. Start recording tests on your target websites"
}

# Trap cleanup on exit
trap cleanup EXIT

# Parse arguments and run main function
parse_args "$@"
main