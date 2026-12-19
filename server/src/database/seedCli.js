import { getConfig } from '../config.js';
import { createDatabase } from './db.js';
import { resetDemoData, seedDemoData } from './seed.js';

const action = process.argv[2] ?? 'seed';
const config = getConfig();
const db = createDatabase(config.databasePath);

try {
  if (action === 'seed') {
    const result = seedDemoData(db);
    if (result.seeded) {
      console.log(
        `Seeded CreditPath demo profile (userId=${result.userId}, cards=${result.cardCount}, scores=${result.scoreCount}) into ${config.databasePath}`
      );
    } else {
      console.log(
        `Demo profile already exists (userId=${result.userId}). No changes made to ${config.databasePath}`
      );
    }
  } else if (action === 'reset') {
    const result = resetDemoData(db);
    console.log(
      `Reset CreditPath demo profile (userId=${result.userId}, cards=${result.cardCount}, scores=${result.scoreCount}) in ${config.databasePath}`
    );
  } else {
    console.error(`Unknown database command: "${action}". Use "seed" or "reset".`);
    process.exitCode = 1;
  }
} finally {
  db.close();
}
