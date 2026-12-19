import { Router } from 'express';
import { createDashboardController } from '../controllers/dashboardController.js';

export function createDashboardRouter(db) {
  const router = Router();
  router.get('/', createDashboardController(db));
  return router;
}
