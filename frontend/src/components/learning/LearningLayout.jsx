import React from 'react';
import Icon from '../common/Icon';

export default function LearningLayout({ page, children }) {
    return <div className="learning-shell min-h-[100dvh] flex flex-col">
        <a href="#main" className="skip-link">본문으로 바로가기</a>
        <header className="site-header">
            <div className="header-inner"><a href="/" className="brand" aria-label="Bazaar 홈"><span className="brand-mark"><Icon name="heart" size={19} /></span>Bazaar</a><a href="/" className="btn btn-soft px-3">Bazaar로 가기<Icon name="arrow-right" size={16} /></a></div>
            <nav className="page-container learning-navigation" aria-label="도움말 메뉴">
                <a href="/guide" aria-current={page === 'guide' ? 'page' : undefined}><Icon name="book" size={18} />사용자 가이드</a>
                <a href="/demo" aria-current={page === 'demo' ? 'page' : undefined}><Icon name="gift" size={18} />샘플 체험</a>
            </nav>
        </header>
        {children}
        <footer className="border-t mt-auto"><div className="page-container py-6 flex flex-wrap justify-between gap-3 text-sm text-gray-500"><p>함께 준비하는 따뜻한 나눔</p><a href="/" className="nav-link">Bazaar 홈으로<Icon name="arrow-right" size={15} /></a></div></footer>
    </div>;
}
