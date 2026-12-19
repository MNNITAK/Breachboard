/**
 * API Route: Health Check
 * Reports whether the app is up and whether optional database persistence works.
 */

import { NextResponse } from 'next/server';
import { healthCheck } from '../../../lib/dbConnection';

export const dynamic = 'force-dynamic';

/**
 * GET /api/health
 * 200 when the app is usable (database healthy, or simply not configured).
 * 503 when a database is configured but cannot be reached.
 */
export async function GET() {
  const database = await healthCheck();
  const degraded = database.status === 'unhealthy';

  return NextResponse.json(
    {
      status: degraded ? 'degraded' : 'ok',
      timestamp: new Date().toISOString(),
      database,
      environment: {
        node_env: process.env.NODE_ENV || 'development',
        has_mongo_uri: Boolean(process.env.MONGO_URI),
      },
    },
    { status: degraded ? 503 : 200 }
  );
}
