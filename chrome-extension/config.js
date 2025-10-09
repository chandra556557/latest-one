// Chrome Extension Configuration
// Centralized configuration for different deployment environments

class ExtensionConfig {
    constructor() {
        this.environments = {
            development: {
                backendUrl: 'http://localhost:3001',
                wsUrl: 'ws://localhost:3001',
                name: 'Development'
            },
            staging: {
                backendUrl: 'http://staging-server:3001',
                wsUrl: 'ws://staging-server:3001',
                name: 'Staging'
            },
            production: {
                backendUrl: 'https://your-redhat-server.com:3001',
                wsUrl: 'wss://your-redhat-server.com:3001',
                name: 'Production'
            }
        };
        
        this.currentEnvironment = this.detectEnvironment();
    }

    detectEnvironment() {
        // Try to get environment from storage first
        return new Promise((resolve) => {
            if (typeof chrome !== 'undefined' && chrome.storage) {
                chrome.storage.sync.get(['environment'], (result) => {
                    if (result.environment && this.environments[result.environment]) {
                        resolve(result.environment);
                    } else {
                        // Default to development if not set
                        resolve('development');
                    }
                });
            } else {
                resolve('development');
            }
        });
    }

    async getConfig() {
        const env = await this.currentEnvironment;
        return this.environments[env];
    }

    async setEnvironment(environment) {
        if (!this.environments[environment]) {
            throw new Error(`Invalid environment: ${environment}`);
        }
        
        if (typeof chrome !== 'undefined' && chrome.storage) {
            await chrome.storage.sync.set({ environment });
            this.currentEnvironment = Promise.resolve(environment);
        }
    }

    async getBackendUrl() {
        const config = await this.getConfig();
        return config.backendUrl;
    }

    async getWebSocketUrl() {
        const config = await this.getConfig();
        return config.wsUrl;
    }

    async getCurrentEnvironmentName() {
        const config = await this.getConfig();
        return config.name;
    }

    // Custom backend URL for manual configuration
    async setCustomBackendUrl(url) {
        if (typeof chrome !== 'undefined' && chrome.storage) {
            await chrome.storage.sync.set({ customBackendUrl: url });
        }
    }

    async getCustomBackendUrl() {
        return new Promise((resolve) => {
            if (typeof chrome !== 'undefined' && chrome.storage) {
                chrome.storage.sync.get(['customBackendUrl'], (result) => {
                    resolve(result.customBackendUrl || null);
                });
            } else {
                resolve(null);
            }
        });
    }

    // Get the effective backend URL (custom takes precedence)
    async getEffectiveBackendUrl() {
        const customUrl = await this.getCustomBackendUrl();
        if (customUrl) {
            return customUrl;
        }
        return await this.getBackendUrl();
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ExtensionConfig;
} else {
    window.ExtensionConfig = ExtensionConfig;
}