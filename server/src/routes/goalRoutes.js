import { Router } from 'express';
import { createGoalController } from '../controllers/goalController.js';

export function createGoalRouter(db) {
  const router = Router();
  const controller = createGoalController(db);

  router.post('/loan-simulation', controller.simulateLoan);
  router.get('/', controller.list);
  router.post('/', controller.create);
  router.put('/:id', controller.update);

  return router;
}
