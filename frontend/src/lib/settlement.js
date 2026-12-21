/** Shared-beneficiary winnings use one account; self donations remain separate by donor. */
export function groupWinsByPaymentDestination(items) {
    const groups = new Map();
    for (const item of items) {
        const shared = item.donor?.donationMode === 'BENEFICIARY';
        const key = shared ? 'designated-beneficiary' : item.donor?.id ? `donor:${item.donor.id}` : `provider:${item.provider || ''}`;
        if (!groups.has(key)) groups.set(key, {
            key, donor: item.donor, name: shared ? '바자회 지정 기부처' : item.donor?.name || item.provider || '기부자 정보 확인 중',
            items: [], total: 0, unpaid: 0, due: 0, reported: 0,
        });
        const group = groups.get(key);
        const amount = item.finalPrice ?? item.price ?? 0;
        const status = item.status ?? (item.paid ? 'PAID' : 'UNPAID');
        group.items.push(item);
        group.total += amount;
        if (status !== 'PAID') group.unpaid += amount;
        if (status === 'UNPAID') group.due += amount;
        if (status === 'REPORTED') group.reported += amount;
    }
    return [...groups.values()];
}

export function groupReceiptsByBuyer(receipts) {
    const groups = new Map();
    for (const item of receipts) {
        const key = item.buyerName;
        if (!groups.has(key)) groups.set(key, {
            key, buyerName: item.buyerName, own: item.own, items: [], unpaid: 0, reported: 0,
        });
        const group = groups.get(key);
        group.items.push(item);
        if (item.status !== 'PAID') group.unpaid += item.price;
        if (item.status === 'REPORTED') group.reported += item.price;
    }
    const priority = ({ items }) => {
        if (items.some((item) => item.status === 'REPORTED')) return 0;
        return items.some((item) => item.status === 'UNPAID') ? 1 : 2;
    };
    return [...groups.values()].sort((a, b) => priority(a) - priority(b));
}
