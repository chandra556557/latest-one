# Red Hat 8 Deployment Guide - AI Playwright Chrome Extension

This guide provides comprehensive instructions for deploying the AI Playwright Chrome Extension on Red Hat Enterprise Linux 8 with a standard Chrome browser installation.

## 🎯 Overview

The deployment includes:
- Google Chrome browser installation
- Chrome extension deployment
- Backend server configuration
- Systemd service setup
- Firewall configuration
- Desktop integration

## 📋 Prerequisites

### System Requirements
- Red Hat Enterprise Linux 8.x
- Minimum 4GB RAM
- 10GB free disk space
- Internet connection for package downloads
- User account with sudo privileges

### Network Requirements
- Port 3001 available for backend server
- Outbound internet access for package downloads
- Access to Google Chrome repository

## 🚀 Quick Deployment

### Automated Installation

1. **Download the project files to your Red Hat 8 server:**
   ```bash
   # Clone or copy the project to the server
   scp -r chrome-extension/ user@redhat-server:/tmp/
   scp -r server/ user@redhat-server:/tmp/
   scp package.json user@redhat-server:/tmp/
   ```

2. **Run the automated deployment script:**
   ```bash
   cd /tmp
   chmod +x chrome-extension/deploy-redhat8.sh
   ./chrome-extension/deploy-redhat8.sh
   ```

3. **Launch the extension:**
   ```bash
   /opt/ai-playwright-extension/load-extension.sh
   ```

## 📖 Manual Installation Steps

### Step 1: Install Google Chrome

```bash
# Add Google Chrome repository
sudo dnf config-manager --add-repo https://dl.google.com/linux/chrome/rpm/stable/x86_64/google-chrome.repo

# Import Google's signing key
sudo rpm --import https://dl.google.com/linux/linux_signing_key.pub

# Install Chrome
sudo dnf install -y google-chrome-stable

# Verify installation
google-chrome --version
```

### Step 2: Install Node.js and npm

```bash
# Install Node.js 18.x LTS
curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -
sudo dnf install -y nodejs

# Verify installation
node --version
npm --version
```

### Step 3: Create Project Directory

```bash
# Create project directory
sudo mkdir -p /opt/ai-playwright-extension
sudo chown -R $USER:$USER /opt/ai-playwright-extension
```

### Step 4: Deploy Extension Files

```bash
# Copy extension files
cp -r chrome-extension/ /opt/ai-playwright-extension/
cp -r server/ /opt/ai-playwright-extension/
cp package.json /opt/ai-playwright-extension/
cp package-lock.json /opt/ai-playwright-extension/

# Set permissions
chmod -R 755 /opt/ai-playwright-extension/chrome-extension/
```

### Step 5: Install Dependencies

```bash
cd /opt/ai-playwright-extension

# Install npm dependencies
npm install

# Install Playwright browsers
npx playwright install
```

### Step 6: Configure Backend Service

Create systemd service file:

```bash
sudo tee /etc/systemd/system/ai-playwright-backend.service > /dev/null <<EOF
[Unit]
Description=AI Playwright Backend Server
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=/opt/ai-playwright-extension
Environment=NODE_ENV=production
Environment=PORT=3001
ExecStart=/usr/bin/npm run dev:server
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
```

Enable and start the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable ai-playwright-backend.service
sudo systemctl start ai-playwright-backend.service
```

### Step 7: Configure Firewall

```bash
# Open port 3001 for backend server
sudo firewall-cmd --permanent --add-port=3001/tcp
sudo firewall-cmd --reload
```

### Step 8: Load Chrome Extension

#### Method 1: Using Chrome Extensions Page

1. Open Chrome: `google-chrome`
2. Navigate to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked"
5. Select `/opt/ai-playwright-extension/chrome-extension/`

#### Method 2: Using Command Line

```bash
google-chrome --load-extension=/opt/ai-playwright-extension/chrome-extension/
```

## 🔧 Configuration

### Backend Configuration

The backend server runs on port 3001 by default. To change this:

1. Edit the systemd service file:
   ```bash
   sudo systemctl edit ai-playwright-backend.service
   ```

2. Add configuration:
   ```ini
   [Service]
   Environment=PORT=YOUR_PORT
   ```

3. Restart the service:
   ```bash
   sudo systemctl restart ai-playwright-backend.service
   ```

### Extension Configuration

To modify the backend URL in the extension:

1. Edit `background.js`:
   ```bash
   nano /opt/ai-playwright-extension/chrome-extension/background.js
   ```

2. Change the `backendUrl` variable:
   ```javascript
   const backendUrl = 'http://your-server:3001';
   ```

3. Reload the extension in Chrome

## 🧪 Testing the Deployment

### 1. Verify Backend Health

```bash
curl http://localhost:3001/api/health
```

Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2025-10-08T15:22:44.914Z",
  "services": {
    "playwright": true,
    "testRunner": true,
    "healingEngine": true,
    "codegen": true
  }
}
```

### 2. Test Extension Loading

1. Open Chrome with extension loaded
2. Click the extension icon in the toolbar
3. Verify "Connected" status in the popup
4. Test inspection mode on the test page

### 3. Test Element Inspection

1. Navigate to the test page: `file:///opt/ai-playwright-extension/chrome-extension/test-page.html`
2. Click "Start Inspection Mode" in the extension popup
3. Hover over elements to see inspection tooltips
4. Click elements to get detailed analysis

## 🔍 Troubleshooting

### Chrome Installation Issues

**Problem**: Chrome repository not accessible
```bash
# Solution: Use direct RPM download
wget https://dl.google.com/linux/direct/google-chrome-stable_current_x86_64.rpm
sudo dnf install -y ./google-chrome-stable_current_x86_64.rpm
```

**Problem**: Missing dependencies
```bash
# Solution: Install required packages
sudo dnf install -y liberation-fonts vulkan-loader
```

### Backend Service Issues

**Problem**: Service fails to start
```bash
# Check service status
sudo systemctl status ai-playwright-backend.service

# View logs
sudo journalctl -u ai-playwright-backend.service -f

# Common solutions:
# 1. Check Node.js installation
node --version

# 2. Verify project directory permissions
ls -la /opt/ai-playwright-extension/

# 3. Check port availability
sudo netstat -tlnp | grep 3001
```

**Problem**: Port 3001 already in use
```bash
# Find process using port
sudo lsof -i :3001

# Kill process if necessary
sudo kill -9 <PID>

# Or change backend port in service file
sudo systemctl edit ai-playwright-backend.service
```

### Extension Loading Issues

**Problem**: Extension not loading in Chrome
1. Check file permissions:
   ```bash
   ls -la /opt/ai-playwright-extension/chrome-extension/
   ```

2. Verify manifest.json:
   ```bash
   cat /opt/ai-playwright-extension/chrome-extension/manifest.json
   ```

3. Check Chrome console for errors:
   - Open `chrome://extensions/`
   - Click "Errors" button next to the extension

**Problem**: Extension can't connect to backend
1. Verify backend is running:
   ```bash
   curl http://localhost:3001/api/health
   ```

2. Check firewall settings:
   ```bash
   sudo firewall-cmd --list-ports
   ```

3. Verify CORS settings in backend

### Network and Firewall Issues

**Problem**: Backend not accessible from browser
```bash
# Check if service is listening
sudo netstat -tlnp | grep 3001

# Test local connection
curl http://localhost:3001/api/health

# Check firewall rules
sudo firewall-cmd --list-all

# Add firewall rule if missing
sudo firewall-cmd --permanent --add-port=3001/tcp
sudo firewall-cmd --reload
```

### Performance Issues

**Problem**: Slow extension performance
1. Check system resources:
   ```bash
   top
   free -h
   df -h
   ```

2. Optimize Chrome flags:
   ```bash
   google-chrome --disable-gpu --disable-software-rasterizer --disable-background-timer-throttling
   ```

3. Monitor backend logs:
   ```bash
   sudo journalctl -u ai-playwright-backend.service -f
   ```

## 🔐 Security Considerations

### Firewall Configuration
- Only open necessary ports (3001 for backend)
- Consider restricting access to specific IP ranges
- Use HTTPS in production environments

### Service Security
- Run backend service as non-root user
- Set appropriate file permissions (755 for directories, 644 for files)
- Regularly update Chrome and Node.js

### Extension Security
- Extension only runs on pages where explicitly activated
- No sensitive data stored in local storage
- All backend communication uses standard HTTP/HTTPS

## 📊 Monitoring and Maintenance

### Service Monitoring

```bash
# Check service status
sudo systemctl status ai-playwright-backend.service

# View real-time logs
sudo journalctl -u ai-playwright-backend.service -f

# Check service resource usage
sudo systemctl show ai-playwright-backend.service --property=MainPID
ps aux | grep <PID>
```

### Log Management

```bash
# View backend logs
sudo journalctl -u ai-playwright-backend.service --since "1 hour ago"

# Rotate logs (if needed)
sudo journalctl --vacuum-time=7d
```

### Updates and Maintenance

```bash
# Update Chrome
sudo dnf update google-chrome-stable

# Update Node.js packages
cd /opt/ai-playwright-extension
npm update

# Update Playwright browsers
npx playwright install

# Restart services after updates
sudo systemctl restart ai-playwright-backend.service
```

## 🚀 Production Deployment

### Environment Variables

Create environment file:
```bash
sudo tee /opt/ai-playwright-extension/.env > /dev/null <<EOF
NODE_ENV=production
PORT=3001
LOG_LEVEL=info
CORS_ORIGIN=*
EOF
```

### SSL/TLS Configuration

For production, configure HTTPS:

1. Install SSL certificate
2. Configure reverse proxy (nginx/apache)
3. Update extension backend URL to use HTTPS

### Load Balancing

For high availability:
1. Deploy multiple backend instances
2. Configure load balancer
3. Update extension to use load balancer endpoint

## 📞 Support and Resources

### Useful Commands

```bash
# Service management
sudo systemctl start|stop|restart|status ai-playwright-backend.service

# Extension management
google-chrome --load-extension=/path/to/extension

# Health checks
curl http://localhost:3001/api/health

# Log viewing
sudo journalctl -u ai-playwright-backend.service -f
```

### File Locations

- **Extension**: `/opt/ai-playwright-extension/chrome-extension/`
- **Backend**: `/opt/ai-playwright-extension/server/`
- **Service**: `/etc/systemd/system/ai-playwright-backend.service`
- **Logs**: `sudo journalctl -u ai-playwright-backend.service`

### Common URLs

- **Backend Health**: `http://localhost:3001/api/health`
- **Chrome Extensions**: `chrome://extensions/`
- **Test Page**: `file:///opt/ai-playwright-extension/chrome-extension/test-page.html`

## 🎉 Success Indicators

Your deployment is successful when:

✅ Chrome is installed and launches without errors  
✅ Backend service is running and healthy  
✅ Extension loads in Chrome without errors  
✅ Extension popup shows "Connected" status  
✅ Element inspection works on test pages  
✅ Backend API endpoints respond correctly  
✅ Firewall allows necessary traffic  

## 📝 Next Steps

After successful deployment:

1. **Test all extension features** using the test page
2. **Configure monitoring** for the backend service
3. **Set up log rotation** for long-term operation
4. **Create backup procedures** for configuration and data
5. **Document any custom configurations** for your environment

For additional support, refer to the main project documentation or create an issue in the project repository.