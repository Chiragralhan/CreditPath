import { DEMO_USER_ID } from '../database/seed.js';
import { completeRepaymentAction } from '../services/planService.js';

export function createActionController(db) {
  return {
    complete(req, res, next) {
      try {
        const result = completeRepaymentAction(db, DEMO_USER_ID, req.params.id);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  };
}
