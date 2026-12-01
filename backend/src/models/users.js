const { NAME_MAX_LENGTH, PIN_PATTERN } = require('../constants');
const { hashPin, verifyPin } = require('../utils/crypto');
const { badRequest, unauthorized, conflict, notFound } = require('../utils/errors');

const normalizeName = (name) => {
    const clean = String(name ?? '').trim().replace(/\s+/g, ' ');
    if (!clean) throw badRequest('NAME_REQUIRED', '이름을 입력해주세요.');
    if (clean.length > NAME_MAX_LENGTH) {
        throw badRequest('NAME_TOO_LONG', `이름은 ${NAME_MAX_LENGTH}자 이내로 입력해주세요.`);
    }
    return clean;
};

const toPublic = (row) => (row ? { id: row.id, name: row.name } : null);
const normalizePin = (rawPin) => {
    const pin = String(rawPin ?? '');
    if (!PIN_PATTERN.test(pin)) throw badRequest('PIN_INVALID', 'PIN은 숫자 4자리로 입력해주세요.');
    return pin;
};

module.exports = (db) => ({
    get(id) {
        return toPublic(db.prepare('SELECT id, name FROM users WHERE id = ?').get(id));
    },

    register(rawName, rawPin) {
        const name = normalizeName(rawName);
        const pin = normalizePin(rawPin);
        if (db.prepare('SELECT 1 FROM users WHERE name = ?').get(name)) {
            throw conflict('NAME_TAKEN', '이미 등록된 이름이에요. 기존 계정으로 로그인하거나, 동명이인이라면 이름 뒤에 소속을 붙여주세요.');
        }
        const result = db.prepare('INSERT INTO users (name, pin_hash) VALUES (?, ?)').run(name, hashPin(pin));
        return { id: Number(result.lastInsertRowid), name };
    },

    /**
     * Enter the bazaar with a name and a 4-digit PIN.
     * - New name: registers it with the PIN.
     * - Known name: the PIN must match (this is how you get back in from another device).
     * - Known name without a PIN (created before PINs existed, or reset by an admin): claims it.
     */
    enter(rawName, rawPin, { allowCreate = true } = {}) {
        const name = normalizeName(rawName);
        const pin = normalizePin(rawPin);

        const existing = db.prepare('SELECT * FROM users WHERE name = ?').get(name);
        if (!existing) {
            if (!allowCreate) throw unauthorized('ACCOUNT_NOT_FOUND', '등록된 이름이 없어요. 처음이라면 먼저 등록해주세요.');
            const result = db.prepare('INSERT INTO users (name, pin_hash) VALUES (?, ?)').run(name, hashPin(pin));
            return { user: { id: Number(result.lastInsertRowid), name }, created: true };
        }

        if (!existing.pin_hash) {
            db.prepare('UPDATE users SET pin_hash = ? WHERE id = ?').run(hashPin(pin), existing.id);
            return { user: toPublic(existing), created: false };
        }

        if (!verifyPin(pin, existing.pin_hash)) {
            throw unauthorized(
                'PIN_MISMATCH',
                '이미 등록된 이름이며 PIN이 일치하지 않습니다. 동명이인이라면 이름 뒤에 소속이나 숫자를 붙여주세요.'
            );
        }
        return { user: toPublic(existing), created: false };
    },

    rename(id, rawName) {
        const name = normalizeName(rawName);
        const taken = db.prepare('SELECT id FROM users WHERE name = ? AND id != ?').get(name, id);
        if (taken) throw conflict('NAME_TAKEN', '이미 사용 중인 이름입니다.');
        db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, id);
        return name;
    },

    /** Admin: clear the PIN so the owner can set a new one on their next entry. */
    resetPin(id) {
        const result = db.prepare('UPDATE users SET pin_hash = NULL WHERE id = ?').run(id);
        if (result.changes === 0) throw notFound('USER_NOT_FOUND', '참가자를 찾을 수 없습니다.');
    },
});
