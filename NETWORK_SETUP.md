# Network Configuration and Firewall Setup Guide

This guide provides detailed instructions for configuring network settings and firewall rules for the Playwright Codegen application on Ubuntu server.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Firewall Configuration](#firewall-configuration)
3. [Network Configuration](#network-configuration)
4. [Port Management](#port-management)
5. [SSL/TLS Setup](#ssltls-setup)
6. [Reverse Proxy Configuration](#reverse-proxy-configuration)
7. [Security Hardening](#security-hardening)
8. [Troubleshooting](#troubleshooting)

## Prerequisites

- Ubuntu 20.04 LTS or later
- Root or sudo access
- Basic understanding of networking concepts
- Docker and Docker Compose installed

## Firewall Configuration

### 1. UFW (Uncomplicated Firewall) Setup

UFW is the default firewall configuration tool for Ubuntu.

#### Enable UFW
```bash
# Enable UFW
sudo ufw --force enable

# Check status
sudo ufw status verbose
```

#### Configure Basic Rules
```bash
# Allow SSH (IMPORTANT: Do this first to avoid lockout)
sudo ufw allow ssh
sudo ufw allow 22/tcp

# Allow HTTP and HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Allow Playwright application ports
sudo ufw allow 3000/tcp comment "Playwright Codegen App"
sudo ufw allow 53333/tcp comment "Playwright WebSocket Server"

# Allow specific IP ranges (optional - replace with your network)
sudo ufw allow from 192.168.1.0/24 to any port 3000
sudo ufw allow from 10.0.0.0/8 to any port 53333
```

#### Advanced UFW Rules
```bash
# Allow specific services
sudo ufw allow 'Nginx Full'
sudo ufw allow 'OpenSSH'

# Rate limiting for SSH
sudo ufw limit ssh

# Allow outgoing connections
sudo ufw default allow outgoing

# Deny incoming by default
sudo ufw default deny incoming

# Allow loopback
sudo ufw allow in on lo
sudo ufw allow out on lo
```

### 2. iptables Configuration (Advanced)

For more granular control, you can use iptables directly:

```bash
# Save current rules
sudo iptables-save > /tmp/iptables-backup

# Basic iptables rules
sudo iptables -A INPUT -i lo -j ACCEPT
sudo iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 80 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 3000 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 53333 -j ACCEPT
sudo iptables -A INPUT -j DROP

# Save rules
sudo iptables-save > /etc/iptables/rules.v4
```

## Network Configuration

### 1. Network Interface Configuration

#### Check Network Interfaces
```bash
# List network interfaces
ip addr show

# Check routing table
ip route show

# Check DNS configuration
cat /etc/resolv.conf
```

#### Configure Static IP (if needed)
```bash
# Edit netplan configuration
sudo nano /etc/netplan/00-installer-config.yaml
```

Example netplan configuration:
```yaml
network:
  version: 2
  renderer: networkd
  ethernets:
    eth0:
      dhcp4: false
      addresses:
        - 192.168.1.100/24
      gateway4: 192.168.1.1
      nameservers:
        addresses:
          - 8.8.8.8
          - 8.8.4.4
```

Apply configuration:
```bash
sudo netplan apply
```

### 2. Docker Network Configuration

#### Create Custom Docker Network
```bash
# Create a custom bridge network
docker network create --driver bridge \
  --subnet=172.20.0.0/16 \
  --ip-range=172.20.240.0/20 \
  playwright-network

# List networks
docker network ls

# Inspect network
docker network inspect playwright-network
```

#### Configure Docker Daemon
```bash
# Edit Docker daemon configuration
sudo nano /etc/docker/daemon.json
```

Example configuration:
```json
{
  "bip": "172.17.0.1/16",
  "fixed-cidr": "172.17.0.0/16",
  "default-address-pools": [
    {
      "base": "172.20.0.0/16",
      "size": 24
    }
  ],
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
```

Restart Docker:
```bash
sudo systemctl restart docker
```

## Port Management

### Required Ports

| Port  | Service                    | Protocol | Access Level |
|-------|----------------------------|----------|--------------|
| 22    | SSH                        | TCP      | Admin only   |
| 80    | HTTP (Nginx)               | TCP      | Public       |
| 443   | HTTPS (Nginx)              | TCP      | Public       |
| 3000  | Playwright App             | TCP      | Internal     |
| 53333 | Playwright WebSocket       | TCP      | Client       |
| 5432  | PostgreSQL (optional)      | TCP      | Internal     |
| 9090  | Metrics (optional)         | TCP      | Monitoring   |

### Port Testing

#### Test Port Connectivity
```bash
# Test from server
sudo netstat -tlnp | grep :3000
sudo ss -tlnp | grep :53333

# Test from client
telnet YOUR_SERVER_IP 3000
nc -zv YOUR_SERVER_IP 53333

# Test WebSocket connection
wscat -c ws://YOUR_SERVER_IP:53333/playwright
```

#### Port Scanning
```bash
# Install nmap
sudo apt install nmap

# Scan open ports
nmap -sT -p 1-65535 localhost
nmap -sT -p 3000,53333 YOUR_SERVER_IP
```

## SSL/TLS Setup

### 1. Let's Encrypt with Certbot

#### Install Certbot
```bash
sudo apt update
sudo apt install certbot python3-certbot-nginx
```

#### Obtain SSL Certificate
```bash
# For Nginx
sudo certbot --nginx -d your-domain.com

# For standalone (if not using Nginx)
sudo certbot certonly --standalone -d your-domain.com
```

#### Auto-renewal
```bash
# Test renewal
sudo certbot renew --dry-run

# Setup cron job
sudo crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

### 2. Self-Signed Certificate (Development)

```bash
# Generate private key
sudo openssl genrsa -out /etc/ssl/private/playwright.key 2048

# Generate certificate
sudo openssl req -new -x509 -key /etc/ssl/private/playwright.key \
  -out /etc/ssl/certs/playwright.crt -days 365

# Set permissions
sudo chmod 600 /etc/ssl/private/playwright.key
sudo chmod 644 /etc/ssl/certs/playwright.crt
```

## Reverse Proxy Configuration

### Nginx Configuration

#### Install Nginx
```bash
sudo apt update
sudo apt install nginx
```

#### Configure Nginx
```bash
sudo nano /etc/nginx/sites-available/playwright-codegen
```

Example configuration:
```nginx
upstream playwright_app {
    server 127.0.0.1:3000;
    keepalive 32;
}

upstream playwright_ws {
    server 127.0.0.1:53333;
}

server {
    listen 80;
    server_name your-domain.com;
    
    # Redirect HTTP to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;
    
    # SSL Configuration
    ssl_certificate /etc/ssl/certs/playwright.crt;
    ssl_certificate_key /etc/ssl/private/playwright.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512;
    ssl_prefer_server_ciphers off;
    
    # Security Headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload";
    
    # Main application
    location / {
        proxy_pass http://playwright_app;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 86400;
    }
    
    # Playwright WebSocket
    location /playwright {
        proxy_pass http://playwright_ws;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
        proxy_send_timeout 86400;
    }
    
    # Static files
    location /static/ {
        alias /opt/playwright-codegen/static/;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

#### Enable Site
```bash
sudo ln -s /etc/nginx/sites-available/playwright-codegen /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## Security Hardening

### 1. Network Security

#### Disable Unused Services
```bash
# List running services
sudo systemctl list-units --type=service --state=running

# Disable unused services
sudo systemctl disable bluetooth
sudo systemctl disable cups
sudo systemctl disable avahi-daemon
```

#### Configure Fail2Ban
```bash
# Install Fail2Ban
sudo apt install fail2ban

# Configure
sudo nano /etc/fail2ban/jail.local
```

Example Fail2Ban configuration:
```ini
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 3

[sshd]
enabled = true
port = ssh
filter = sshd
logpath = /var/log/auth.log

[nginx-http-auth]
enabled = true
filter = nginx-http-auth
port = http,https
logpath = /var/log/nginx/error.log

[nginx-limit-req]
enabled = true
filter = nginx-limit-req
port = http,https
logpath = /var/log/nginx/error.log
```

### 2. Application Security

#### Configure Rate Limiting
```bash
# In Nginx configuration
limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=ws:10m rate=5r/s;

server {
    location /api/ {
        limit_req zone=api burst=20 nodelay;
        # ... other config
    }
    
    location /playwright {
        limit_req zone=ws burst=10 nodelay;
        # ... other config
    }
}
```

#### IP Whitelisting
```bash
# Allow specific IP ranges
sudo ufw allow from 192.168.1.0/24 to any port 3000
sudo ufw allow from 10.0.0.0/8 to any port 53333

# In Nginx
location /admin {
    allow 192.168.1.0/24;
    allow 10.0.0.0/8;
    deny all;
    # ... other config
}
```

## Troubleshooting

### Common Network Issues

#### 1. Port Not Accessible
```bash
# Check if service is running
sudo netstat -tlnp | grep :3000
sudo systemctl status playwright-codegen

# Check firewall
sudo ufw status
sudo iptables -L

# Check Docker port mapping
docker ps
docker port container_name
```

#### 2. WebSocket Connection Issues
```bash
# Test WebSocket connection
wscat -c ws://localhost:53333/playwright

# Check Nginx WebSocket configuration
sudo nginx -t
sudo tail -f /var/log/nginx/error.log

# Check Docker logs
docker logs playwright-server
```

#### 3. DNS Resolution Issues
```bash
# Test DNS resolution
nslookup your-domain.com
dig your-domain.com

# Check /etc/hosts
cat /etc/hosts

# Test connectivity
ping your-domain.com
telnet your-domain.com 80
```

### Performance Optimization

#### 1. Network Tuning
```bash
# Increase connection limits
echo 'net.core.somaxconn = 65535' >> /etc/sysctl.conf
echo 'net.ipv4.tcp_max_syn_backlog = 65535' >> /etc/sysctl.conf
echo 'net.core.netdev_max_backlog = 5000' >> /etc/sysctl.conf

# Apply changes
sudo sysctl -p
```

#### 2. Nginx Optimization
```nginx
# In nginx.conf
worker_processes auto;
worker_connections 1024;
keepalive_timeout 65;
client_max_body_size 50M;

# Enable gzip compression
gzip on;
gzip_vary on;
gzip_min_length 1024;
gzip_types text/plain text/css application/json application/javascript;
```

### Monitoring Commands

```bash
# Network monitoring
sudo netstat -i          # Interface statistics
sudo ss -tuln            # Socket statistics
sudo iftop               # Real-time traffic
sudo tcpdump -i eth0     # Packet capture

# System monitoring
htop                     # Process monitoring
sudo iotop               # I/O monitoring
sudo nethogs             # Network usage by process

# Docker monitoring
docker stats             # Container resource usage
docker logs -f container_name  # Container logs
```

## Security Checklist

- [ ] UFW firewall enabled and configured
- [ ] SSH key-based authentication enabled
- [ ] Unused services disabled
- [ ] Fail2Ban configured
- [ ] SSL/TLS certificates installed
- [ ] Security headers configured in Nginx
- [ ] Rate limiting enabled
- [ ] IP whitelisting configured (if needed)
- [ ] Regular security updates scheduled
- [ ] Log monitoring configured
- [ ] Backup strategy implemented
- [ ] Intrusion detection system configured

## Additional Resources

- [Ubuntu Server Guide](https://ubuntu.com/server/docs)
- [Docker Networking](https://docs.docker.com/network/)
- [Nginx Documentation](https://nginx.org/en/docs/)
- [Let's Encrypt Documentation](https://letsencrypt.org/docs/)
- [UFW Documentation](https://help.ubuntu.com/community/UFW)

---

**Note**: Replace `YOUR_SERVER_IP` and `your-domain.com` with your actual server IP address and domain name throughout this guide.