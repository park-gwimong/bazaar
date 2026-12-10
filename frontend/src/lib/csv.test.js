import { describe, expect, it } from 'vitest';
import { ITEM_CSV_TEMPLATE, csvToItems, parseCsv } from './csv';

describe('parseCsv', () => {
    it('handles a BOM, CRLF, quoted commas and escaped quotes', () => {
        const text = '﻿name,note\r\n"텀블러, 대형","그는 ""새것""이라 했다"\r\n\r\n';
        expect(parseCsv(text)).toEqual([['name', 'note'], ['텀블러, 대형', '그는 "새것"이라 했다']]);
    });
});

describe('csvToItems', () => {
    it('skips the header row and reads the template', () => {
        expect(csvToItems(ITEM_CSV_TEMPLATE)).toEqual([
            { title: '텀블러', category: '생활', provider: '홍길동', startPrice: 5000, description: '새 상품입니다' },
        ]);
    });

    it('accepts prices with thousands separators and marks invalid prices', () => {
        const [first, second] = csvToItems('머그컵,생활,김기부,"12,000"\n의자,가구,김기부,무료');
        expect(first.startPrice).toBe(12000);
        expect(second.startPrice).toBeNaN();
    });
});
