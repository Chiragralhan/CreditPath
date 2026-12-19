import { getDashboardFoundationSummary } from '../services/dashboardService.js';

export function createDashboardController(db) {
  return function handleGetDashboard(_req, res, next) {
    try {
      const dashboard = getDashboardFoundationSummary(db);
      res.status(200).json(dashboard);
    } catch (error) {
      next(error);
    }
  };
}
