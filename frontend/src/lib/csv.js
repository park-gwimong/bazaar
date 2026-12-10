/** Parses CSV text into rows of cells. Handles quoted cells, escaped quotes, CRLF and a BOM. */
export function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    const source = text.replace(/^\uFEFF/, '');

    for (let i = 0; i < source.length; i++) {
        const char = source[i];
        if (quoted) {
            if (char === '"' && source[i + 1] === '"') {
                cell += '"';
                i++;
            } else if (char === '"') {
                quoted = false;
            } else {
                cell += char;
            }
        } else if (char === '"') {
            quoted = true;
        } else if (char === ',') {
            row.push(cell);
            cell = '';
        } else if (char === '\n' || char === '\r') {
            if (char === '\r' && source[i + 1] === '\n') i++;
            row.push(cell);
            rows.push(row);
            row = [];
            cell = '';
        } else {
            cell += char;
        }
    }
    row.push(cell);
    rows.push(row);

    return rows.map((cells) => cells.map((value) => value.trim())).filter((cells) => cells.some(Boolean));
}

export const ITEM_CSV_TEMPLATE = 'name,category,donator,start_price,description\n텀블러,생활,홍길동,5000,새 상품입니다\n';

/**
 * Turns CSV rows into items. Columns: name, category, donator, start_price, description (optional).
 * A first row whose price column is not a number is treated as the header and skipped.
 */
export function csvToItems(text) {
    const rows = parseCsv(text);
    const isNumber = (value) => /^\d+$/.test(String(value || '').replace(/,/g, ''));
    const body = rows.length > 0 && !isNumber(rows[0][3]) ? rows.slice(1) : rows;

    return body.map(([title, category, provider, startPrice, description]) => ({
        title,
        category,
        provider,
        startPrice: isNumber(startPrice) ? parseInt(String(startPrice).replace(/,/g, ''), 10) : NaN,
        description,
    }));
}
