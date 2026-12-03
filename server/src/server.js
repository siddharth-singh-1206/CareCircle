const dotenv = require('dotenv');

// Load environment variables before anything reads them.
dotenv.config();

// Fail fast if production is started without a JWT secret.
require('./middleware/auth').getJwtSecret();

const connectDB = require('./config/db');
const app = require('./app');

const PORT = process.env.PORT || 5000;

// Start accepting requests only once the database is reachable.
connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 CareCircle API Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    });
  })
  .catch(() => {
    process.exit(1);
  });
