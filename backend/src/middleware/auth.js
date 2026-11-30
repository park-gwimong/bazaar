const { unauthorized, forbidden } = require('../utils/errors');

function requireUser(req, res, next) {
    if (!req.session || !req.session.userId) {
        return next(unauthorized('LOGIN_REQUIRED', '입장 정보가 없습니다. 다시 입장해주세요.'));
    }
    next();
}

function requireAdmin(req, res, next) {
    if (!req.session || !req.session.isAdmin) {
        return next(forbidden('ADMIN_REQUIRED', '관리자 로그인이 필요합니다.'));
    }
    next();
}

module.exports = { requireUser, requireAdmin };
