import React, { useEffect, useState } from 'react';
import MainHeader from '../components/common/MainHeader';
import ProfileModal from '../components/auction/ProfileModal';
import RankingModal from '../components/auction/RankingModal';
import ScheduledIntro from '../components/auction/ScheduledIntro';
import EnterForm, { AccountModal } from '../components/landing/EnterForm';
import ScrollToTopButton from '../components/landing/ScrollToTopButton';
import Icon from '../components/common/Icon';
import useSettlement from '../hooks/useSettlement';
import LandingPage from './LandingPage';
import ItemsPage from './ItemsPage';
import ItemDetailPage from './ItemDetailPage';
import HistoryPage from './HistoryPage';
import SettlementPage from './SettlementPage';
import AuctionPage from './AuctionPage';

const loginCopy = {
    '/items/liked': ['좋아요한 물품', '로그인하면 좋아요를 누른 기부 물품만 모아서 볼 수 있어요.'],
    '/items/mine': ['내 기부 물품', '로그인하면 내가 기부한 물품을 확인하고 새로운 물품을 등록할 수 있어요.'],
    '/history': ['낙찰 내역', '로그인하면 나의 낙찰 물품과 입금 확인 상태를 확인할 수 있어요.'],
    '/settlement': ['정산하기', '로그인하면 보낼 돈과 받을 돈을 확인할 수 있어요.'],
    '/auction': ['경매', '등록한 계정으로 로그인하고 경매에 함께해요.'],
};

const itemViews = { '/items': 'all', '/items/liked': 'liked', '/items/mine': 'mine' };
const itemDetailPath = /^\/items\/(\d+)$/;

export default function ParticipantPage({ path, state, lastEvent, refresh, setUser }) {
    const [modal, setModal] = useState(null);
    const user = state.currentUser;
    const settlementState = useSettlement(user?.id);
    const homeShowsAuction = path === '/' && !!user && state.bazaarStatus !== 'SCHEDULED';
    const onProfile = () => setModal('profile');
    useEffect(() => {
        if (homeShowsAuction) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }, [homeShowsAuction, state.bazaarStatus]);
    let content;
    if (!user && loginCopy[path]) {
        const [title, description] = loginCopy[path];
        const waiting = path === '/auction' && state.bazaarStatus === 'SCHEDULED';
        const ended = state.bazaarStatus === 'ENDED';
        // Keep the section and EnterForm in the same slots so an open registration survives the transition.
        content = (
            <main id="main" className="page-container py-10 sm:py-12">
                {waiting ? (
                    <ScheduledIntro eventTitle={state.eventTitle} startTime={state.startTime} clockOffset={state.clockOffset} />
                ) : (
                    <>
                        <h1 className="section-title">{title}</h1>
                        <p className="section-description">{description}</p>
                    </>
                )}
                <section
                    className={waiting ? 'max-w-[920px] mx-auto mt-4' : 'panel p-6 sm:p-8 max-w-md mt-8'}
                    aria-label={waiting ? '등록과 로그인' : undefined}
                    aria-labelledby={waiting ? undefined : 'login-title'}
                >
                    {!waiting && <>
                        <Icon name="user" size={30} className="text-primary mb-4" />
                        <h2 id="login-title" className="font-bold text-lg mb-2">먼저 로그인해주세요</h2>
                        <p className="text-sm text-gray-500 mb-6">{ended ? '등록했던 이름과 PIN으로 로그인해주세요.' : '처음이라면 참여자 또는 기부자로 등록할 수 있어요.'}</p>
                    </>}
                    <EnterForm compact={waiting} ended={ended} designatedBeneficiaryName={state.designatedBeneficiaryName} onEntered={setUser} />
                </section>
            </main>
        );
    } else if (homeShowsAuction) content = <AuctionPage state={state} lastEvent={lastEvent} refresh={refresh} />;
    else if (path === '/') content = <LandingPage state={state} onEntered={setUser} />;
    else if (itemDetailPath.test(path)) content = <ItemDetailPage key={`${user?.id || 'guest'}-${path}`} id={Number(itemDetailPath.exec(path)[1])} eventTitle={state.eventTitle} />;
    else if (itemViews[path]) content = <ItemsPage key={`${user?.id || 'guest'}-${path}`} view={itemViews[path]} onProfile={onProfile} isAdmin={!!state.isAdmin} />;
    else if (path === '/history') content = <HistoryPage key={user.id} {...settlementState} />;
    else if (path === '/settlement') content = <SettlementPage key={user.id} {...settlementState} />;
    else if (path === '/auction') content = <AuctionPage state={state} lastEvent={lastEvent} refresh={refresh} />;
    else content = <main id="main" className="page-container empty-state"><h1 className="section-title">페이지를 찾을 수 없어요</h1><a className="btn btn-primary" href="/">홈으로 이동</a></main>;
    return <div className="participant-shell min-h-[100dvh] flex flex-col">
        <a href="#main" className="skip-link">본문으로 바로가기</a>
        <MainHeader path={path} user={user} pendingCount={settlementState.settlement?.pendingCount} totalDonation={state.totalDonation} bazaarStatus={state.bazaarStatus} onProfile={onProfile} onRanking={() => setModal('ranking')} onEnter={() => setModal('enter')} />
        <div className="flex-1">{content}</div>
        <footer className="border-t"><div className="page-container py-6 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-500"><span className="font-semibold break-words">{state.eventTitle}</span><div className="flex flex-wrap"><a className="nav-link" href="/guide">사용자 가이드</a><a className="nav-link" href="/demo">샘플 체험</a><a className="nav-link" href="/admin">운영자</a></div></div></footer>
        <ScrollToTopButton />
        {modal === 'profile' && user && <ProfileModal user={user} onRenamed={setUser} onLoggedOut={() => { setModal(null); setUser(null); }} onClose={() => setModal(null)} />}
        {modal === 'ranking' && user && <RankingModal user={user} onClose={() => setModal(null)} />}
        {modal === 'enter' && !user && <AccountModal ended={state.bazaarStatus === 'ENDED'} designatedBeneficiaryName={state.designatedBeneficiaryName} onEntered={setUser} onClose={() => setModal(null)} />}
    </div>;
}
