import { DEMO_USER_ID } from '../database/seed.js';
import { createGoal, getGoalsSummary, updateGoal } from '../services/goalService.js';
import { simulateLoanComparison } from '../services/loanCalculator.js';

export function createGoalController(db) {
  return {
    list(_req, res, next) {
      try {
        res.status(200).json(getGoalsSummary(db, DEMO_USER_ID));
      } catch (error) {
        next(error);
      }
    },

    create(req, res, next) {
      try {
        const result = createGoal(db, DEMO_USER_ID, req.body);
        res.status(201).json(result);
      } catch (error) {
        next(error);
      }
    },

    update(req, res, next) {
      try {
        const result = updateGoal(db, DEMO_USER_ID, req.params.id, req.body);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    simulateLoan(req, res, next) {
      try {
        res.status(200).json(simulateLoanComparison(req.body));
      } catch (error) {
        next(error);
      }
    },
  };
}
