// Fictional, browser-only examples. Never read or write the live API or storage.
export const DEMO_USER = { id: 1, name: '체험 참여자' };
export const DEMO_RULES = { bidIncrement: 1000, maxBidAmount: 999999, clockOffset: 0 };
export const DEMO_DONOR = { id: 10, name: '샘플 기부자', donationMode: 'SELF', bankAccount: { bank: '샘플은행', account: '체험용-계좌-001', holder: '샘플 기부자' } };
const beneficiary = { id: 11, name: '샘플 나눔이', donationMode: 'BENEFICIARY', beneficiary: '함께나눔 (샘플 기부처)', bankAccount: { bank: '샘플은행', account: '체험용-공통-계좌', holder: '함께나눔 (샘플)' } };
export const DEMO_ITEMS = [
    { id: 1, title: '무선 헤드폰', category: '전자기기', provider: '샘플 나눔이', startPrice: 15000, description: '집중이 필요한 순간에 함께할 헤드폰이에요. 구성품과 사용 상태를 이렇게 소개해요.', imageUrl: '/demo/headphones.svg', status: 'RUNNING' },
    { id: 2, title: '주말을 위한 책 세트', category: '도서', provider: '샘플 기부자', startPrice: 5000, description: '마음을 쉬게 하는 책 세 권을 나눠요. 물품 설명과 사진은 모두 체험용 예시예요.', imageUrl: '/demo/books.svg', status: 'CLOSED' },
    { id: 3, title: '파란 머그컵', category: '생활', provider: '샘플 나눔이', startPrice: 3000, description: '따뜻한 차 한 잔을 담을 머그컵이에요. 실제 판매·기부 물품이 아닌 샘플이에요.', imageUrl: '/demo/mug.svg', status: 'STANDBY' },
];
export function createDemoAuction() {
    return { id: 'demo-auction', endsAt: null, closed: false, bids: [{ userId: 2, userName: '샘플 서연', amount: 20000 }, { userId: 3, userName: '샘플 도윤', amount: 18000 }] };
}
const unpaid = { status: 'UNPAID', paid: false, returned: false, canReport: true };
export function createDemoWins() {
    return [
        { ...unpaid, confirmerRole: 'DONOR', auctionId: 'sample-book', title: '주말을 위한 책 세트', provider: DEMO_DONOR.name, donor: DEMO_DONOR, finalPrice: 12000, endTime: '2026-12-01T05:00:00Z' },
        { ...unpaid, confirmerRole: 'MANAGER', auctionId: 'sample-mug', title: '파란 머그컵', provider: beneficiary.name, donor: beneficiary, finalPrice: 7000, endTime: '2026-12-01T05:05:00Z' },
        { status: 'PAID', paid: true, returned: false, canReport: false, confirmerRole: 'MANAGER', auctionId: 'sample-bag', title: '가벼운 에코백', provider: '샘플 지우', donor: { ...beneficiary, id: 12, name: '샘플 지우' }, finalPrice: 8000, endTime: '2026-12-01T05:10:00Z' },
    ];
}
export function placeDemoBid(auction, amount, now = Date.now()) {
    const fail = (code, message) => { throw { response: { data: { code, error: message } } }; };
    if (auction.closed || !auction.endsAt || now >= Date.parse(auction.endsAt)) fail('AUCTION_CLOSED', '체험 경매가 끝났어요. 다시 체험하기를 눌러주세요.');
    const minimum = (auction.bids[0]?.amount || DEMO_ITEMS[0].startPrice) + DEMO_RULES.bidIncrement;
    if (!Number.isInteger(amount) || amount < minimum || amount > DEMO_RULES.maxBidAmount) fail('BID_TOO_LOW', '화면에 안내된 최소·최대 입찰 금액을 확인해주세요.');
    const extended = Date.parse(auction.endsAt) - now <= 5000;
    return { ...auction, endsAt: extended ? new Date(Date.parse(auction.endsAt) + 5000).toISOString() : auction.endsAt, bids: [{ userId: DEMO_USER.id, userName: DEMO_USER.name, amount }, ...auction.bids.filter((bid) => bid.userId !== DEMO_USER.id)] };
}
export function demoWinning(auction) {
    if (auction.bids[0]?.userId !== DEMO_USER.id) return null;
    return { ...unpaid, confirmerRole: 'MANAGER', auctionId: auction.id, title: DEMO_ITEMS[0].title, provider: beneficiary.name, donor: beneficiary, finalPrice: auction.bids[0].amount, endTime: new Date().toISOString() };
}
