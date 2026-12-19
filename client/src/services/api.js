const API_BASE_URL = '/api';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details = [] } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function requestJson(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
      ...options,
    });
  } catch (networkError) {
    if (networkError?.name === 'AbortError') {
      throw networkError;
    }
    throw new ApiError(
      'Unable to reach the CreditPath server. Confirm the backend is running on localhost:5000 and try again.',
      { code: 'NETWORK_ERROR' }
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  let payload = null;
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      throw new ApiError('Received an unreadable response from the server.', {
        status: response.status,
        code: 'INVALID_RESPONSE',
      });
    }
  } else if (response.ok) {
    throw new ApiError('Expected JSON data from the server but received a different format.', {
      status: response.status,
      code: 'INVALID_RESPONSE',
    });
  }

  if (!response.ok) {
    const message =
      payload?.error?.message ??
      `Request failed with status ${response.status}${response.statusText ? ` ${response.statusText}` : ''}.`;
    throw new ApiError(message, {
      status: response.status,
      code: payload?.error?.code ?? 'REQUEST_FAILED',
      details: Array.isArray(payload?.error?.details) ? payload.error.details : [],
    });
  }

  return payload;
}

export function fetchHealth(signal) {
  return requestJson('/health', { signal });
}

export function fetchDashboard(signal) {
  return requestJson('/dashboard', { signal });
}

export function fetchCards(signal) {
  return requestJson('/cards', { signal });
}

export function createCard(cardPayload) {
  return requestJson('/cards', {
    method: 'POST',
    body: JSON.stringify(cardPayload),
  });
}

export function updateCard(cardId, cardPayload) {
  return requestJson(`/cards/${cardId}`, {
    method: 'PUT',
    body: JSON.stringify(cardPayload),
  });
}

export function archiveCard(cardId) {
  return requestJson(`/cards/${cardId}`, {
    method: 'DELETE',
  });
}

export function resetDemoProfile() {
  return requestJson('/demo/reset', {
    method: 'POST',
    body: JSON.stringify({ confirm: true }),
  });
}

export function simulatePlans({ budget, strategy, evaluationDate } = {}, signal) {
  const body = { budget };
  if (strategy) body.strategy = strategy;
  if (evaluationDate) body.evaluationDate = evaluationDate;

  return requestJson('/plans/simulate', {
    method: 'POST',
    body: JSON.stringify(body),
    signal,
  });
}

export function savePlan({
  budget,
  strategy,
  expectedPortfolioVersion,
  replaceActivePlan = false,
  evaluationDate,
}) {
  const body = {
    budget,
    strategy,
    expectedPortfolioVersion,
    replaceActivePlan,
  };
  if (evaluationDate) body.evaluationDate = evaluationDate;

  return requestJson('/plans', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchPlans(signal) {
  return requestJson('/plans', { signal });
}

export function fetchPlanById(planId, signal) {
  return requestJson(`/plans/${planId}`, { signal });
}

export function completeAction(actionId) {
  return requestJson(`/actions/${actionId}/complete`, {
    method: 'PATCH',
  });
}

export function fetchGoals(signal) {
  return requestJson('/goals', { signal });
}

export function createGoal(goalPayload) {
  return requestJson('/goals', {
    method: 'POST',
    body: JSON.stringify(goalPayload),
  });
}

export function updateGoal(goalId, goalPayload) {
  return requestJson(`/goals/${goalId}`, {
    method: 'PUT',
    body: JSON.stringify(goalPayload),
  });
}

export function simulateLoan(payload, signal) {
  return requestJson('/goals/loan-simulation', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function fetchProgress(signal) {
  return requestJson('/progress', { signal });
}

export function fetchScores(bureau = null, signal) {
  const query = bureau ? `?bureau=${encodeURIComponent(bureau)}` : '';
  return requestJson(`/scores${query}`, { signal });
}

export function recordScore({ score, bureau, recordedDate }) {
  return requestJson('/scores', {
    method: 'POST',
    body: JSON.stringify({ score, bureau, recordedDate }),
  });
}
