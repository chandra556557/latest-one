// Security Configuration for Production Deployment
// Implements authentication, CORS, rate limiting, and security middleware

const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

class SecurityConfig {
    constructor() {
        this.jwtSecret = process.env.JWT_SECRET || 'your-super-secure-jwt-secret';
        this.corsOrigins = this.parseCorsOrigins();
        this.isProduction = process.env.NODE_ENV === 'production';
    }

    parseCorsOrigins() {
        const origins = process.env.CORS_ORIGIN || '*';
        if (origins === '*') return true;
        return origins.split(',').map(origin => origin.trim());
    }

    // CORS Configuration
    getCorsConfig() {
        return {
            origin: this.corsOrigins,
            credentials: true,
            methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
            allowedHeaders: [
                'Origin',
                'X-Requested-With',
                'Content-Type',
                'Accept',
                'Authorization',
                'X-API-Key'
            ],
            exposedHeaders: ['X-Total-Count', 'X-Rate-Limit-Remaining'],
            maxAge: 86400 // 24 hours
        };
    }

    // Helmet Security Headers
    getHelmetConfig() {
        return {
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
                    styleSrc: ["'self'", "'unsafe-inline'"],
                    imgSrc: ["'self'", "data:", "https:"],
                    connectSrc: ["'self'", "ws:", "wss:"],
                    fontSrc: ["'self'"],
                    objectSrc: ["'none'"],
                    mediaSrc: ["'self'"],
                    frameSrc: ["'none'"]
                }
            },
            crossOriginEmbedderPolicy: false,
            hsts: {
                maxAge: 31536000,
                includeSubDomains: true,
                preload: true
            }
        };
    }

    // Rate Limiting Configuration
    getRateLimiters() {
        return {
            // General API rate limiting
            general: rateLimit({
                windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
                max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
                message: {
                    error: 'Too many requests from this IP, please try again later.',
                    retryAfter: '15 minutes'
                },
                standardHeaders: true,
                legacyHeaders: false,
                skip: (req) => {
                    // Skip rate limiting for health checks
                    return req.path === '/health' || req.path === '/api/health';
                }
            }),

            // Strict rate limiting for authentication endpoints
            auth: rateLimit({
                windowMs: 15 * 60 * 1000, // 15 minutes
                max: 5, // 5 attempts per window
                message: {
                    error: 'Too many authentication attempts, please try again later.',
                    retryAfter: '15 minutes'
                },
                standardHeaders: true,
                legacyHeaders: false
            }),

            // API-specific rate limiting
            api: rateLimit({
                windowMs: 1 * 60 * 1000, // 1 minute
                max: 60, // 60 requests per minute
                message: {
                    error: 'API rate limit exceeded, please slow down.',
                    retryAfter: '1 minute'
                },
                standardHeaders: true,
                legacyHeaders: false
            })
        };
    }

    // JWT Authentication Middleware
    authenticateToken(req, res, next) {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];

        if (!token) {
            return res.status(401).json({ 
                error: 'Access token required',
                code: 'TOKEN_MISSING'
            });
        }

        jwt.verify(token, this.jwtSecret, (err, user) => {
            if (err) {
                return res.status(403).json({ 
                    error: 'Invalid or expired token',
                    code: 'TOKEN_INVALID'
                });
            }
            req.user = user;
            next();
        });
    }

    // API Key Authentication Middleware
    authenticateApiKey(req, res, next) {
        const apiKey = req.headers['x-api-key'];
        const validApiKeys = process.env.API_KEYS ? process.env.API_KEYS.split(',') : [];

        if (!apiKey) {
            return res.status(401).json({ 
                error: 'API key required',
                code: 'API_KEY_MISSING'
            });
        }

        if (!validApiKeys.includes(apiKey)) {
            return res.status(403).json({ 
                error: 'Invalid API key',
                code: 'API_KEY_INVALID'
            });
        }

        next();
    }

    // Input Validation Middleware
    validateInput(schema) {
        return (req, res, next) => {
            const { error } = schema.validate(req.body);
            if (error) {
                return res.status(400).json({
                    error: 'Invalid input data',
                    details: error.details.map(detail => detail.message),
                    code: 'VALIDATION_ERROR'
                });
            }
            next();
        };
    }

    // Security Headers Middleware
    securityHeaders(req, res, next) {
        // Remove server information
        res.removeHeader('X-Powered-By');
        
        // Add custom security headers
        res.setHeader('X-API-Version', '1.0');
        res.setHeader('X-Request-ID', req.id || Math.random().toString(36).substr(2, 9));
        
        next();
    }

    // Request Logging Middleware
    requestLogger(req, res, next) {
        const start = Date.now();
        const originalSend = res.send;

        res.send = function(data) {
            const duration = Date.now() - start;
            console.log(`${req.method} ${req.path} - ${res.statusCode} - ${duration}ms - ${req.ip}`);
            originalSend.call(this, data);
        };

        next();
    }

    // Error Handler Middleware
    errorHandler(err, req, res, next) {
        console.error('Error:', err);

        // Don't leak error details in production
        const isDevelopment = !this.isProduction;
        
        const errorResponse = {
            error: 'Internal server error',
            code: 'INTERNAL_ERROR',
            timestamp: new Date().toISOString(),
            requestId: res.getHeader('X-Request-ID')
        };

        if (isDevelopment) {
            errorResponse.details = err.message;
            errorResponse.stack = err.stack;
        }

        res.status(err.status || 500).json(errorResponse);
    }

    // Generate JWT Token
    generateToken(payload, expiresIn = '24h') {
        return jwt.sign(payload, this.jwtSecret, { expiresIn });
    }

    // Hash Password
    async hashPassword(password) {
        const saltRounds = 12;
        return await bcrypt.hash(password, saltRounds);
    }

    // Verify Password
    async verifyPassword(password, hash) {
        return await bcrypt.compare(password, hash);
    }

    // Apply all security middleware to Express app
    applySecurityMiddleware(app) {
        // Trust proxy (important for rate limiting behind reverse proxy)
        app.set('trust proxy', 1);

        // Security headers
        app.use(helmet(this.getHelmetConfig()));
        
        // CORS
        app.use(cors(this.getCorsConfig()));
        
        // Custom security headers
        app.use(this.securityHeaders.bind(this));
        
        // Request logging
        if (process.env.LOG_LEVEL !== 'silent') {
            app.use(this.requestLogger.bind(this));
        }
        
        // Rate limiting
        const rateLimiters = this.getRateLimiters();
        app.use('/api/auth', rateLimiters.auth);
        app.use('/api', rateLimiters.api);
        app.use(rateLimiters.general);
        
        // Error handling (should be last)
        app.use(this.errorHandler.bind(this));
    }
}

module.exports = SecurityConfig;