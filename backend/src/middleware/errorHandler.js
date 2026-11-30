const { AppError } = require('../utils/errors');

function apiNotFound(req, res) {
    res.status(404).json({ error: '요청한 API를 찾을 수 없습니다.', code: 'NOT_FOUND' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
    if (err instanceof AppError) {
        return res.status(err.status).json({ error: err.message, code: err.code, ...(err.details || {}) });
    }
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ error: '요청 데이터가 너무 큽니다.', code: 'PAYLOAD_TOO_LARGE' });
    }
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: '요청 형식이 올바르지 않습니다.', code: 'INVALID_JSON' });
    }

    console.error(err);
    res.status(500).json({ error: '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.', code: 'INTERNAL_ERROR' });
}

module.exports = { apiNotFound, errorHandler };
