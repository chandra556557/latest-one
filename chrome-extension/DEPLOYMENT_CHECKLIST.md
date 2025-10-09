# AI Playwright Chrome Extension - Deployment Checklist

## 🎯 Pre-Deployment Validation

This checklist ensures your AI Playwright Chrome Extension is ready for deployment on Red Hat 8.

### ✅ Core Extension Files

- [x] **manifest.json** - Extension configuration (Manifest V3)
- [x] **background.js** - Service worker for backend communication
- [x] **content-script.js** - DOM interaction and element inspection
- [x] **content-script.css** - Visual feedback styles
- [x] **popup.html** - Extension popup interface
- [x] **popup.js** - Popup functionality and controls
- [x] **ai-inspector.js** - AI-powered element analysis
- [x] **injected-script.js** - Page context script for event capture

### ✅ Assets and Resources

- [x] **icons/icon16.svg** - 16x16 extension icon
- [x] **icons/icon32.svg** - 32x32 extension icon  
- [x] **icons/icon48.svg** - 48x48 extension icon
- [x] **icons/icon128.svg** - 128x128 extension icon
- [x] **test-page.html** - Comprehensive test page for validation

### ✅ Deployment Scripts

- [x] **deploy-redhat8.sh** - Automated Red Hat 8 deployment script
- [x] **health-check.sh** - System health monitoring script
- [x] **validate-manifest.js** - Manifest validation utility

### ✅ Documentation

- [x] **README.md** - Extension overview and usage instructions
- [x] **REDHAT8_DEPLOYMENT.md** - Comprehensive deployment guide
- [x] **package.json** - Extension metadata and dependencies
- [x] **production-config.json** - Production configuration settings

## 🔧 Technical Validation

### Extension Manifest
- [x] Manifest version 3 compliance
- [x] Required permissions configured
- [x] Host permissions for backend communication
- [x] Content scripts properly defined
- [x] Background service worker configured
- [x] Icons referenced correctly

### Backend Integration
- [x] Backend server running on port 3001
- [x] Health endpoint responding (200 OK)
- [x] All services healthy (playwright, testRunner, healingEngine, codegen)
- [x] CORS configured for extension communication
- [x] API endpoints accessible

### File Structure
```
chrome-extension/
├── manifest.json           ✅ Valid JSON, Manifest V3
├── background.js           ✅ Service worker ready
├── content-script.js       ✅ DOM interaction ready
├── content-script.css      ✅ Styling complete
├── popup.html             ✅ UI interface ready
├── popup.js               ✅ Controls functional
├── ai-inspector.js        ✅ AI analysis ready
├── injected-script.js     ✅ Event capture ready
├── icons/                 ✅ All icons present (SVG)
├── test-page.html         ✅ Test environment ready
├── deploy-redhat8.sh      ✅ Deployment script ready
├── health-check.sh        ✅ Monitoring script ready
├── validate-manifest.js   ✅ Validation utility ready
├── README.md              ✅ Documentation complete
├── REDHAT8_DEPLOYMENT.md  ✅ Deployment guide complete
├── package.json           ✅ Metadata configured
└── production-config.json ✅ Production settings ready
```

## 🚀 Deployment Steps

### 1. Pre-Deployment Checks
- [ ] Red Hat 8 server accessible
- [ ] User has sudo privileges
- [ ] Internet connection available
- [ ] Minimum 4GB RAM available
- [ ] 10GB free disk space

### 2. Automated Deployment
```bash
# Copy files to server
scp -r chrome-extension/ user@redhat-server:/tmp/
scp -r server/ user@redhat-server:/tmp/
scp package.json user@redhat-server:/tmp/

# Run deployment script
ssh user@redhat-server
cd /tmp
chmod +x chrome-extension/deploy-redhat8.sh
./chrome-extension/deploy-redhat8.sh
```

### 3. Manual Verification
```bash
# Check service status
sudo systemctl status ai-playwright-backend

# Test health endpoint
curl http://localhost:3001/api/health

# Verify firewall
sudo firewall-cmd --list-ports

# Load extension in Chrome
google-chrome --load-extension=/opt/ai-playwright-extension/chrome-extension/
```

### 4. Post-Deployment Testing
- [ ] Extension loads without errors
- [ ] Popup shows "Connected" status
- [ ] Element inspection works
- [ ] Test recording functions
- [ ] AI analysis features operational
- [ ] Backend API responses correct

## 🔍 Health Monitoring

### Automated Health Check
```bash
# Run comprehensive health check
/opt/ai-playwright-extension/chrome-extension/health-check.sh
```

### Manual Monitoring Commands
```bash
# Service status
sudo systemctl status ai-playwright-backend

# Service logs
sudo journalctl -u ai-playwright-backend -f

# Resource usage
top | grep node
free -h
df -h /opt

# Network connectivity
netstat -tlnp | grep 3001
curl http://localhost:3001/api/health
```

## 🛠️ Troubleshooting

### Common Issues and Solutions

#### Extension Not Loading
```bash
# Check file permissions
ls -la /opt/ai-playwright-extension/chrome-extension/

# Validate manifest
node /opt/ai-playwright-extension/chrome-extension/validate-manifest.js

# Check Chrome console
# Navigate to chrome://extensions/ and click "Errors"
```

#### Backend Not Accessible
```bash
# Check service status
sudo systemctl status ai-playwright-backend

# Check port binding
sudo netstat -tlnp | grep 3001

# Check firewall
sudo firewall-cmd --list-ports
sudo firewall-cmd --permanent --add-port=3001/tcp
sudo firewall-cmd --reload
```

#### Service Won't Start
```bash
# Check logs
sudo journalctl -u ai-playwright-backend -n 50

# Check dependencies
node --version
npm --version

# Check working directory
ls -la /opt/ai-playwright-extension/
```

## 📊 Success Criteria

### ✅ Deployment Successful When:
- Chrome extension loads without errors
- Extension popup displays "Connected" status
- Backend health endpoint returns 200 OK
- All backend services report as healthy
- Element inspection mode functions correctly
- Test recording captures user actions
- AI analysis features respond appropriately
- System passes comprehensive health check

### ⚠️ Warning Indicators:
- Extension loads but shows "Disconnected" status
- Backend responds but some services unhealthy
- High memory or CPU usage
- Intermittent connection issues

### ❌ Deployment Failed When:
- Extension fails to load in Chrome
- Backend service won't start
- Health endpoint returns errors
- Firewall blocks required ports
- Missing dependencies or files

## 🔐 Security Checklist

- [x] Extension runs with minimal required permissions
- [x] Backend API uses CORS protection
- [x] No sensitive data stored in extension storage
- [x] Service runs as non-root user
- [x] Firewall configured to allow only necessary ports
- [x] File permissions set appropriately (755/644)

## 📈 Performance Benchmarks

### Expected Resource Usage:
- **Memory**: Backend ~100-200MB, Extension ~10-50MB
- **CPU**: <5% during idle, <20% during active use
- **Network**: Minimal bandwidth for API calls
- **Disk**: ~50MB for extension files, ~500MB for dependencies

### Performance Targets:
- Extension popup opens in <500ms
- Element inspection response <100ms
- Backend API response <1000ms
- Test generation completes <30s

## 🎉 Deployment Complete!

Once all items in this checklist are verified:

1. **Document any custom configurations** made during deployment
2. **Set up monitoring** for the backend service
3. **Create backup procedures** for configuration files
4. **Train users** on extension features and capabilities
5. **Establish support procedures** for ongoing maintenance

---

**Deployment Date**: _______________  
**Deployed By**: _______________  
**Server**: _______________  
**Version**: 1.0.0  
**Status**: ✅ Ready for Production