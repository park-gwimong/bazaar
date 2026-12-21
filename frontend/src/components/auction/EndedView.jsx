import React from 'react';
import { formatWon } from '../../lib/format';
import Icon from '../common/Icon';
import Centered from './Centered';

export default function EndedView({ totalDonation }) {
    return (
        <Centered>
            <span className="w-20 h-20 rounded-[28px] bg-primary/10 text-primary flex items-center justify-center mb-7"><Icon name="heart" size={38} /></span>
            <span className="badge badge-blue mb-4">바자회 종료</span>
            <h1 className="section-title">함께해서 더 따뜻했어요</h1>
            <p className="section-description mb-8">마음을 나눠주신 모든 분께 감사드려요.</p>
            <div className="panel p-8 w-full max-w-md mb-6"><p className="text-sm text-gray-500 mb-2">우리가 함께 모은 기부금</p><p className="price-number text-primary">{formatWon(totalDonation)}</p><p className="text-gray-600 text-sm mt-4">정산하기에서 보낼 돈과 받을 돈을 확인해주세요.</p></div>
            <a href="/settlement" className="btn btn-primary btn-lg w-full max-w-md">정산하기</a>
            <a href="/history" className="btn btn-secondary w-full max-w-md mt-3">내 낙찰 내역 보기</a>
        </Centered>
    );
}
