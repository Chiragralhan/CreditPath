import { DEMO_USER_ID } from '../database/seed.js';
import { listCreditScores, recordCreditScore } from '../services/scoreService.js';

export function createScoreController(db) {
  return {
    list(req, res, next) {
      try {
        res.status(200).json(listCreditScores(db, DEMO_USER_ID, { bureau: req.query.bureau }));
      } catch (error) {
        next(error);
      }
    },

    create(req, res, next) {
      try {
        const result = recordCreditScore(db, DEMO_USER_ID, req.body);
        res.status(201).json(result);
      } catch (error) {
        next(error);
      }
    },
  };
}
