//rose
//Small error handler for use in my other files
export function sendApiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}
