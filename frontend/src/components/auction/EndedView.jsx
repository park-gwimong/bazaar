import React from 'react';
import { formatWon } from '../../lib/format';
import Centered from './Centered';

/** Shown to participants once the bazaar is over. */
export default function EndedView({ totalDonation, beneficiary, onProfile }) {
    return (
        <Centered>
            <h1 className="text-4xl font-bold mb-4">바자회가 종료되었습니다</h1>
            <p className="text-gray-400 mb-2">참여해주셔서 감사합니다!</p>
            <p className="text-gray-300 mb-8">
                모인 기부금 <b className="text-primary font-mono text-xl">{formatWon(totalDonation)}</b>
                {beneficiary && <> 은 {beneficiary}에 전달됩니다.</>}
            </p>
            <button onClick={onProfile} className="bg-primary hover:bg-red-600 text-white font-bold px-6 py-3 rounded-xl">
                내 낙찰 내역과 입금 계좌 보기
            </button>
        </Centered>
    );
}
