# Chrome Extension Environment Setup Script for Windows
# Configures Chrome extension to connect to Red Hat production server

param(
    [Parameter(Mandatory=$true)]
    [string]$ServerUrl,
    
    [Parameter(Mandatory=$false)]
    [string]$Environment = "production",
    
    [Parameter(Mandatory=$false)]
    [switch]$TestConnection = $false
)

# Configuration
$ExtensionPath = ".\chrome-extension"
$ConfigFile = "$ExtensionPath\config.js"
$ManifestFile = "$ExtensionPath\manifest.json"

# Colors for output
$Red = "Red"
$Green = "Green"
$Yellow = "Yellow"
$Blue = "Cyan"

function Write-Log {
    param([string]$Message, [string]$Color = "White")
    Write-Host "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Message" -ForegroundColor $Color
}

function Write-Error-Log {
    param([string]$Message)
    Write-Log "ERROR: $Message" -Color $Red
}

function Write-Success {
    param([string]$Message)
    Write-Log "SUCCESS: $Message" -Color $Green
}

function Write-Warning {
    param([string]$Message)
    Write-Log "WARNING: $Message" -Color $Yellow
}

function Write-Info {
    param([string]$Message)
    Write-Log "INFO: $Message" -Color $Blue
}

# Validate server URL
function Test-ServerUrl {
    param([string]$Url)
    
    try {
        $response = Invoke-WebRequest -Uri "$Url/health" -Method GET -TimeoutSec 10
        if ($response.StatusCode -eq 200) {
            return $true
        }
    }
    catch {
        return $false
    }
    return $false
}

# Update Chrome extension configuration
function Update-ExtensionConfig {
    param([string]$ServerUrl, [string]$Environment)
    
    Write-Info "Updating Chrome extension configuration..."
    
    if (-not (Test-Path $ExtensionPath)) {
        Write-Error-Log "Chrome extension directory not found: $ExtensionPath"
        exit 1
    }
    
    # Update config.js
    if (Test-Path $ConfigFile) {
        $configContent = Get-Content $ConfigFile -Raw
        
        # Update production environment URL
        $configContent = $configContent -replace 'backendUrl: ''https://your-redhat-server\.com:3001''', "backendUrl: '$ServerUrl'"
        $configContent = $configContent -replace 'wsUrl: ''wss://your-redhat-server\.com:3001''', "wsUrl: '$($ServerUrl -replace 'https:', 'wss:' -replace 'http:', 'ws:')'"
        
        Set-Content -Path $ConfigFile -Value $configContent -Encoding UTF8
        Write-Success "Updated config.js"
    }
    else {
        Write-Warning "config.js not found, creating new configuration..."
        
        $newConfig = @"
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
                backendUrl: '$ServerUrl',
                wsUrl: '$($ServerUrl -replace 'https:', 'wss:' -replace 'http:', 'ws:')',
                name: 'Production'
            }
        };
        this.currentEnvironment = Promise.resolve('$Environment');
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
"@
        Set-Content -Path $ConfigFile -Value $newConfig -Encoding UTF8
        Write-Success "Created new config.js"
    }
    
    # Update manifest.json host permissions
    if (Test-Path $ManifestFile) {
        $manifest = Get-Content $ManifestFile -Raw | ConvertFrom-Json
        
        $serverHost = ([System.Uri]$ServerUrl).Host
        $newPermission = "$($ServerUrl)/*"
        
        if ($manifest.host_permissions -notcontains $newPermission) {
            $manifest.host_permissions += $newPermission
            $manifest | ConvertTo-Json -Depth 10 | Set-Content -Path $ManifestFile -Encoding UTF8
            Write-Success "Updated manifest.json host permissions"
        }
        else {
            Write-Info "Host permissions already configured"
        }
    }
}

# Create Chrome extension package
function Create-ExtensionPackage {
    Write-Info "Creating Chrome extension package..."
    
    $packagePath = ".\chrome-extension-production.zip"
    
    if (Test-Path $packagePath) {
        Remove-Item $packagePath -Force
    }
    
    # Create zip package excluding development files
    $excludePatterns = @("*.md", "*.log", "node_modules", ".git", "package.json", "package-lock.json")
    
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    
    $zip = [System.IO.Compression.ZipFile]::Open($packagePath, [System.IO.Compression.ZipArchiveMode]::Create)
    
    Get-ChildItem -Path $ExtensionPath -Recurse | Where-Object {
        $file = $_
        $shouldExclude = $false
        foreach ($pattern in $excludePatterns) {
            if ($file.Name -like $pattern) {
                $shouldExclude = $true
                break
            }
        }
        return -not $shouldExclude -and -not $file.PSIsContainer
    } | ForEach-Object {
        $relativePath = $_.FullName.Substring($ExtensionPath.Length + 1)
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $relativePath)
    }
    
    $zip.Dispose()
    
    Write-Success "Chrome extension package created: $packagePath"
}

# Test connection to server
function Test-ServerConnection {
    param([string]$ServerUrl)
    
    Write-Info "Testing connection to server: $ServerUrl"
    
    try {
        $healthResponse = Invoke-WebRequest -Uri "$ServerUrl/health" -Method GET -TimeoutSec 10
        if ($healthResponse.StatusCode -eq 200) {
            Write-Success "Server health check passed"
            
            $healthData = $healthResponse.Content | ConvertFrom-Json
            Write-Info "Server status: $($healthData.status)"
            Write-Info "Server version: $($healthData.version)"
        }
        else {
            Write-Error-Log "Server health check failed with status: $($healthResponse.StatusCode)"
            return $false
        }
    }
    catch {
        Write-Error-Log "Failed to connect to server: $($_.Exception.Message)"
        return $false
    }
    
    # Test API endpoint
    try {
        $apiResponse = Invoke-WebRequest -Uri "$ServerUrl/api/health" -Method GET -TimeoutSec 10
        if ($apiResponse.StatusCode -eq 200) {
            Write-Success "API endpoint accessible"
        }
    }
    catch {
        Write-Warning "API endpoint test failed: $($_.Exception.Message)"
    }
    
    return $true
}

# Generate installation instructions
function Generate-Instructions {
    param([string]$ServerUrl)
    
    $instructions = @"
Chrome Extension Installation Instructions
========================================

1. Open Chrome and navigate to: chrome://extensions/
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked" button
4. Select the chrome-extension folder: $((Get-Location).Path)\chrome-extension
   OR
   Click "Load packed" and select: chrome-extension-production.zip

5. The extension should now appear in your extensions list
6. Click the extension icon in the toolbar to open the popup
7. Verify the server connection shows: $ServerUrl

Configuration Details:
- Server URL: $ServerUrl
- Environment: $Environment
- Health Check: $ServerUrl/health

Troubleshooting:
- If connection fails, check firewall settings
- Ensure the server is accessible from your network
- Verify SSL certificate if using HTTPS
- Check browser console for error messages

For support, check the server logs and extension console.
"@
    
    $instructionsFile = ".\CHROME_EXTENSION_SETUP.txt"
    Set-Content -Path $instructionsFile -Value $instructions -Encoding UTF8
    Write-Success "Installation instructions saved to: $instructionsFile"
}

# Main execution
function Main {
    Write-Info "Chrome Extension Environment Setup"
    Write-Info "Server URL: $ServerUrl"
    Write-Info "Environment: $Environment"
    
    # Validate inputs
    if (-not $ServerUrl.StartsWith("http")) {
        Write-Error-Log "Server URL must start with http:// or https://"
        exit 1
    }
    
    # Test connection if requested
    if ($TestConnection) {
        if (-not (Test-ServerConnection -ServerUrl $ServerUrl)) {
            Write-Error-Log "Server connection test failed"
            exit 1
        }
    }
    
    # Update extension configuration
    Update-ExtensionConfig -ServerUrl $ServerUrl -Environment $Environment
    
    # Create extension package
    Create-ExtensionPackage
    
    # Generate instructions
    Generate-Instructions -ServerUrl $ServerUrl
    
    Write-Success "Chrome extension environment setup completed!"
    Write-Info ""
    Write-Info "Next steps:"
    Write-Info "1. Install the Chrome extension using the generated instructions"
    Write-Info "2. Test the connection from the extension popup"
    Write-Info "3. Start recording tests on your target websites"
}

# Execute main function
Main