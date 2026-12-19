import { Router } from 'express';
import { createCardController } from '../controllers/cardController.js';

export function createCardRouter(db) {
  const router = Router();
  const controller = createCardController(db);

  router.get('/', controller.list);
  router.post('/', controller.create);
  router.put('/:id', controller.update);
  router.delete('/:id', controller.archive);

  return router;
}
