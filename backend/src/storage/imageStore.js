const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { MAX_IMAGE_BYTES } = require('../constants');
const { badRequest } = require('../utils/errors');

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

/** Checks the file signature so the content matches the declared type. */
const matchesSignature = (type, buf) => {
    if (type === 'jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (type === 'png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (type === 'webp') return buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
    return false;
};

/** Stores item images on disk under random file names. */
function createImageStore(uploadDir) {
    fs.mkdirSync(uploadDir, { recursive: true });

    return {
        dir: uploadDir,

        /** Saves a `data:image/...;base64,` URL and returns the stored file name. */
        save(dataUrl) {
            const match = DATA_URL.exec(String(dataUrl || ''));
            if (!match) throw badRequest('IMAGE_INVALID', 'JPG, PNG, WEBP 이미지만 등록할 수 있습니다.');

            const [, type, base64] = match;
            const buffer = Buffer.from(base64, 'base64');
            if (buffer.length > MAX_IMAGE_BYTES) throw badRequest('IMAGE_TOO_LARGE', '이미지는 2MB 이하만 등록할 수 있습니다.');
            if (!matchesSignature(type, buffer)) throw badRequest('IMAGE_INVALID', '이미지 파일이 손상되었거나 형식이 올바르지 않습니다.');

            const fileName = `${crypto.randomUUID()}.${type === 'jpeg' ? 'jpg' : type}`;
            fs.writeFileSync(path.join(uploadDir, fileName), buffer);
            return fileName;
        },

        remove(fileName) {
            if (!fileName) return;
            fs.rmSync(path.join(uploadDir, path.basename(fileName)), { force: true });
        },
    };
}

module.exports = { createImageStore };
