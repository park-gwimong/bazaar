/**
 * Shrinks a photo in the browser and returns it as a JPEG data URL.
 * Phone photos are several MB; items only need to look good on a phone screen.
 */
export function resizeImage(file, maxSize = 1200, quality = 0.85) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(image.width * scale);
            canvas.height = Math.round(image.height * scale);
            const context = canvas.getContext('2d');
            // JPEG has no transparency: paint a white background first.
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/jpeg', quality));
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('이미지를 읽을 수 없습니다.'));
        };
        image.src = url;
    });
}
