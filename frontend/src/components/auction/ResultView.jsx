import React from 'react';
import { formatWon } from '../../lib/format';
import Icon from '../common/Icon';
import Centered from './Centered';

export default function ResultView({ result, user }) {
    const { item, auction, winner } = result;
    const won = winner?.id === user.id;
    return (
        <Centered>
            <span className="w-20 h-20 rounded-[28px] bg-primary/10 text-primary flex items-center justify-center mb-6"><Icon name={winner ? 'trophy' : 'gift'} size={38} /></span>
            <span className={`badge mb-4 ${won ? 'badge-green' : ''}`}>{won ? '낙찰 완료' : winner ? '경매 종료' : '유찰'}</span>
            <h1 className="section-title">{won ? '축하해요, 나눔의 주인공!' : winner ? '또 하나의 마음이 이어졌어요' : '다음 만남을 기다릴게요'}</h1>
            <p className="section-description mb-8">{won ? '소중한 참여가 따뜻한 나눔이 되었어요.' : winner ? '다음 경매에서도 나눔을 이어가요.' : '입찰자가 없어 이번 물품은 유찰되었어요.'}</p>
            <div className="panel p-7 w-full max-w-md text-left">
                <p className="text-sm text-gray-500 mb-2">이번 경매 물품</p><h2 className="text-2xl font-bold mb-6">{item.title}</h2>
                {winner && <dl className="space-y-4 border-t border-gray-100 pt-5"><div className="flex justify-between gap-4"><dt className="text-gray-500">낙찰자</dt><dd className="font-semibold break-all">{winner.name}{won && <span className="badge badge-blue ml-2">나</span>}</dd></div><div className="flex justify-between gap-4 items-center"><dt className="text-gray-500 shrink-0">낙찰 금액</dt><dd className="text-2xl text-primary font-bold font-mono break-all">{formatWon(auction.finalPrice)}</dd></div></dl>}
            </div>
            {won ? <a href="/history" className="btn btn-primary mt-6">낙찰 내역과 입금 계좌 보기</a> : <p className="mt-6 text-gray-500 text-sm">다음 경매가 준비되면 자동으로 안내해 드릴게요.</p>}
        </Centered>
    );
}
