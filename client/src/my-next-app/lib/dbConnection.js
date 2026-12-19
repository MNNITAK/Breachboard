/**
 * MongoDB connection for the Next.js API routes.
 *
 * Persistence is optional. When MONGO_URI is not set, connectToDatabase()
 * throws DatabaseNotConfiguredError and the routes answer 503; the app keeps
 * working from browser storage.
 */

import mongoose from 'mongoose';

class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('Database persistence is not configured: set MONGO_URI (see .env.example).');
    this.name = 'DatabaseNotConfiguredError';
  }
}

class DatabaseUnavailableError extends Error {
  constructor(cause) {
    super('The database could not be reached.');
    this.name = 'DatabaseUnavailableError';
    this.cause = cause;
  }
}

// Cache the connection promise on globalThis so dev hot reloads and concurrent
// requests share one connection instead of opening a new pool each time.
const globalCache = globalThis;
if (!globalCache.__insightxMongoose) {
  globalCache.__insightxMongoose = { promise: null };
}
const cache = globalCache.__insightxMongoose;

function isDatabaseConfigured() {
  return Boolean(process.env.MONGO_URI);
}

async function connectToDatabase() {
  if (!isDatabaseConfigured()) {
    throw new DatabaseNotConfiguredError();
  }

  // readyState 1 = connected
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(process.env.MONGO_URI, {
        dbName: process.env.DB_NAME || undefined,
        // Fail fast instead of hanging a request for the 30s driver default
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 10,
      })
      .then(() => mongoose.connection)
      .catch((error) => {
        // Let the next request retry rather than caching a failed attempt
        cache.promise = null;
        throw new DatabaseUnavailableError(error);
      });
  }

  return cache.promise;
}

async function disconnectFromDatabase() {
  cache.promise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

function getConnectionStatus() {
  return {
    isConnected: mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
  };
}

/**
 * Health check for database connection. Never throws.
 * status: 'healthy' | 'not_configured' | 'unhealthy'
 */
async function healthCheck() {
  const timestamp = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    return { status: 'not_configured', timestamp, connection: getConnectionStatus() };
  }

  try {
    await connectToDatabase();
    await mongoose.connection.db.admin().ping();
    return { status: 'healthy', timestamp, connection: getConnectionStatus() };
  } catch {
    // The driver error can include the connection string's host; do not echo it.
    return {
      status: 'unhealthy',
      error: 'The database could not be reached.',
      timestamp,
      connection: getConnectionStatus(),
    };
  }
}

export {
  connectToDatabase,
  disconnectFromDatabase,
  getConnectionStatus,
  healthCheck,
  isDatabaseConfigured,
  DatabaseNotConfiguredError,
  DatabaseUnavailableError,
  mongoose,
};
