# Red Hat Deployment Fix - npm ENOENT Error Resolution

## Problem Description

The npm ENOENT error occurs during Red Hat deployment when npm cannot find the `package.json` file:

```
npm error code ENOENT 
npm error syscall open 
npm error path /opt/codegen-ai-suite/package.json 
npm error errno -2 
npm error enoent Could not read package.json: Error: ENOENT: no such file or directory
```

## Root Cause Analysis

The original deployment script had several issues:

1. **Incorrect Source Path**: The script used `cp -r . "$PROJECT_DIR/"` which copies from the current directory, but when run from different locations, it might not include the project root.

2. **Missing Path Resolution**: The script didn't properly determine the project root directory containing `package.json`.

3. **No Verification**: The script didn't verify that `package.json` was successfully copied before attempting npm operations.

## Solution Implemented

### 1. Fixed Deployment Script

Created `deploy-redhat-native-fixed.sh` with the following improvements:

#### Path Resolution
```bash
# Get the script directory to find the project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
```

#### File Verification
```bash
# Ensure we have the package.json file
if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "package.json not found in $PROJECT_ROOT"
fi

# Verify package.json was copied
if [ ! -f "$PROJECT_DIR/package.json" ]; then
    error "Failed to copy package.json to $PROJECT_DIR"
fi
```

#### Improved File Copying
```bash
# Copy application files using rsync with proper exclusions
rsync -av --progress \
      --exclude='.git' \
      --exclude='node_modules' \
      --exclude='dist' \
      --exclude='*.log' \
      --exclude='.env' \
      --exclude='reports' \
      --exclude='exports' \
      --exclude='.npm' \
      "$PROJECT_ROOT/" "$PROJECT_DIR/"
```

#### Enhanced npm Operations
```bash
# Clear npm cache first
sudo -u "$SERVICE_USER" npm cache clean --force

# Install dependencies with better error handling
sudo -u "$SERVICE_USER" npm install --production --no-optional
```

### 2. Added Dependencies

Added `rsync` to system dependencies for reliable file copying:

```bash
dnf install -y \
    curl \
    wget \
    git \
    nginx \
    sqlite \
    openssl \
    firewalld \
    logrotate \
    rsync
```

## Testing Instructions

### 1. Backup Current Deployment

If you have an existing deployment, back it up:

```bash
sudo systemctl stop codegen-ai-suite-backend codegen-ai-suite-frontend
sudo cp -r /opt/codegen-ai-suite /opt/codegen-ai-suite.backup
```

### 2. Use the Fixed Script

Replace the original deployment script with the fixed version:

```bash
# On your Red Hat system, download the fixed script
cd /path/to/your/project
chmod +x scripts/deploy-redhat-native-fixed.sh

# Run the fixed deployment script
sudo ./scripts/deploy-redhat-native-fixed.sh
```

### 3. Verification Steps

After running the fixed script, verify the deployment:

#### Check File Structure
```bash
# Verify package.json exists
ls -la /opt/codegen-ai-suite/package.json

# Check project structure
ls -la /opt/codegen-ai-suite/
```

#### Check Services
```bash
# Check service status
systemctl status codegen-ai-suite-backend
systemctl status codegen-ai-suite-frontend

# Check logs for errors
journalctl -u codegen-ai-suite-backend -n 50
journalctl -u codegen-ai-suite-frontend -n 50
```

#### Test Application
```bash
# Test backend API
curl http://localhost:3001/api/health

# Test frontend
curl http://localhost:5173

# Test through nginx
curl http://localhost
```

### 4. Troubleshooting

If you still encounter issues:

#### Manual Verification
```bash
# Check if package.json exists in source
ls -la /path/to/your/project/package.json

# Check npm installation
which npm
npm --version

# Check permissions
ls -la /opt/codegen-ai-suite/
```

#### Manual npm Install
If the script fails at npm install, try manually:

```bash
cd /opt/codegen-ai-suite
sudo -u codegen npm cache clean --force
sudo -u codegen npm install --production --verbose
```

#### Check Dependencies
```bash
# Verify all required packages are installed
rpm -qa | grep -E "(nodejs|npm|rsync|nginx)"
```

## Alternative Deployment Methods

### Method 1: Direct Copy from Project Directory

If the script approach fails, you can manually copy files:

```bash
# Ensure you're in the project root directory
cd /path/to/your/project
ls package.json  # Verify package.json exists

# Copy files manually
sudo rsync -av --exclude='.git' --exclude='node_modules' . /opt/codegen-ai-suite/

# Set ownership
sudo chown -R codegen:codegen /opt/codegen-ai-suite

# Install dependencies
cd /opt/codegen-ai-suite
sudo -u codegen npm install --production
```

### Method 2: Git Clone Method

If you have the code in a git repository:

```bash
# Clone directly to target directory
sudo git clone https://github.com/your-repo/project.git /opt/codegen-ai-suite

# Set ownership
sudo chown -R codegen:codegen /opt/codegen-ai-suite

# Install dependencies
cd /opt/codegen-ai-suite
sudo -u codegen npm install --production
```

## Prevention

To prevent this issue in future deployments:

1. **Always run the script from the project root directory**
2. **Verify package.json exists before running deployment**
3. **Use the fixed script version**
4. **Test deployment in a staging environment first**

## Files Modified/Created

- `scripts/deploy-redhat-native-fixed.sh` - Fixed deployment script
- `REDHAT_DEPLOYMENT_FIX.md` - This documentation

## Support

If you continue to experience issues:

1. Check the deployment logs: `journalctl -u codegen-ai-suite-backend -f`
2. Verify file permissions: `ls -la /opt/codegen-ai-suite/`
3. Test npm manually: `cd /opt/codegen-ai-suite && sudo -u codegen npm install`
4. Check system resources: `df -h` and `free -m`

The fixed deployment script should resolve the npm ENOENT error and provide a more robust deployment process for Red Hat systems.