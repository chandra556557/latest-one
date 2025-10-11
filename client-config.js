/**
 * Client Configuration for Remote Ubuntu Server Connection
 * 
 * This file contains configuration settings for connecting to the
 * Playwright Codegen application deployed on an Ubuntu server.
 * 
 * Usage:
 * 1. Replace 'YOUR_UBUNTU_SERVER_IP' with your actual server IP
 * 2. Import this configuration in your client-side code
 * 3. Use the provided connection methods
 */

// ===========================================
// SERVER CONFIGURATION
// ===========================================

// Replace with your Ubuntu server's IP address
const UBUNTU_SERVER_IP = 'YOUR_UBUNTU_SERVER_IP'; // e.g., '192.168.1.100' or 'your-domain.com'

// Server ports (default configuration)
const SERVER_PORTS = {
    app: 3000,           // Main application port
    playwright: 53333,   // Playwright WebSocket server port
    nginx: 80,           // Nginx reverse proxy (if used)
    https: 443           // HTTPS (if SSL is configured)
};

// ===========================================
// CONNECTION URLS
// ===========================================

const CONNECTION_CONFIG = {
    // Main application URL
    appUrl: `http://${UBUNTU_SERVER_IP}:${SERVER_PORTS.app}`,
    
    // Playwright WebSocket URL for browser automation
    playwrightWsUrl: `ws://${UBUNTU_SERVER_IP}:${SERVER_PORTS.playwright}/playwright`,
    
    // API endpoints
    apiBaseUrl: `http://${UBUNTU_SERVER_IP}:${SERVER_PORTS.app}/api`,
    
    // Health check endpoint
    healthCheckUrl: `http://${UBUNTU_SERVER_IP}:${SERVER_PORTS.app}/health`,
    
    // WebSocket for real-time updates
    wsUrl: `ws://${UBUNTU_SERVER_IP}:${SERVER_PORTS.app}`,
    
    // If using HTTPS/SSL
    httpsAppUrl: `https://${UBUNTU_SERVER_IP}:${SERVER_PORTS.https}`,
    httpsWsUrl: `wss://${UBUNTU_SERVER_IP}:${SERVER_PORTS.https}`,
    httpsPlaywrightWsUrl: `wss://${UBUNTU_SERVER_IP}:${SERVER_PORTS.https}/playwright`
};

// ===========================================
// PLAYWRIGHT CLIENT CONFIGURATION
// ===========================================

const PLAYWRIGHT_CONFIG = {
    // Connection settings
    wsEndpoint: CONNECTION_CONFIG.playwrightWsUrl,
    
    // Browser options
    browserType: 'msedge', // or 'chromium', 'firefox', 'webkit'
    
    // Connection timeout
    timeout: 30000,
    
    // Retry configuration
    retries: 3,
    retryDelay: 1000,
    
    // Browser launch options
    launchOptions: {
        headless: false,        // Set to true for headless mode
        slowMo: 0,             // Slow down operations (ms)
        devtools: false,       // Open DevTools
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-web-security',
            '--allow-running-insecure-content'
        ]
    },
    
    // Context options
    contextOptions: {
        viewport: { width: 1280, height: 720 },
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36 Edg/91.0.864.59',
        locale: 'en-US',
        timezoneId: 'America/New_York'
    }
};

// ===========================================
// HTTP CLIENT CONFIGURATION
// ===========================================

const HTTP_CONFIG = {
    // Request timeout
    timeout: 30000,
    
    // Retry configuration
    retries: 3,
    retryDelay: 1000,
    
    // Headers
    defaultHeaders: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'Playwright-Codegen-Client/1.0.0'
    },
    
    // CORS settings
    credentials: 'include',
    mode: 'cors'
};

// ===========================================
// WEBSOCKET CONFIGURATION
// ===========================================

const WEBSOCKET_CONFIG = {
    // Connection settings
    url: CONNECTION_CONFIG.wsUrl,
    
    // Reconnection settings
    autoReconnect: true,
    reconnectInterval: 5000,
    maxReconnectAttempts: 10,
    
    // Heartbeat settings
    heartbeatInterval: 30000,
    heartbeatTimeout: 5000,
    
    // Message handling
    messageTimeout: 10000,
    maxMessageSize: 1024 * 1024 // 1MB
};

// ===========================================
// UTILITY FUNCTIONS
// ===========================================

/**
 * Test connection to the Ubuntu server
 * @returns {Promise<boolean>} Connection status
 */
async function testConnection() {
    try {
        const response = await fetch(CONNECTION_CONFIG.healthCheckUrl, {
            method: 'GET',
            timeout: 5000
        });
        return response.ok;
    } catch (error) {
        console.error('Connection test failed:', error);
        return false;
    }
}

/**
 * Create Playwright WebSocket connection
 * @returns {Promise<WebSocket>} WebSocket connection
 */
async function createPlaywrightConnection() {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(PLAYWRIGHT_CONFIG.wsEndpoint);
        
        const timeout = setTimeout(() => {
            ws.close();
            reject(new Error('Connection timeout'));
        }, PLAYWRIGHT_CONFIG.timeout);
        
        ws.onopen = () => {
            clearTimeout(timeout);
            console.log('Connected to Playwright server');
            resolve(ws);
        };
        
        ws.onerror = (error) => {
            clearTimeout(timeout);
            console.error('Playwright connection error:', error);
            reject(error);
        };
    });
}

/**
 * Create HTTP client with retry logic
 * @param {string} baseUrl Base URL for requests
 * @returns {Object} HTTP client
 */
function createHttpClient(baseUrl = CONNECTION_CONFIG.apiBaseUrl) {
    return {
        async request(endpoint, options = {}) {
            const url = `${baseUrl}${endpoint}`;
            const config = {
                ...HTTP_CONFIG,
                ...options,
                headers: {
                    ...HTTP_CONFIG.defaultHeaders,
                    ...options.headers
                }
            };
            
            for (let attempt = 1; attempt <= HTTP_CONFIG.retries; attempt++) {
                try {
                    const response = await fetch(url, config);
                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
                    }
                    return await response.json();
                } catch (error) {
                    if (attempt === HTTP_CONFIG.retries) {
                        throw error;
                    }
                    await new Promise(resolve => setTimeout(resolve, HTTP_CONFIG.retryDelay));
                }
            }
        },
        
        get: (endpoint, options = {}) => this.request(endpoint, { ...options, method: 'GET' }),
        post: (endpoint, data, options = {}) => this.request(endpoint, { ...options, method: 'POST', body: JSON.stringify(data) }),
        put: (endpoint, data, options = {}) => this.request(endpoint, { ...options, method: 'PUT', body: JSON.stringify(data) }),
        delete: (endpoint, options = {}) => this.request(endpoint, { ...options, method: 'DELETE' })
    };
}

/**
 * Create WebSocket connection with auto-reconnect
 * @returns {Object} WebSocket wrapper
 */
function createWebSocketConnection() {
    let ws = null;
    let reconnectAttempts = 0;
    let heartbeatInterval = null;
    
    const connect = () => {
        ws = new WebSocket(WEBSOCKET_CONFIG.url);
        
        ws.onopen = () => {
            console.log('WebSocket connected');
            reconnectAttempts = 0;
            startHeartbeat();
        };
        
        ws.onclose = () => {
            console.log('WebSocket disconnected');
            stopHeartbeat();
            if (WEBSOCKET_CONFIG.autoReconnect && reconnectAttempts < WEBSOCKET_CONFIG.maxReconnectAttempts) {
                reconnectAttempts++;
                setTimeout(connect, WEBSOCKET_CONFIG.reconnectInterval);
            }
        };
        
        ws.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
    };
    
    const startHeartbeat = () => {
        heartbeatInterval = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'ping' }));
            }
        }, WEBSOCKET_CONFIG.heartbeatInterval);
    };
    
    const stopHeartbeat = () => {
        if (heartbeatInterval) {
            clearInterval(heartbeatInterval);
            heartbeatInterval = null;
        }
    };
    
    return {
        connect,
        disconnect: () => {
            WEBSOCKET_CONFIG.autoReconnect = false;
            stopHeartbeat();
            if (ws) ws.close();
        },
        send: (data) => {
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify(data));
            }
        },
        onMessage: (callback) => {
            if (ws) {
                ws.onmessage = (event) => {
                    try {
                        const data = JSON.parse(event.data);
                        callback(data);
                    } catch (error) {
                        console.error('Failed to parse WebSocket message:', error);
                    }
                };
            }
        }
    };
}

// ===========================================
// EXPORT CONFIGURATION
// ===========================================

// For ES6 modules
export {
    CONNECTION_CONFIG,
    PLAYWRIGHT_CONFIG,
    HTTP_CONFIG,
    WEBSOCKET_CONFIG,
    testConnection,
    createPlaywrightConnection,
    createHttpClient,
    createWebSocketConnection
};

// For CommonJS
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        CONNECTION_CONFIG,
        PLAYWRIGHT_CONFIG,
        HTTP_CONFIG,
        WEBSOCKET_CONFIG,
        testConnection,
        createPlaywrightConnection,
        createHttpClient,
        createWebSocketConnection
    };
}

// For browser global
if (typeof window !== 'undefined') {
    window.PlaywrightClientConfig = {
        CONNECTION_CONFIG,
        PLAYWRIGHT_CONFIG,
        HTTP_CONFIG,
        WEBSOCKET_CONFIG,
        testConnection,
        createPlaywrightConnection,
        createHttpClient,
        createWebSocketConnection
    };
}

// ===========================================
// USAGE EXAMPLES
// ===========================================

/*
// Example 1: Test connection
testConnection().then(connected => {
    if (connected) {
        console.log('Server is reachable');
    } else {
        console.log('Server is not reachable');
    }
});

// Example 2: Create HTTP client
const httpClient = createHttpClient();
httpClient.get('/tests').then(tests => {
    console.log('Available tests:', tests);
});

// Example 3: Create Playwright connection
createPlaywrightConnection().then(ws => {
    // Use WebSocket for Playwright automation
    ws.send(JSON.stringify({
        type: 'codegen',
        options: {
            url: 'https://example.com',
            browser: 'msedge'
        }
    }));
});

// Example 4: Create WebSocket connection
const wsClient = createWebSocketConnection();
wsClient.connect();
wsClient.onMessage(data => {
    console.log('Received:', data);
});
*/