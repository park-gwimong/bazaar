const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { MAX_IMAGE_BYTES, MAX_ITEM_IMAGES } = require('../constants');
const { badRequest } = require('../utils/errors');

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
/** A photo the item already has, as the client received it in `images`. */
const STORED_URL = /^\/uploads\/([A-Za-z0-9-]+\.(?:jpg|png|webp))$/;

/** Checks the file signature so the content matches the declared type. */
const matchesSignature = (type, buf) => {
    if (type === 'jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (type === 'png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (type === 'webp') return buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
    return false;
};

/** Validates a `data:image/...;base64,` URL and returns its type and bytes. */
const decode = (dataUrl) => {
    const match = DATA_URL.exec(String(dataUrl || ''));
    if (!match) throw badRequest('IMAGE_INVALID', 'JPG, PNG, WEBP 이미지만 등록할 수 있습니다.');
    const [, type, base64] = match;
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length > MAX_IMAGE_BYTES) throw badRequest('IMAGE_TOO_LARGE', '이미지는 2MB 이하만 등록할 수 있습니다.');
    if (!matchesSignature(type, buffer)) throw badRequest('IMAGE_INVALID', '이미지 파일이 손상되었거나 형식이 올바르지 않습니다.');
    return { type, buffer };
};

/** Stores item images on disk under random file names. */
function createImageStore(uploadDir) {
    fs.mkdirSync(uploadDir, { recursive: true });

    const write = ({ type, buffer }) => {
        const fileName = `${crypto.randomUUID()}.${type === 'jpeg' ? 'jpg' : type}`;
        fs.writeFileSync(path.join(uploadDir, fileName), buffer);
        return fileName;
    };
    const remove = (fileName) => {
        if (!fileName) return;
        fs.rmSync(path.join(uploadDir, path.basename(fileName)), { force: true });
    };
    const removeAll = (fileNames = []) => fileNames.forEach(remove);

    /**
     * Turns a request's ordered photo list into file names: data URLs are saved as new files,
     * `/uploads/...` URLs name files the item already has (the model checks that they do).
     * Every entry is validated before anything is written.
     */
    const saveList = (images) => {
        if (!Array.isArray(images)) throw badRequest('IMAGES_INVALID', '사진 목록이 올바르지 않습니다.');
        if (images.length > MAX_ITEM_IMAGES) throw badRequest('IMAGES_TOO_MANY', `사진은 ${MAX_ITEM_IMAGES}장까지 등록할 수 있습니다.`);
        const entries = images.map((entry) => {
            const stored = STORED_URL.exec(String(entry ?? ''));
            return stored ? { existing: stored[1] } : { image: decode(entry) };
        });
        const created = [];
        try {
            const files = entries.map((entry) => {
                if (entry.existing) return entry.existing;
                const fileName = write(entry.image);
                created.push(fileName);
                return fileName;
            });
            return { files, created };
        } catch (err) {
            removeAll(created);
            throw err;
        }
    };

    return {
        dir: uploadDir,
        remove,
        removeAll,
        saveList,

        /**
         * Saves the request's new photos, runs `write(stored)` with them, then deletes whichever files ended up unused:
         * the new files when `write` throws, otherwise the `removedImages` it returns.
         * `images` undefined means "leave the photos alone" and passes `null`.
         */
        withImageList(images, writeItem) {
            const stored = images === undefined ? null : saveList(images);
            let result;
            try {
                result = writeItem(stored);
            } catch (err) {
                if (stored) removeAll(stored.created);
                throw err;
            }
            removeAll(result?.removedImages);
            return result;
        },
    };
}

module.exports = { createImageStore };
