const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');

// The Express app without startup side effects, so tests can run it in-process.
// Environment variables must be loaded before this file is required.
const app = express();
const isProduction = process.env.NODE_ENV === 'production';

// Behind a reverse proxy (Nginx, Render, Railway...), set TRUST_PROXY=1 so
// req.ip is the real client address (used by the rate limiters).
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isNaN(hops) ? process.env.TRUST_PROXY : hops);
}

// Content-Security-Policy: the browser runs only our own scripts (no inline or
// injected ones), so a bug that lets someone slip HTML into a page cannot run
// code or send health data elsewhere. Google Fonts is the one outside source.
// blob: lets documents fetched through the API open in a new tab.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-src 'self' blob:",
  "object-src 'self' blob:",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

// Security Headers Middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  if (isProduction) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Middlewares & Controlled CORS
// CORS only matters when the client is hosted on a different origin than the
// API. Same-origin requests (the built client served below) never need it.
// Unknown origins are not granted access; the browser then blocks the response.
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(
  cors({
    origin: (origin, callback) => callback(null, !origin || !isProduction || allowedOrigins.includes(origin)),
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan(isProduction ? 'combined' : 'dev'));

// Uploaded files are never served statically: they are only available through
// the authenticated document routes and active share links.

// Mount API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/family', require('./routes/familyRoutes'));
app.use('/api/members', require('./routes/memberRoutes'));
app.use('/api/records', require('./routes/recordRoutes'));
app.use('/api/medications', require('./routes/medicationRoutes'));
app.use('/api/documents', require('./routes/documentRoutes'));
app.use('/api/shares', require('./routes/shareRoutes'));
app.use('/api/emergency', require('./routes/emergencyRoutes'));

// Base health check & diagnostics
app.get('/api/health', (req, res) => {
  const uptime = process.uptime();
  res.status(200).json({
    status: 'online',
    app: 'CareCircle - Family Health Management Platform API',
    version: '1.0.1',
    uptime: `${Math.floor(uptime / 60)}m ${Math.floor(uptime % 60)}s`,
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// Unknown API routes get a JSON 404, not an HTML page.
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Not found' });
});

// Serve the built React app (client/dist) from the same server, so one process
// and one URL run the whole product. Any non-API path returns index.html and
// React Router takes over.
const clientDist = path.join(__dirname, '../../client/dist');
if (fs.existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist, { index: false, maxAge: isProduction ? '1h' : 0 }));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.status(200).json({ app: 'CareCircle API', status: 'online', health: '/api/health' });
  });
}

// Error handling middleware
app.use((err, req, res, next) => {
  // Upload problems (size, type, bad JSON) are client errors.
  const isClientError =
    err.name === 'MulterError' || /Only document & image files/.test(err.message || '') || err.type === 'entity.parse.failed';
  if (isClientError) {
    return res.status(400).json({
      success: false,
      message: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (maximum 15 MB)' : err.message,
    });
  }
  console.error('Server Error:', err.stack);
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: isProduction && status >= 500 ? 'Something went wrong. Please try again.' : err.message || 'Internal Server Error',
  });
});

module.exports = app;
