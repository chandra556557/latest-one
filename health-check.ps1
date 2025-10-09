# Health Check Script for Red Hat Deployment
# This script validates the deployment of the AI Playwright Recorder application

Write-Host "=== AI Playwright Recorder - Red Hat Deployment Health Check ===" -ForegroundColor Green

# Function to test HTTP endpoint
function Test-Endpoint {
    param(
        [string]$Url,
        [string]$Description
    )
    
    try {
        Write-Host "Testing $Description..." -ForegroundColor Yellow
        $response = Invoke-WebRequest -Uri $Url -Method GET -TimeoutSec 10
        if ($response.StatusCode -eq 200) {
            Write-Host "✓ $Description - OK (Status: $($response.StatusCode))" -ForegroundColor Green
            return $true
        } else {
            Write-Host "✗ $Description - Failed (Status: $($response.StatusCode))" -ForegroundColor Red
            return $false
        }
    } catch {
        Write-Host "✗ $Description - Error: $($_.Exception.Message)" -ForegroundColor Red
        return $false
    }
}

# Function to check Docker container status
function Test-DockerContainer {
    param(
        [string]$ContainerName
    )
    
    try {
        Write-Host "Checking Docker container: $ContainerName..." -ForegroundColor Yellow
        $containerStatus = docker ps --filter "name=$ContainerName" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
        
        if ($containerStatus -match $ContainerName) {
            Write-Host "✓ Container $ContainerName is running" -ForegroundColor Green
            Write-Host $containerStatus
            return $true
        } else {
            Write-Host "✗ Container $ContainerName is not running" -ForegroundColor Red
            return $false
        }
    } catch {
        Write-Host "✗ Error checking container: $($_.Exception.Message)" -ForegroundColor Red
        return $false
    }
}

# Main health check execution
Write-Host "`n1. Docker Container Health Check" -ForegroundColor Cyan
$containerHealthy = Test-DockerContainer "codegen-test"

Write-Host "`n2. Application Endpoints Health Check" -ForegroundColor Cyan
$endpoints = @(
    @{ Url = "http://localhost:3002/health"; Description = "Health Check Endpoint" },
    @{ Url = "http://localhost:3002/api/swagger"; Description = "API Documentation" },
    @{ Url = "http://localhost:3002/api/test-suites"; Description = "Test Suites API" },
    @{ Url = "http://localhost:3002/api/codegen/status"; Description = "Code Generation Service" }
)

$endpointResults = @()
foreach ($endpoint in $endpoints) {
    $result = Test-Endpoint -Url $endpoint.Url -Description $endpoint.Description
    $endpointResults += $result
}

Write-Host "`n3. System Resources Check" -ForegroundColor Cyan
try {
    $dockerStats = docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}"
    Write-Host "Docker Container Resources:" -ForegroundColor Yellow
    Write-Host $dockerStats
} catch {
    Write-Host "✗ Could not retrieve Docker stats: $($_.Exception.Message)" -ForegroundColor Red
}

# Summary
Write-Host "`n=== Health Check Summary ===" -ForegroundColor Green
$totalChecks = $endpointResults.Count + 1
$passedChecks = ($endpointResults | Where-Object { $_ -eq $true }).Count
if ($containerHealthy) { $passedChecks++ }

Write-Host "Passed: $passedChecks/$totalChecks checks" -ForegroundColor $(if ($passedChecks -eq $totalChecks) { "Green" } else { "Yellow" })

if ($passedChecks -eq $totalChecks) {
    Write-Host "🎉 All health checks passed! Deployment is successful." -ForegroundColor Green
    exit 0
} else {
    Write-Host "⚠️  Some health checks failed. Please review the deployment." -ForegroundColor Yellow
    exit 1
}