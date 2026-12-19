import { DEMO_USER_ID } from '../database/seed.js';
import {
  getRepaymentPlanById,
  listRepaymentPlans,
  saveRepaymentPlan,
  simulateRepaymentPlans,
} from '../services/planService.js';

export function createPlanController(db) {
  return {
    simulate(req, res, next) {
      try {
        res.status(200).json(simulateRepaymentPlans(db, DEMO_USER_ID, req.body));
      } catch (error) {
        next(error);
      }
    },

    create(req, res, next) {
      try {
        const result = saveRepaymentPlan(db, DEMO_USER_ID, req.body);
        res.status(201).json(result);
      } catch (error) {
        next(error);
      }
    },

    list(_req, res, next) {
      try {
        res.status(200).json(listRepaymentPlans(db, DEMO_USER_ID));
      } catch (error) {
        next(error);
      }
    },

    getById(req, res, next) {
      try {
        res.status(200).json(getRepaymentPlanById(db, DEMO_USER_ID, req.params.id));
      } catch (error) {
        next(error);
      }
    },
  };
}
