import React from 'react';

export default function PaymentStatusBadge({ status }) {
    if (status === 'PAID') return <span className="badge badge-green">입금 확인됨</span>;
    if (status === 'REPORTED') return <span className="badge badge-blue">확인 대기</span>;
    return <span className="badge badge-amber">입금 전</span>;
}
