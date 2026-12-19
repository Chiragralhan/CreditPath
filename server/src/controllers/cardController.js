import { DEMO_USER_ID } from '../database/seed.js';
import {
  archiveCard,
  createCard,
  listActiveCards,
  updateCard,
} from '../services/cardService.js';

export function createCardController(db) {
  return {
    list(_req, res, next) {
      try {
        res.status(200).json(listActiveCards(db, DEMO_USER_ID));
      } catch (error) {
        next(error);
      }
    },

    create(req, res, next) {
      try {
        const result = createCard(db, DEMO_USER_ID, req.body);
        res.status(201).json(result);
      } catch (error) {
        next(error);
      }
    },

    update(req, res, next) {
      try {
        const result = updateCard(db, DEMO_USER_ID, req.params.id, req.body);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    archive(req, res, next) {
      try {
        const result = archiveCard(db, DEMO_USER_ID, req.params.id);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  };
}
