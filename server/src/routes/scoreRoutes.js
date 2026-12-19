import { Router } from 'express';
import { createScoreController } from '../controllers/scoreController.js';

export function createScoreRouter(db) {
  const router = Router();
  const controller = createScoreController(db);

  router.get('/', controller.list);
  router.post('/', controller.create);

  return router;
}
