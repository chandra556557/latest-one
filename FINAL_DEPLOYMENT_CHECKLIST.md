# Codegen Application - Final Deployment Checklist

## Overview

This checklist ensures a complete and successful deployment of the Codegen application on Red Hat Enterprise Linux with Chrome extension support for developer workstations.

## Pre-Deployment Requirements

### Red Hat Server Requirements
- [ ] Red Hat Enterprise Linux 8+ or CentOS 8+
- [ ] Minimum 4GB RAM, 8GB recommended
- [ ] Minimum 50GB disk space
- [ ] Root or sudo access
- [ ] Internet connectivity for package installation
- [ ] Static IP address or FQDN configured
- [ ] Firewall access to ports 80, 443, 3001

### Developer Workstation Requirements
- [ ] Google Chrome browser installed
- [ ] Chrome Developer Mode enabled
- [ ] Network access to Red Hat server
- [ ] PowerShell (Windows) or Bash (Linux/macOS)

## Phase 1: Red Hat Server Setup

### 1.1 System Preparation
- [ ] Update system packages
  ```bash
  sudo dnf update -y
  ```
- [ ] Install required packages
  ```bash
  sudo dnf install -y git curl wget unzip firewall-cmd
  ```
- [ ] Configure firewall
  ```bash
  sudo firewall-cmd --permanent --add-port=80/tcp
  sudo firewall-cmd --permanent --add-port=443/tcp
  sudo firewall-cmd --permanent --add-port=3001/tcp
  sudo firewall-cmd --reload
  ```

### 1.2 Docker Installation
- [ ] Install Docker
  ```bash
  curl -fsSL https://get.docker.com -o get-docker.sh
  sudo sh get-docker.sh
  sudo systemctl enable docker
  sudo systemctl start docker
  ```
- [ ] Install Docker Compose
  ```bash
  sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
  sudo chmod +x /usr/local/bin/docker-compose
  ```
- [ ] Verify installations
  ```bash
  docker --version
  docker-compose --version
  ```

### 1.3 Application Deployment
- [ ] Clone repository
  ```bash
  cd /opt
  sudo git clone <repository-url> codegen
  cd codegen
  ```
- [ ] Run deployment script
  ```bash
  sudo chmod +x scripts/deploy-redhat.sh
  sudo ./scripts/deploy-redhat.sh --domain your-server.com
  ```
- [ ] Verify deployment
  ```bash
  sudo ./scripts/deployment-checklist.sh quick
  ```

### 1.4 SSL Certificate Setup
- [ ] Generate SSL certificates (Let's Encrypt recommended)
  ```bash
  sudo certbot --nginx -d your-server.com
  ```
- [ ] Or use self-signed certificates for testing
  ```bash
  sudo openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
    -keyout /etc/ssl/private/codegen.key \
    -out /etc/ssl/certs/codegen.crt
  ```
- [ ] Verify SSL configuration
  ```bash
  sudo nginx -t
  sudo systemctl reload nginx
  ```

### 1.5 Database Setup
- [ ] Verify PostgreSQL container is running
  ```bash
  docker ps | grep postgres
  ```
- [ ] Test database connection
  ```bash
  docker exec -it codegen-db psql -U codegen -d codegen -c "SELECT version();"
  ```
- [ ] Run database migrations (if applicable)
  ```bash
  cd /opt/codegen
  docker-compose exec backend npm run migrate
  ```

### 1.6 Systemd Services Installation
- [ ] Install systemd services
  ```bash
  sudo ./scripts/install-systemd-services.sh install
  ```
- [ ] Verify services are running
  ```bash
  sudo systemctl status codegen.service
  sudo systemctl status codegen-monitoring.service
  sudo systemctl status codegen-backup.timer
  ```
- [ ] Enable services for auto-start
  ```bash
  sudo systemctl enable codegen.service
  sudo systemctl enable codegen-monitoring.service
  sudo systemctl enable codegen-backup.timer
  ```

### 1.7 Security Configuration
- [ ] Review and update security settings in `security-config.js`
- [ ] Configure rate limiting thresholds
- [ ] Set up proper CORS origins
- [ ] Verify JWT secret is secure and unique
- [ ] Configure API key authentication
- [ ] Review nginx security headers in `nginx.conf`

### 1.8 Monitoring and Logging
- [ ] Verify log directories exist and are writable
  ```bash
  ls -la /var/log/codegen/
  ls -la /opt/codegen/logs/
  ```
- [ ] Test monitoring script
  ```bash
  sudo ./scripts/monitoring.sh check
  ```
- [ ] Configure log rotation
  ```bash
  sudo logrotate -d /etc/logrotate.d/codegen
  ```

### 1.9 Backup System
- [ ] Test backup script
  ```bash
  sudo ./scripts/backup.sh --test
  ```
- [ ] Verify backup timer is scheduled
  ```bash
  sudo systemctl list-timers codegen-backup.timer
  ```
- [ ] Configure backup retention and storage

## Phase 2: Chrome Extension Configuration

### 2.1 Extension Preparation
- [ ] Navigate to chrome-extension directory
- [ ] Update configuration for production server
  ```bash
  # Windows
  .\setup-environment.ps1 -ServerUrl "https://your-server.com:3001"
  
  # Linux/macOS
  ./setup-environment.sh --server-url "https://your-server.com:3001"
  ```

### 2.2 Extension Packaging
- [ ] Verify extension files are updated
  - [ ] `config.js` contains correct server URL
  - [ ] `manifest.json` has proper permissions
  - [ ] All required files are included
- [ ] Create production package
  ```bash
  zip -r codegen-extension-production.zip chrome-extension/
  ```

### 2.3 Extension Installation (Per Developer)
- [ ] Open Chrome and navigate to `chrome://extensions/`
- [ ] Enable "Developer mode"
- [ ] Click "Load unpacked" and select the chrome-extension directory
- [ ] Or install from the generated ZIP file
- [ ] Verify extension appears in Chrome toolbar
- [ ] Test extension connectivity to server

## Phase 3: Validation and Testing

### 3.1 Comprehensive System Validation
- [ ] Run full deployment checklist
  ```bash
  sudo ./scripts/deployment-checklist.sh full
  ```
- [ ] Verify all checks pass (0 failed checks)
- [ ] Address any warnings or failures

### 3.2 Functional Testing
- [ ] Test backend API endpoints
  ```bash
  curl -k https://your-server.com:3001/health
  curl -k https://your-server.com:3001/api/status
  ```
- [ ] Test WebSocket connectivity
- [ ] Test Chrome extension functionality
  - [ ] Extension loads without errors
  - [ ] Can connect to backend server
  - [ ] All features work as expected

### 3.3 Performance Testing
- [ ] Monitor system resources during load
- [ ] Test response times under normal load
- [ ] Verify database performance
- [ ] Check memory and CPU usage

### 3.4 Security Testing
- [ ] Verify HTTPS is working correctly
- [ ] Test SSL certificate validity
- [ ] Verify firewall rules are active
- [ ] Test rate limiting functionality
- [ ] Verify CORS configuration

## Phase 4: Production Readiness

### 4.1 Environment Configuration
- [ ] Set `NODE_ENV=production` in `.env`
- [ ] Configure production database credentials
- [ ] Set secure JWT secrets and API keys
- [ ] Configure production logging levels
- [ ] Set up production monitoring thresholds

### 4.2 Backup and Recovery
- [ ] Verify automated backups are working
- [ ] Test backup restoration process
- [ ] Document recovery procedures
- [ ] Set up off-site backup storage (if required)

### 4.3 Monitoring and Alerting
- [ ] Configure monitoring thresholds
- [ ] Set up alert notifications (email, Slack, etc.)
- [ ] Test alert mechanisms
- [ ] Document monitoring procedures

### 4.4 Documentation
- [ ] Update deployment documentation with actual server details
- [ ] Create user guides for Chrome extension
- [ ] Document troubleshooting procedures
- [ ] Create maintenance schedules

## Phase 5: Go-Live and Post-Deployment

### 5.1 Go-Live Checklist
- [ ] Final system validation
- [ ] Notify users of new system availability
- [ ] Distribute Chrome extension to developers
- [ ] Monitor system closely for first 24 hours

### 5.2 Post-Deployment Monitoring
- [ ] Monitor system performance and stability
- [ ] Check log files for errors or warnings
- [ ] Verify backup processes are running
- [ ] Monitor user adoption and feedback

### 5.3 Maintenance Schedule
- [ ] Schedule regular system updates
- [ ] Plan database maintenance windows
- [ ] Schedule SSL certificate renewals
- [ ] Plan capacity reviews and scaling

## Troubleshooting Common Issues

### Backend Service Issues
```bash
# Check service status
sudo systemctl status codegen.service

# View service logs
sudo journalctl -u codegen.service -f

# Restart service
sudo systemctl restart codegen.service
```

### Database Connection Issues
```bash
# Check database container
docker ps | grep postgres

# Check database logs
docker logs codegen-db

# Test database connection
docker exec -it codegen-db psql -U codegen -d codegen
```

### Chrome Extension Issues
- Clear browser cache and reload extension
- Check browser console for JavaScript errors
- Verify server URL in extension configuration
- Check network connectivity to server

### SSL Certificate Issues
```bash
# Check certificate validity
openssl x509 -in /etc/ssl/certs/codegen.crt -text -noout

# Test SSL connection
openssl s_client -connect your-server.com:443

# Renew Let's Encrypt certificate
sudo certbot renew
```

## Emergency Procedures

### Service Recovery
1. Check system resources (CPU, memory, disk)
2. Review recent logs for errors
3. Restart affected services
4. If needed, restore from backup
5. Contact support team

### Rollback Procedure
```bash
# Stop current services
sudo systemctl stop codegen.service

# Restore from backup
sudo ./scripts/backup.sh --restore /path/to/backup

# Start services
sudo systemctl start codegen.service
```

## Support and Maintenance

### Regular Maintenance Tasks
- **Daily**: Monitor system health and logs
- **Weekly**: Review backup status and system performance
- **Monthly**: Update system packages and review security
- **Quarterly**: Review capacity and performance metrics

### Contact Information
- System Administrator: [contact-info]
- Development Team: [contact-info]
- Emergency Support: [contact-info]

## Deployment Sign-off

### Technical Sign-off
- [ ] System Administrator: _________________ Date: _________
- [ ] Database Administrator: ______________ Date: _________
- [ ] Security Officer: ___________________ Date: _________
- [ ] Development Lead: __________________ Date: _________

### Business Sign-off
- [ ] Project Manager: ___________________ Date: _________
- [ ] Business Owner: ___________________ Date: _________

---

**Deployment Completed Successfully**: _______________
**Date**: _______________
**Deployed By**: _______________

## Notes and Comments

_Use this section to document any deployment-specific notes, customizations, or issues encountered during deployment._

---

*This checklist should be completed in order and all items verified before considering the deployment complete.*