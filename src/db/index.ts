import 'dotenv/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const databaseUrl = process.env['DATABASE_URL']?.trim();
const sqlHost = process.env['SQL_HOST']?.trim();

export const isDatabaseConfigured = Boolean(databaseUrl || sqlHost);

export const createPool = (): Pool | null => {
  if (!isDatabaseConfigured) return null;

  if (!global._postgresPool) {
    if (databaseUrl) {
      global._postgresPool = new Pool({
        connectionString: databaseUrl,
        ssl: { rejectUnauthorized: false },
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 15000,
      });
    } else {
      global._postgresPool = new Pool({
        host: sqlHost,
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

function createMockDb(): NodePgDatabase<typeof schema> {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d?: { data?: unknown }) => d?.data ?? {},
    update: async (d?: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  };

  const makeChain = (result: unknown = []): unknown =>
    new Proxy(
      () => makeChain(result),
      {
        get: (_target, prop) => {
          if (prop === 'then') {
            return (resolve: (value: unknown) => void) => resolve(result);
          }
          if (prop === 'catch' || prop === 'finally') {
            return () => Promise.resolve(result);
          }
          return () => makeChain(result);
        },
      },
    );

  return new Proxy({} as NodePgDatabase<typeof schema>, {
    get: (_target, prop) => {
      if (prop === 'query') {
        return new Proxy({}, { get: () => noOp });
      }
      if (prop === 'transaction') {
        return async (fn: (tx: NodePgDatabase<typeof schema>) => Promise<unknown>) =>
          fn(createMockDb());
      }
      return () => makeChain([]);
    },
  });
}

let dbInstance: NodePgDatabase<typeof schema>;
try {
  const pool = createPool();
  if (pool) {
    dbInstance = drizzle(pool, { schema });
  } else {
    console.warn('[AI Studio] Database not connected — using offline mock.');
    dbInstance = createMockDb();
  }
} catch (err) {
  console.warn('[AI Studio] Database initialization failed — using offline mock:', err);
  dbInstance = createMockDb();
}

export const db = dbInstance;
