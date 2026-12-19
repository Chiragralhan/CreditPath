import { DEMO_USER_ID } from '../database/seed.js';
import { getProgressSummary } from '../services/progressService.js';

export function createProgressController(db) {
  return {
    get(_req, res, next) {
      try {
        res.status(200).json(getProgressSummary(db, DEMO_USER_ID));
      } catch (error) {
        next(error);
      }
    },
  };
}
