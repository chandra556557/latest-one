import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

// Use in-memory database instead of SQLite
import { initializeDatabase } from './services/database-memory.js';

// Import routes
import testSuitesRouter from './routes/testSuites.js';
import executionsRouter from './routes/executions.js';
import aiRouter from './routes/ai.js';
import codegenRouter from './routes/codegen.js';
import recordingRouter from './routes/recording.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve static files
app.use(express.static(path.join(__dirname, '../dist')));

// Initialize in-memory database
await initializeDatabase();
console.log('✅ In-memory database initialized successfully');

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'healthy', 
    database: 'in-memory',
    timestamp: new Date().toISOString() 
  });
});

// API routes
app.use('/api/test-suites', testSuitesRouter);
app.use('/api/executions', executionsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/codegen', codegenRouter);
app.use('/api/recording', recordingRouter);

// Serve React app for all other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../dist/index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Using in-memory database (no SQLite)`);
  console.log(`🌐 Health check: http://localhost:${PORT}/health`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});