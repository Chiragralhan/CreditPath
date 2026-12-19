import { getExistingTables, LOGICAL_TABLES, verifyForeignKeysEnabled } from '../database/db.js';

export function getHealthStatus(db) {
  const pingRow = db.prepare('SELECT 1 AS ok').get();
  const foreignKeysEnabled = verifyForeignKeysEnabled(db);
  const existingTables = getExistingTables(db);
  const missingTables = LOGICAL_TABLES.filter((table) => !existingTables.includes(table));
  const databaseHealthy =
    pingRow?.ok === 1 && foreignKeysEnabled && missingTables.length === 0;

  return {
    status: databaseHealthy ? 'ok' : 'degraded',
    service: 'creditpath-api',
    timestamp: new Date().toISOString(),
    database: {
      status: databaseHealthy ? 'connected' : 'error',
      foreignKeysEnabled,
      tableCount: existingTables.length,
      expectedTableCount: LOGICAL_TABLES.length,
      missingTables,
    },
  };
}
