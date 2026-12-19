import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { apiNotFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { createActionRouter } from './routes/actionRoutes.js';
import { createCardRouter } from './routes/cardRoutes.js';
import { createDashboardRouter } from './routes/dashboardRoutes.js';
import { createDemoRouter } from './routes/demoRoutes.js';
import { createGoalRouter } from './routes/goalRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createPlanRouter } from './routes/planRoutes.js';
import { createProgressRouter } from './routes/progressRoutes.js';
import { createScoreRouter } from './routes/scoreRoutes.js';

export function createApp({ db, clientDistDir }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  // API routes
  app.use('/api/health', createHealthRouter(db));
  app.use('/api/dashboard', createDashboardRouter(db));
  app.use('/api/cards', createCardRouter(db));
  app.use('/api/plans', createPlanRouter(db));
  app.use('/api/actions', createActionRouter(db));
  app.use('/api/scores', createScoreRouter(db));
  app.use('/api/goals', createGoalRouter(db));
  app.use('/api/progress', createProgressRouter(db));
  app.use('/api/demo', createDemoRouter(db));

  // Ensure unknown API routes always return JSON 404 and never fall through to SPA index.html
  app.use('/api', apiNotFoundHandler);

  // Serve built React frontend in production / when build artifacts exist
  const indexHtmlPath = clientDistDir ? path.join(clientDistDir, 'index.html') : null;
  if (indexHtmlPath && fs.existsSync(indexHtmlPath)) {
    app.use(express.static(clientDistDir));

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        return apiNotFoundHandler(req, res);
      }
      return res.sendFile(indexHtmlPath, (err) => {
        if (err) {
          next(err);
        }
      });
    });
  }

  app.use(errorHandler);

  return app;
}
