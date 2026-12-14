function sendError(res, statusCode, message) {
  return res.status(statusCode).json({ error: message });
}

function sendSuccess(res, data, statusCode = 200) {
  return res.status(statusCode).json(data);
}

module.exports = { sendError, sendSuccess };
