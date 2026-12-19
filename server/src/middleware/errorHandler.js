export function apiNotFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body must contain valid JSON.',
      },
    });
  }

  const statusCode =
    Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error('[CreditPath API Error]', err);
  }

  const body = {
    error: {
      code: err.code ?? (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
      message: statusCode >= 500 ? 'An unexpected server error occurred.' : err.message,
    },
  };

  if (statusCode < 500 && Array.isArray(err.details) && err.details.length > 0) {
    body.error.details = err.details;
  }

  return res.status(statusCode).json(body);
}
