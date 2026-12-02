import React from 'react';
import EnterForm from '../components/landing/EnterForm';
import ItemCatalog from '../components/landing/ItemCatalog';
import GiftIllustration from '../components/landing/GiftIllustration';
import Icon from '../components/common/Icon';
import useCountdown from '../hooks/useCountdown';
import { formatStartCountdown, parseServerDate } from '../lib/format';

/** "2026년 12월 21일 (월) 오후 3:00" in the viewer's time zone. */
const formatStartTime = (value) => {
    const date = parseServerDate(value);
    if (!date) return '';
    const day = date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
    const weekday = date.toLocaleDateString('ko-KR', { weekday: 'short' });
    const time = date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
    return `${day} (${weekday}) ${time}`;
};

export default function LandingPage({ state, onEntered }) {
    const { bazaarStatus, eventTitle, startTime, clockOffset } = state;
    const scheduled = bazaarStatus === 'SCHEDULED';
    const ended = bazaarStatus === 'ENDED';
    const untilStart = useCountdown(scheduled ? startTime : null, clockOffset);
    const countdown = formatStartCountdown(untilStart);
    const startLabel = formatStartTime(startTime);

    return (
            <main id="main" className="page-container">
                <section className="landing-hero" aria-labelledby="event-title">
                    <div className="relative min-w-0 pb-24 sm:pb-28">
                        <p className="text-primary font-semibold text-sm mb-5 break-words">{eventTitle}</p>
                        <h1 id="event-title" className="hero-title">마음을 나누면,<br /><span className="text-primary">가치가 더해져요.</span></h1>
                        <p className="text-gray-500 mt-5 text-base sm:text-lg leading-relaxed">누군가의 소중한 물건이<br />또 다른 누군가에게 따뜻한 선물이 되도록.</p>
                        <GiftIllustration />
                    </div>

                    <section id="join" className="panel entry-panel" aria-labelledby="entry-title">
                        <span className={`badge mb-4 ${scheduled ? 'badge-blue' : ended ? '' : 'badge-green'}`}>
                            <Icon name={scheduled ? 'calendar' : ended ? 'check' : 'heart'} size={14} />
                            {scheduled ? '함께할 시간을 기다리고 있어요' : ended ? '따뜻한 나눔을 마쳤어요' : '지금 바자회가 열렸어요'}
                        </span>
                        <h2 id="entry-title" className="text-xl sm:text-2xl font-bold mb-2 break-words">{state.currentUser ? `${state.currentUser.name} 님, 반가워요` : scheduled ? '미리 등록하고 함께해요' : ended ? '함께해 주셔서 고마워요' : '나눔에 함께해요'}</h2>
                        {scheduled && (
                            <>
                                <p className="text-sm text-gray-500">바자회 시작까지 남은 시간</p>
                                {!startLabel ? <p className="font-semibold my-5">시작 시간을 준비하고 있어요</p> : untilStart > 0 ? (
                                    <div className="my-5" role="timer" aria-label={`바자회 시작까지 총 ${countdown} 남음`}>
                                        <p className="countdown-clock"><span className="text-base text-gray-500 font-medium mr-2">총</span>{countdown}</p>
                                    </div>
                                ) : <div className="my-5"><p className="text-2xl font-bold">곧 시작합니다</p><p className="text-sm text-gray-500 mt-2">운영진이 바자회를 열면 경매가 시작돼요.</p></div>}
                                {startLabel && <div className="flex items-start gap-2 text-sm text-gray-600 border-t border-gray-100 pt-4"><Icon name="calendar" size={18} className="shrink-0 mt-0.5" /><div><p className="text-xs text-gray-500 mb-1">시작 예정</p><time dateTime={startTime}>{startLabel}</time></div></div>}
                            </>
                        )}
                        {state.currentUser ? <div className="mt-5 space-y-3">
                            <p className="text-sm text-gray-500">{scheduled ? '기부 물품을 둘러보고 나눔을 준비해보세요. 기부자는 행사 전에도 물품을 직접 등록할 수 있어요.' : ended ? '낙찰 내역에서 입금할 금액과 계좌, 입금 확인 상태를 확인해주세요.' : '경매가 진행 중이에요. 마음에 드는 물품에 입찰하고 나눔에 함께해요.'}</p>
                            <a className="btn btn-primary btn-lg w-full" href={scheduled ? '/items/mine' : ended ? '/history' : '/auction'}>{scheduled ? '내 기부 물품 · 등록' : ended ? '내 낙찰 내역 보기' : '지금 경매 참여하기'}<Icon name="arrow-right" size={19} /></a>
                            <a href="/items" className="btn btn-secondary w-full">기부 물품 둘러보기</a>
                        </div> : <div className="mt-5">
                            <p className="text-sm text-gray-500 mb-5">{ended ? '등록한 계정으로 낙찰 내역을 확인하세요.' : '이름과 숫자 4자리 PIN으로 간편하게 등록해요.'}</p>
                            <EnterForm ended={ended} designatedBeneficiaryName={state.designatedBeneficiaryName} onEntered={onEntered} />
                        </div>}
                    </section>
                </section>

                <aside className="learning-invite">
                    <div className="flex items-start gap-3"><Icon name="book" size={24} className="text-primary shrink-0" /><div><p className="font-bold">처음이라면, 먼저 연습해보세요</p><p className="text-sm text-gray-500 mt-1">샘플로 입찰해보고 나눔을 준비할 수 있어요.</p></div></div>
                    <div className="flex flex-wrap gap-2"><a href="/guide" className="btn btn-secondary">사용자 가이드</a><a href="/demo" className="btn btn-soft">샘플 체험<Icon name="arrow-right" size={17} /></a></div>
                </aside>

                <aside className="donation-note">
                    <span className="w-11 h-11 rounded-2xl bg-white text-primary flex items-center justify-center shrink-0"><Icon name="heart" size={23} /></span>
                    <div>
                        <p className="font-semibold text-gray-800">작은 참여가 모여, 더 큰 마음으로</p>
                        <p className="text-sm text-gray-600 mt-1">물품을 나누고 경매에 참여하며 따뜻한 나눔을 함께해요.</p>
                    </div>
                </aside>

                <section id="items" className="catalog" aria-labelledby="items-title">
                    <div className="flex justify-between items-end gap-4 mb-6">
                        <div><h2 id="items-title" className="section-title">어떤 물건을 만나볼까요?</h2><p className="section-description">마음이 담긴 기부 물품을 미리 둘러보세요.</p></div>
                        <span className="badge shrink-0 hidden sm:inline-flex"><Icon name="gift" size={14} /> 기부 경매</span>
                    </div>
                    <ItemCatalog preview />
                </section>

                <section id="how-to" className="border-t border-gray-200 py-10 sm:py-12" aria-labelledby="how-title">
                    <h2 id="how-title" className="section-title mb-8">처음이어도, 가볍게 함께해요</h2>
                    <div className="how-to">
                        {[
                            ['user', '기부자·참여자 직접 등록', '이름과 PIN으로 미리 등록해요. 기부자는 기부 방식을 선택해주세요.'],
                            ['gift', '마음에 드는 물품에 입찰', '경매가 시작되면 남은 시간을 확인하고 원하는 금액을 입력해요.'],
                            ['heart', '낙찰의 기쁨을 나눔으로', '내 낙찰 내역에서 금액과 입금 계좌를 확인할 수 있어요.'],
                        ].map(([icon, title, description]) => <div key={icon} className="flex items-start gap-4"><span className="w-11 h-11 bg-white rounded-2xl text-primary flex items-center justify-center shrink-0"><Icon name={icon} /></span><div><h3 className="font-semibold mb-1">{title}</h3><p className="text-sm text-gray-500 leading-relaxed">{description}</p></div></div>)}
                    </div>
                </section>
            </main>
    );
}
