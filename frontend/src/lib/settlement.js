/** Shared-beneficiary winnings use one account; self donations remain separate by donor. */
export function groupWinsByPaymentDestination(items) {
    const groups = new Map();
    for (const item of items) {
        const shared = item.donor?.donationMode === 'BENEFICIARY';
        const key = shared ? 'designated-beneficiary' : item.donor?.id ? `donor:${item.donor.id}` : `provider:${item.provider || ''}`;
        if (!groups.has(key)) groups.set(key, { key, donor: item.donor, name: shared ? '바자회 지정 기부처' : item.donor?.name || item.provider || '기부자 정보 확인 중', items: [], total: 0, unpaid: 0 });
        const group = groups.get(key);
        const amount = item.finalPrice ?? item.price ?? 0;
        group.items.push(item);
        group.total += amount;
        if (!item.paid) group.unpaid += amount;
    }
    return [...groups.values()];
}
