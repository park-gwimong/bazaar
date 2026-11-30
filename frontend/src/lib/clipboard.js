/** Copies text, with a fallback for plain-HTTP pages where the Clipboard API is unavailable. */
export function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
    }

    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    return new Promise((resolve, reject) => {
        const ok = document.execCommand('copy');
        textArea.remove();
        ok ? resolve() : reject(new Error('copy failed'));
    });
}
