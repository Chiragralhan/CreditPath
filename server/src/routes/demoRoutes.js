import { Router } from 'express';
import { createDemoController } from '../controllers/demoController.js';

export function createDemoRouter(db) {
  const router = Router();
  const controller = createDemoController(db);

  router.post('/reset', controller.reset);

  return router;
}
