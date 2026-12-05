/** An error that is safe to show to the user, with the HTTP status to send. */
export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Express error handler: every error becomes `{ error: "readable message" }`. */
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: `Upload failed: ${err.message}` });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
}
