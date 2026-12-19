import { Router } from 'express';
import { createActionController } from '../controllers/actionController.js';

export function createActionRouter(db) {
  const router = Router();
  const controller = createActionController(db);

  router.patch('/:id/complete', controller.complete);

  return router;
}
