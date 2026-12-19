import { Router } from 'express';
import { createProgressController } from '../controllers/progressController.js';

export function createProgressRouter(db) {
  const router = Router();
  const controller = createProgressController(db);

  router.get('/', controller.get);

  return router;
}
