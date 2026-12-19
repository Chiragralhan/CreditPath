import { Router } from 'express';
import { createPlanController } from '../controllers/planController.js';

export function createPlanRouter(db) {
  const router = Router();
  const controller = createPlanController(db);

  router.post('/simulate', controller.simulate);
  router.post('/', controller.create);
  router.get('/', controller.list);
  router.get('/:id', controller.getById);

  return router;
}
