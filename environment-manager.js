/**
 * Environment Configuration Manager
 * Centralized configuration management for different deployment environments
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class EnvironmentManager {
    constructor() {
        this.environments = {
            development: {
                name: 'Development',
                backend: {
                    host: 'localhost',
                    port: 3001,
                    protocol: 'http',
                    cors: {
                        origin: ['http://localhost:3000', 'chrome-extension://*'],
                        credentials: true
                    }
                },
                database: {
                    type: 'sqlite',
                    path: './data/dev.db'
                },
                security: {
                    jwtSecret: 'dev-secret-key',
                    apiKeyRequired: false,
                    rateLimiting: false,
                    https: false
                },
                logging: {
                    level: 'debug',
                    console: true,
                    file: false
                },
                ai: {
                    enabled: true,
                    provider: 'openai',
                    model: 'gpt-3.5-turbo'
                }
            },
            
            staging: {
                name: 'Staging',
                backend: {
                    host: '0.0.0.0',
                    port: 3001,
                    protocol: 'https',
                    cors: {
                        origin: ['https://staging.company.com', 'chrome-extension://*'],
                        credentials: true
                    }
                },
                database: {
                    type: 'postgresql',
                    host: 'staging-db.company.com',
                    port: 5432,
                    database: 'codegen_staging',
                    ssl: true
                },
                security: {
                    jwtSecret: process.env.JWT_SECRET || this.generateSecret(),
                    apiKeyRequired: true,
                    rateLimiting: true,
                    https: true,
                    helmet: true
                },
                logging: {
                    level: 'info',
                    console: true,
                    file: true,
                    path: '/var/log/codegen'
                },
                ai: {
                    enabled: true,
                    provider: 'openai',
                    model: 'gpt-4'
                }
            },
            
            production: {
                name: 'Production',
                backend: {
                    host: '0.0.0.0',
                    port: 3001,
                    protocol: 'https',
                    cors: {
                        origin: process.env.ALLOWED_ORIGINS?.split(',') || ['chrome-extension://*'],
                        credentials: true
                    }
                },
                database: {
                    type: 'postgresql',
                    host: process.env.DB_HOST || 'localhost',
                    port: parseInt(process.env.DB_PORT) || 5432,
                    database: process.env.DB_NAME || 'codegen_production',
                    username: process.env.DB_USER || 'codegen',
                    password: process.env.DB_PASSWORD,
                    ssl: true,
                    pool: {
                        min: 2,
                        max: 10
                    }
                },
                security: {
                    jwtSecret: process.env.JWT_SECRET || this.generateSecret(),
                    apiKeyRequired: true,
                    rateLimiting: true,
                    https: true,
                    helmet: true,
                    csrfProtection: true
                },
                logging: {
                    level: process.env.LOG_LEVEL || 'warn',
                    console: false,
                    file: true,
                    path: process.env.LOG_PATH || '/var/log/codegen',
                    rotation: true,
                    maxSize: '100MB',
                    maxFiles: 10
                },
                ai: {
                    enabled: process.env.AI_ENABLED === 'true',
                    provider: process.env.AI_PROVIDER || 'openai',
                    model: process.env.AI_MODEL || 'gpt-4',
                    apiKey: process.env.OPENAI_API_KEY
                },
                monitoring: {
                    enabled: true,
                    healthCheck: {
                        interval: 30000,
                        timeout: 5000
                    },
                    metrics: {
                        enabled: true,
                        port: 9090
                    }
                }
            }
        };
        
        this.currentEnvironment = process.env.NODE_ENV || 'development';
        this.config = null;
    }
    
    /**
     * Generate a secure random secret
     */
    generateSecret() {
        return crypto.randomBytes(64).toString('hex');
    }
    
    /**
     * Get current environment configuration
     */
    getConfig() {
        if (!this.config) {
            this.config = this.loadEnvironmentConfig();
        }
        return this.config;
    }
    
    /**
     * Load configuration for current environment
     */
    loadEnvironmentConfig() {
        const envConfig = this.environments[this.currentEnvironment];
        if (!envConfig) {
            throw new Error(`Unknown environment: ${this.currentEnvironment}`);
        }
        
        // Deep clone to avoid mutations
        const config = JSON.parse(JSON.stringify(envConfig));
        
        // Apply environment variable overrides
        this.applyEnvironmentOverrides(config);
        
        // Validate configuration
        this.validateConfiguration(config);
        
        return config;
    }
    
    /**
     * Apply environment variable overrides
     */
    applyEnvironmentOverrides(config) {
        // Backend overrides
        if (process.env.BACKEND_HOST) config.backend.host = process.env.BACKEND_HOST;
        if (process.env.BACKEND_PORT) config.backend.port = parseInt(process.env.BACKEND_PORT);
        if (process.env.BACKEND_PROTOCOL) config.backend.protocol = process.env.BACKEND_PROTOCOL;
        
        // Database overrides
        if (process.env.DB_TYPE) config.database.type = process.env.DB_TYPE;
        if (process.env.DB_HOST) config.database.host = process.env.DB_HOST;
        if (process.env.DB_PORT) config.database.port = parseInt(process.env.DB_PORT);
        if (process.env.DB_NAME) config.database.database = process.env.DB_NAME;
        if (process.env.DB_USER) config.database.username = process.env.DB_USER;
        if (process.env.DB_PASSWORD) config.database.password = process.env.DB_PASSWORD;
        
        // Security overrides
        if (process.env.JWT_SECRET) config.security.jwtSecret = process.env.JWT_SECRET;
        if (process.env.API_KEY_REQUIRED) config.security.apiKeyRequired = process.env.API_KEY_REQUIRED === 'true';
        if (process.env.RATE_LIMITING) config.security.rateLimiting = process.env.RATE_LIMITING === 'true';
        
        // AI overrides
        if (process.env.AI_ENABLED) config.ai.enabled = process.env.AI_ENABLED === 'true';
        if (process.env.AI_PROVIDER) config.ai.provider = process.env.AI_PROVIDER;
        if (process.env.AI_MODEL) config.ai.model = process.env.AI_MODEL;
        if (process.env.OPENAI_API_KEY) config.ai.apiKey = process.env.OPENAI_API_KEY;
    }
    
    /**
     * Validate configuration
     */
    validateConfiguration(config) {
        const errors = [];
        
        // Validate backend configuration
        if (!config.backend.host) errors.push('Backend host is required');
        if (!config.backend.port || config.backend.port < 1 || config.backend.port > 65535) {
            errors.push('Valid backend port is required');
        }
        
        // Validate database configuration for non-sqlite
        if (config.database.type !== 'sqlite') {
            if (!config.database.host) errors.push('Database host is required');
            if (!config.database.database) errors.push('Database name is required');
        }
        
        // Validate security configuration for production
        if (this.currentEnvironment === 'production') {
            if (!config.security.jwtSecret || config.security.jwtSecret.length < 32) {
                errors.push('Strong JWT secret is required for production');
            }
            if (config.ai.enabled && !config.ai.apiKey) {
                errors.push('AI API key is required when AI is enabled');
            }
        }
        
        if (errors.length > 0) {
            throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
        }
    }
    
    /**
     * Get backend URL
     */
    getBackendUrl() {
        const config = this.getConfig();
        return `${config.backend.protocol}://${config.backend.host}:${config.backend.port}`;
    }
    
    /**
     * Get WebSocket URL
     */
    getWebSocketUrl() {
        const config = this.getConfig();
        const wsProtocol = config.backend.protocol === 'https' ? 'wss' : 'ws';
        return `${wsProtocol}://${config.backend.host}:${config.backend.port}`;
    }
    
    /**
     * Check if feature is enabled
     */
    isFeatureEnabled(feature) {
        const config = this.getConfig();
        
        switch (feature) {
            case 'ai':
                return config.ai?.enabled === true;
            case 'rateLimiting':
                return config.security?.rateLimiting === true;
            case 'https':
                return config.security?.https === true;
            case 'monitoring':
                return config.monitoring?.enabled === true;
            default:
                return false;
        }
    }
    
    /**
     * Get database connection configuration
     */
    getDatabaseConfig() {
        const config = this.getConfig();
        return config.database;
    }
    
    /**
     * Get security configuration
     */
    getSecurityConfig() {
        const config = this.getConfig();
        return config.security;
    }
    
    /**
     * Get logging configuration
     */
    getLoggingConfig() {
        const config = this.getConfig();
        return config.logging;
    }
    
    /**
     * Get AI configuration
     */
    getAIConfig() {
        const config = this.getConfig();
        return config.ai;
    }
    
    /**
     * Export configuration for Chrome extension
     */
    exportChromeExtensionConfig() {
        const backendUrl = this.getBackendUrl();
        const wsUrl = this.getWebSocketUrl();
        
        return {
            environments: {
                development: {
                    backendUrl: 'http://localhost:3001',
                    wsUrl: 'ws://localhost:3001',
                    name: 'Development'
                },
                production: {
                    backendUrl: backendUrl,
                    wsUrl: wsUrl,
                    name: 'Production'
                }
            },
            currentEnvironment: this.currentEnvironment === 'development' ? 'development' : 'production'
        };
    }
    
    /**
     * Save Chrome extension configuration to file
     */
    saveChromeExtensionConfig(outputPath = './chrome-extension/config.js') {
        const config = this.exportChromeExtensionConfig();
        
        const configContent = `// Chrome Extension Configuration - Auto-generated
class ExtensionConfig {
    constructor() {
        this.environments = ${JSON.stringify(config.environments, null, 8)};
        this.currentEnvironment = Promise.resolve('${config.currentEnvironment}');
    }
    
    async getConfig() {
        const env = await this.currentEnvironment;
        return this.environments[env];
    }
    
    async getBackendUrl() {
        const config = await this.getConfig();
        return config.backendUrl;
    }
    
    async getWebSocketUrl() {
        const config = await this.getConfig();
        return config.wsUrl;
    }
    
    async setEnvironment(environment) {
        if (this.environments[environment]) {
            this.currentEnvironment = Promise.resolve(environment);
            // Store in chrome storage if available
            if (typeof chrome !== 'undefined' && chrome.storage) {
                chrome.storage.local.set({ environment: environment });
            }
        }
    }
    
    async getEffectiveBackendUrl() {
        // Check for custom URL override
        if (typeof chrome !== 'undefined' && chrome.storage) {
            const result = await chrome.storage.local.get(['customBackendUrl']);
            if (result.customBackendUrl) {
                return result.customBackendUrl;
            }
        }
        return this.getBackendUrl();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = ExtensionConfig;
} else {
    window.ExtensionConfig = ExtensionConfig;
}`;
        
        // Ensure directory exists
        const dir = path.dirname(outputPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        
        fs.writeFileSync(outputPath, configContent, 'utf8');
        console.log(`Chrome extension configuration saved to: ${outputPath}`);
    }
    
    /**
     * Generate environment file template
     */
    generateEnvironmentFile(environment = 'production', outputPath = '.env.production') {
        const template = this.getEnvironmentTemplate(environment);
        fs.writeFileSync(outputPath, template, 'utf8');
        console.log(`Environment file template saved to: ${outputPath}`);
    }
    
    /**
     * Get environment file template
     */
    getEnvironmentTemplate(environment) {
        const config = this.environments[environment];
        
        return `# ${config.name} Environment Configuration
# Generated on ${new Date().toISOString()}

# Application Settings
NODE_ENV=${environment}
BACKEND_HOST=${config.backend.host}
BACKEND_PORT=${config.backend.port}
BACKEND_PROTOCOL=${config.backend.protocol}

# Database Configuration
DB_TYPE=${config.database.type}
${config.database.host ? `DB_HOST=${config.database.host}` : '# DB_HOST=localhost'}
${config.database.port ? `DB_PORT=${config.database.port}` : '# DB_PORT=5432'}
${config.database.database ? `DB_NAME=${config.database.database}` : '# DB_NAME=codegen'}
${config.database.username ? `DB_USER=${config.database.username}` : '# DB_USER=codegen'}
# DB_PASSWORD=your_secure_password

# Security Configuration
JWT_SECRET=${config.security.jwtSecret}
API_KEY_REQUIRED=${config.security.apiKeyRequired}
RATE_LIMITING=${config.security.rateLimiting}

# AI Configuration
AI_ENABLED=${config.ai.enabled}
AI_PROVIDER=${config.ai.provider}
AI_MODEL=${config.ai.model}
# OPENAI_API_KEY=your_openai_api_key

# Logging Configuration
LOG_LEVEL=${config.logging.level}
${config.logging.path ? `LOG_PATH=${config.logging.path}` : '# LOG_PATH=/var/log/codegen'}

# CORS Configuration
${config.backend.cors.origin ? `ALLOWED_ORIGINS=${Array.isArray(config.backend.cors.origin) ? config.backend.cors.origin.join(',') : config.backend.cors.origin}` : '# ALLOWED_ORIGINS=chrome-extension://*'}

# Monitoring (Production only)
${config.monitoring ? `MONITORING_ENABLED=${config.monitoring.enabled}` : '# MONITORING_ENABLED=false'}
${config.monitoring?.metrics ? `METRICS_PORT=${config.monitoring.metrics.port}` : '# METRICS_PORT=9090'}
`;
    }
    
    /**
     * Print current configuration summary
     */
    printConfigSummary() {
        const config = this.getConfig();
        
        console.log('\n=== Environment Configuration Summary ===');
        console.log(`Environment: ${this.currentEnvironment} (${config.name})`);
        console.log(`Backend URL: ${this.getBackendUrl()}`);
        console.log(`WebSocket URL: ${this.getWebSocketUrl()}`);
        console.log(`Database: ${config.database.type}`);
        console.log(`AI Enabled: ${config.ai.enabled}`);
        console.log(`Security: JWT=${!!config.security.jwtSecret}, Rate Limiting=${config.security.rateLimiting}`);
        console.log(`Logging: Level=${config.logging.level}, File=${config.logging.file}`);
        console.log('==========================================\n');
    }
}

module.exports = EnvironmentManager;

// CLI usage
if (require.main === module) {
    const envManager = new EnvironmentManager();
    const command = process.argv[2];
    
    switch (command) {
        case 'summary':
            envManager.printConfigSummary();
            break;
            
        case 'chrome-config':
            const chromePath = process.argv[3] || './chrome-extension/config.js';
            envManager.saveChromeExtensionConfig(chromePath);
            break;
            
        case 'env-template':
            const environment = process.argv[3] || 'production';
            const envPath = process.argv[4] || `.env.${environment}`;
            envManager.generateEnvironmentFile(environment, envPath);
            break;
            
        case 'validate':
            try {
                envManager.getConfig();
                console.log('✅ Configuration is valid');
            } catch (error) {
                console.error('❌ Configuration validation failed:', error.message);
                process.exit(1);
            }
            break;
            
        default:
            console.log(`
Usage: node environment-manager.js <command> [options]

Commands:
  summary                           Show current configuration summary
  chrome-config [path]             Generate Chrome extension config
  env-template [env] [path]        Generate environment file template
  validate                         Validate current configuration

Examples:
  node environment-manager.js summary
  node environment-manager.js chrome-config ./chrome-extension/config.js
  node environment-manager.js env-template production .env.production
  node environment-manager.js validate
`);
    }
}