//rose

export function sendApiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}
