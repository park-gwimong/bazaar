import React from 'react';
import Icon from './Icon';
import { formatWon } from '../../lib/format';

const links = [['/', '홈', 'home'], ['/items', '기부 물품', 'gift'], ['/history', '낙찰 내역', 'receipt'], ['/auction', '경매', 'trophy']];

export default function MainHeader({ path, user, totalDonation, bazaarStatus, pendingCount = 0, onProfile, onRanking, onEnter }) {
    const current = path.startsWith('/items') ? '/items' : path === '/settlement' ? '/history' : path;
    return <header className="site-header">
        <div className="header-inner">
            <a href="/" className="brand" aria-label="Bazaar 홈"><span className="brand-mark"><Icon name="heart" size={19} /></span>Bazaar</a>
            <div className="flex items-center gap-1 sm:gap-3 min-w-0">
                <p className="hidden md:block text-sm text-gray-500 mr-2">함께 모은 기부금 <strong className="text-primary font-mono ml-1">{formatWon(totalDonation)}</strong></p>
                <a href="/guide" className="icon-button" aria-label="사용자 가이드" title="사용자 가이드"><Icon name="book" /></a>
                {user ? <><button onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); onRanking(); }} className="icon-button" aria-label="명예의 전당"><Icon name="trophy" /></button><button onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); onProfile(); }} className="btn btn-soft px-3 sm:px-4"><Icon name="user" size={18} />내 정보</button></> : <button onClick={onEnter} className="btn btn-soft px-3 sm:px-4">로그인·등록</button>}
            </div>
        </div>
        <nav aria-label="주요 메뉴" className="page-container main-navigation">
            {links.map(([href, label, icon]) => <a key={href} href={href} className="main-nav-link" aria-current={current === href ? 'page' : undefined}>
                <Icon name={icon} size={21} className="main-nav-icon" />
                <span className="inline-flex items-center gap-1.5">
                    {label}
                    {href === '/history' && pendingCount > 0 && <span className="live-dot" role="img" aria-label="확인할 입금 있음" />}
                    {href === '/auction' && bazaarStatus === 'LIVE' && <span className="live-dot" aria-label="진행 중" />}
                </span>
            </a>)}
        </nav>
    </header>;
}
