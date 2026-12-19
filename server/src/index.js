import { createApp } from './app.js';
import { getConfig } from './config.js';
import { createDatabase } from './database/db.js';
import { seedDemoData } from './database/seed.js';

const config = getConfig();
const db = createDatabase(config.databasePath);

if (config.autoSeedDemo) {
  const seedResult = seedDemoData(db);
  if (seedResult.seeded) {
    console.log(`[CreditPath] Seeded synthetic demo profile for Rahul (userId=${seedResult.userId}).`);
  }
}

const app = createApp({ db, clientDistDir: config.clientDistDir });

const server = app.listen(config.port, config.host, () => {
  console.log(
    `[CreditPath] Server listening on http://${config.host}:${config.port} (env=${config.nodeEnv})`
  );
  console.log(`[CreditPath] SQLite database: ${config.databasePath}`);
});

function shutdown(signal) {
  console.log(`[CreditPath] Received ${signal}. Closing server and database...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
