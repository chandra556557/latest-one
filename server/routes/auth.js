import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { getDb } from '../services/database.js';

const router = express.Router();

// AES encryption removed; passwords handled as plain strings and hashed server-side

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
const REFRESH_TOKEN_TTL_DAYS = parseInt(process.env.REFRESH_TOKEN_TTL_DAYS || '7', 10);

// Decrypt password from frontend
function decryptPassword(encryptedPassword) {
  // Removed: accept plain password. Return input as-is for backward compatibility
  return encryptedPassword;
}

// Generate JWT token
function signToken(user) {
  const payload = { sub: user.id, username: user.username };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function generateRefreshToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  const id = crypto.randomUUID();
  return { id, userId, token, tokenHash, expiresAt };
}

async function saveRefreshToken(db, rt) {
  await db.run(
    'INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)',
    [rt.id, rt.userId, rt.tokenHash, rt.expiresAt]
  );
}

/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - username
 *               - full_name
 *               - company_name
 *               - password
 *               - confirm_password
 *             properties:
 *               email:
 *                 type: string
 *               username:
 *                 type: string
 *               full_name:
 *                 type: string
 *               company_name:
 *                 type: string
 *               password:
 *                 type: string
 *               confirm_password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Registration successful
 *       400:
 *         description: Invalid input or user already exists
 */
router.post('/register', async (req, res) => {
  try {
    const { email, username, full_name, company_name, password, confirm_password } = req.body;

    // Validate input
    if (!email || !username || !full_name || !company_name || !password || !confirm_password) {
      return res.status(400).json({
        detail: 'All fields are required'
      });
    }

    // Accept plain passwords (no AES). Backward compat: if encrypted, keep as-is
    const plainPassword = password;
    const plainConfirmPassword = confirm_password;

    // Check if passwords match
    if (plainPassword !== plainConfirmPassword) {
      return res.status(400).json({
        detail: [{
          ctx: { reason: 'Passwords do not match' }
        }]
      });
    }

    const db = getDb();

    // Check if user already exists
    const existingUser = await db.get(
      'SELECT * FROM users WHERE email = ? OR username = ?',
      [email, username]
    );

    if (existingUser) {
      return res.status(400).json({
        detail: [{
          ctx: {
            reason: existingUser.email === email 
              ? 'Email already registered' 
              : 'Username already taken'
          }
        }]
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    // Create user
    const userId = crypto.randomUUID();
    await db.run(
      `INSERT INTO users (id, email, username, full_name, company_name, password)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, email, username, full_name, company_name, hashedPassword]
    );

    // Issue tokens on registration for immediate auth
    const token = signToken({ id: userId, username });
    const rt = generateRefreshToken(userId);
    await saveRefreshToken(db, rt);

    res.json({
      message: 'Registration successful',
      access_token: token,
      token_type: 'bearer',
      refresh_token: rt.token,
      user: {
        id: userId,
        email,
        username,
        full_name,
        company_name
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      detail: 'Internal server error during registration'
    });
  }
});

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login user
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *             required:
 *               - username
 *               - password
 *             properties:
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful
 *       401:
 *         description: Invalid credentials
 */
router.post('/login', express.urlencoded({ extended: true }), async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        detail: 'Username and password are required'
      });
    }

    // Accept plain password
    const plainPassword = password;

    const db = getDb();

    // Find user
    const user = await db.get(
      'SELECT * FROM users WHERE username = ?',
      [username]
    );

    if (!user) {
      return res.status(401).json({
        detail: [{
          ctx: {
            reason: 'Invalid username or password'
          }
        }]
      });
    }

    // Verify password
    const isValid = await bcrypt.compare(plainPassword, user.password);
    if (!isValid) {
      return res.status(401).json({
        detail: [{
          ctx: {
            reason: 'Invalid username or password'
          }
        }]
      });
    }

    // Generate JWT
    const token = signToken(user);

    // Update last login
    await db.run(
      'UPDATE users SET last_login = NOW() WHERE id = ?',
      [user.id]
    );

    // Issue refresh token
    const rt = generateRefreshToken(user.id);
    await saveRefreshToken(db, rt);

    res.json({
      access_token: token,
      token_type: 'bearer',
      refresh_token: rt.token,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        full_name: user.full_name,
        company_name: user.company_name
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      detail: 'Internal server error during login'
    });
  }
});

/**
 * @swagger
 * /auth/me:
 *   get:
 *     summary: Get current user
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User information
 *       401:
 *         description: Unauthorized
 */
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ detail: 'No token provided' });
    }

    const token = authHeader.substring(7);
    // Verify JWT
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ detail: 'Invalid token' });
    }
    const userId = decoded.sub;

    const db = getDb();
    const user = await db.get('SELECT id, email, username, full_name, company_name FROM users WHERE id = ?', [userId]);

    if (!user) {
      return res.status(401).json({ detail: 'Invalid token' });
    }

    res.json(user);
  } catch (error) {
    console.error('Get user error:', error);
    res.status(401).json({ detail: 'Invalid token' });
  }
});

/**
 * @swagger
 * /touch:
 *   get:
 *     summary: Health check endpoint
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Server is healthy
 */
router.get('/touch', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// Refresh access token using a valid refresh token
router.post('/refresh', async (req, res) => {
  try {
    const { refresh_token } = req.body || {};
    if (!refresh_token) {
      return res.status(400).json({ detail: 'refresh_token is required' });
    }

    const db = getDb();
    const tokenHash = crypto.createHash('sha256').update(refresh_token).digest('hex');

    const existing = await db.get(
      'SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > NOW()',
      [tokenHash]
    );

    if (!existing) {
      return res.status(401).json({ detail: 'Invalid or expired refresh token' });
    }

    const user = await db.get('SELECT * FROM users WHERE id = ?', [existing.user_id]);
    if (!user) {
      return res.status(401).json({ detail: 'Invalid refresh token' });
    }

    const accessToken = signToken(user);

    // Rotate refresh token
    const newRt = generateRefreshToken(user.id);
    await saveRefreshToken(db, newRt);
    await db.run('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [existing.id]);

    res.json({ access_token: accessToken, token_type: 'bearer', refresh_token: newRt.token });
  } catch (error) {
    console.error('Token refresh error:', error);
    res.status(500).json({ detail: 'Internal server error during token refresh' });
  }
});

export default router;
