import { executeDemoReset } from '../services/demoService.js';

export function createDemoController(db) {
  return {
    reset(req, res, next) {
      try {
        res.status(200).json(executeDemoReset(db, req.body));
      } catch (error) {
        next(error);
      }
    },
  };
}
