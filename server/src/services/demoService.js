import { resetDemoData } from '../database/seed.js';
import { ValidationError } from '../utils/errors.js';

export function executeDemoReset(db, payload = {}) {
  if (!payload || typeof payload !== 'object' || payload.confirm !== true) {
    throw new ValidationError(
      'Demo reset requires explicit confirmation: pass { "confirm": true }.',
      ['confirm must be boolean true to reset the demonstration profile.'],
      'RESET_CONFIRMATION_REQUIRED'
    );
  }

  const summary = resetDemoData(db);
  return {
    reset: true,
    isDemoProfile: true,
    message: 'Synthetic demonstration profile (Rahul) restored to its baseline state.',
    summary,
  };
}
