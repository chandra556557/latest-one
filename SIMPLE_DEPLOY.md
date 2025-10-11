# 🚀 ONE-CLICK UBUNTU DEPLOYMENT

## Super Simple Deployment - Just 2 Commands!

### Step 1: Make Script Executable
```bash
chmod +x one-click-deploy.sh
```

### Step 2: Run the Magic Script
```bash
sudo ./one-click-deploy.sh
```

**That's it! Everything is done automatically!** ✨

---

## 🎯 What the Script Does Automatically

✅ **Installs Docker & Docker Compose**  
✅ **Updates Ubuntu system**  
✅ **Creates application directory**  
✅ **Sets up user permissions**  
✅ **Configures environment variables**  
✅ **Opens firewall ports (3000, 53333)**  
✅ **Builds Docker images**  
✅ **Starts all services**  
✅ **Creates management scripts**  
✅ **Sets up system service**  
✅ **Performs health checks**  
✅ **Shows you the access URL**  

---

## 🌐 Access Your Application

After deployment completes, you'll see:
```
🌐 Access your application at:
   http://YOUR_SERVER_IP:3000
```

Just open that URL in your browser!

---

## 📋 Management Commands (Created Automatically)

The script creates these handy management commands:

```bash
# Start application
/opt/playwright-codegen/start.sh

# Stop application  
/opt/playwright-codegen/stop.sh

# Restart application
/opt/playwright-codegen/restart.sh

# Check status
/opt/playwright-codegen/status.sh
```

---

## 🔧 System Service Commands

```bash
# Start service
sudo systemctl start playwright-codegen

# Stop service
sudo systemctl stop playwright-codegen

# Check status
sudo systemctl status playwright-codegen

# Restart service
sudo systemctl restart playwright-codegen
```

---

## 🚨 If Something Goes Wrong

1. **Check container status:**
   ```bash
   cd /opt/playwright-codegen
   docker-compose -f docker-compose.ubuntu.yml ps
   ```

2. **View logs:**
   ```bash
   cd /opt/playwright-codegen
   docker-compose -f docker-compose.ubuntu.yml logs
   ```

3. **Restart everything:**
   ```bash
   /opt/playwright-codegen/restart.sh
   ```

---

## 🎉 Features Included

- ✅ **Remote Edge Browser Access** (no VNC needed)
- ✅ **Playwright Codegen** with all languages
- ✅ **AI-Powered Element Detection**
- ✅ **Smart Selector Generation**
- ✅ **Test Healing & Recovery**
- ✅ **Multi-language Export** (JS, Python, Java, C#)
- ✅ **Real-time Code Generation**
- ✅ **Production-ready Configuration**
- ✅ **Automatic Health Monitoring**
- ✅ **Security Hardening**

---

## 💡 Pro Tips

- The script automatically detects your server IP
- All services start automatically on boot
- Logs are automatically managed
- Firewall is configured securely
- Everything runs in Docker containers for isolation

**No manual configuration needed - just run the script and enjoy!** 🎊