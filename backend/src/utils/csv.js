function escapeCell(value) {
    let text = value === null || value === undefined ? '' : String(value);
    // Neutralise spreadsheet formulas in user-provided text.
    if (/^[=+\-@\t\r]/.test(text) && typeof value !== 'number') text = `'${text}`;
    if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
    return text;
}

/** Builds a CSV string with a UTF-8 BOM so Excel opens Korean text correctly. */
function toCsv(headers, rows) {
    const lines = [headers, ...rows].map((row) => row.map(escapeCell).join(','));
    return `\uFEFF${lines.join('\r\n')}\r\n`;
}

module.exports = { toCsv };
