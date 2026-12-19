import { getHealthStatus } from '../services/healthService.js';

export function createHealthController(db) {
  return function handleGetHealth(_req, res, next) {
    try {
      const health = getHealthStatus(db);
      const httpStatus = health.status === 'ok' ? 200 : 503;
      res.status(httpStatus).json(health);
    } catch (error) {
      next(error);
    }
  };
}
