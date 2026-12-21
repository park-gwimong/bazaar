import { describe, expect, it } from 'vitest';
import { groupReceiptsByBuyer, groupWinsByPaymentDestination } from './settlement';

describe('groupWinsByPaymentDestination', () => {
    it('separates amounts to send from amounts waiting for confirmation', () => {
        const groups = groupWinsByPaymentDestination([
            { donor: { id: 1, donationMode: 'BENEFICIARY' }, status: 'UNPAID', finalPrice: 10000 },
            { donor: { id: 2, donationMode: 'BENEFICIARY' }, status: 'REPORTED', finalPrice: 20000 },
            { donor: { id: 2, donationMode: 'BENEFICIARY' }, status: 'PAID', finalPrice: 5000 },
        ]);
        expect(groups).toHaveLength(1);
        expect(groups[0]).toMatchObject({ total: 35000, due: 10000, reported: 20000, unpaid: 30000 });
    });

    it('keeps the admin totals separate by donor', () => {
        const groups = groupWinsByPaymentDestination([
            { donor: { id: 1, donationMode: 'SELF' }, price: 10000, paid: true },
            { donor: { id: 2, donationMode: 'SELF' }, price: 20000, paid: false },
        ]);
        expect(groups.map(({ total, unpaid }) => [total, unpaid])).toEqual([[10000, 0], [20000, 20000]]);
    });
});

describe('groupReceiptsByBuyer', () => {
    it('puts buyers waiting for confirmation first', () => {
        const receipts = [
            { buyerName: '나래', own: false, price: 5000, status: 'PAID' },
            { buyerName: '다온', own: false, price: 7000, status: 'UNPAID' },
            { buyerName: '가람', own: true, price: 10000, status: 'UNPAID' },
            { buyerName: '가람', own: true, price: 20000, status: 'REPORTED' },
        ];
        const groups = groupReceiptsByBuyer(receipts);
        expect(groups.map((group) => group.buyerName)).toEqual(['가람', '다온', '나래']);
        expect(groups[0]).toMatchObject({ own: true, unpaid: 30000, reported: 20000, items: receipts.slice(2) });
        expect(groups[2].unpaid).toBe(0);
    });
});
