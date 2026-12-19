import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SERVER_ROOT = path.resolve(__dirname, '..');
export const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');
export const CLIENT_DIST_DIR = path.resolve(PROJECT_ROOT, 'client', 'dist');
export const DEFAULT_DB_PATH = path.resolve(SERVER_ROOT, 'data', 'creditpath.db');

dotenv.config({ path: path.resolve(PROJECT_ROOT, '.env') });

function resolveDatabasePath(envValue) {
  if (!envValue || !envValue.trim()) {
    return DEFAULT_DB_PATH;
  }

  const trimmed = envValue.trim();
  if (trimmed === ':memory:') {
    return ':memory:';
  }

  return path.isAbsolute(trimmed) ? trimmed : path.resolve(PROJECT_ROOT, trimmed);
}

export function getConfig(overrides = {}) {
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const port = Number.parseInt(overrides.port ?? process.env.PORT ?? '5000', 10);
  const host = overrides.host ?? process.env.HOST ?? '127.0.0.1';
  const databasePath = overrides.databasePath ?? resolveDatabasePath(process.env.DATABASE_PATH);
  const autoSeedDemo =
    overrides.autoSeedDemo ??
    String(process.env.AUTO_SEED_DEMO ?? 'true').toLowerCase() !== 'false';

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: Number.isFinite(port) && port > 0 ? port : 5000,
    host,
    databasePath,
    autoSeedDemo,
    clientDistDir: overrides.clientDistDir ?? CLIENT_DIST_DIR,
  };
}
