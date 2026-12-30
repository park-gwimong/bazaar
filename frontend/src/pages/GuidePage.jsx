import React, { useEffect } from 'react';
import LearningLayout from '../components/learning/LearningLayout';
import Icon from '../components/common/Icon';

const topics = [['join', '등록·로그인'], ['donor', '기부 방식'], ['items', '물품 등록'], ['auction', '경매 참여'], ['payment', '낙찰·입금'], ['faq', '자주 묻는 질문']];

function Steps({ items }) {
    return <ol className="guide-steps">{items.map(([title, description], index) => <li key={title}><span className="guide-step-number" aria-hidden="true">{index + 1}</span><div><h3 className="font-bold">{title}</h3><p className="text-sm text-gray-600 mt-1 leading-relaxed">{description}</p></div></li>)}</ol>;
}

function Section({ id, number, title, children, demo }) {
    return <section id={id} className="guide-section" aria-labelledby={`${id}-title`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6"><div><p className="text-sm font-semibold text-primary mb-2">{number}</p><h2 id={`${id}-title`} className="section-title">{title}</h2></div>{demo && <a className="btn btn-soft" href={`/demo#${demo}`}>샘플로 보기<Icon name="arrow-right" size={16} /></a>}</div>
        {children}
    </section>;
}

export default function GuidePage() {
    useEffect(() => { if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: 'start' }); }, []);
    return <LearningLayout page="guide"><main id="main" className="page-container learning-main">
        <section className="learning-hero" aria-labelledby="guide-title">
            <div><p className="text-sm text-primary font-bold mb-3">사용자 가이드</p><h1 id="guide-title" className="learning-title">처음부터 마지막 나눔까지,<br />함께 따라 해봐요.</h1><p className="section-description mt-4">기부할 물품이 있어도, 경매에 참여하고 싶어도 좋아요.<br className="hidden sm:block" /> 나에게 필요한 순서부터 확인하세요.</p></div>
            <a href="/demo" className="btn btn-primary btn-lg self-start">샘플로 먼저 체험하기<Icon name="arrow-right" size={18} /></a>
        </section>
        <div className="grid sm:grid-cols-2 gap-4 mb-10">
            <a className="guide-role" href="#join"><span className="guide-role-icon"><Icon name="trophy" size={26} /></span><div><h2 className="font-bold text-lg">경매에 참여하고 싶어요</h2><p className="text-sm text-gray-500 mt-1">참여자 등록 → 입찰 → 낙찰 내역 → 정산하기</p></div><Icon name="arrow-right" className="shrink-0" /></a>
            <a className="guide-role" href="#donor"><span className="guide-role-icon"><Icon name="gift" size={26} /></span><div><h2 className="font-bold text-lg">물품을 기부하고 싶어요</h2><p className="text-sm text-gray-500 mt-1">기부자 등록 → 기부 방식 선택 → 물품 등록</p></div><Icon name="arrow-right" className="shrink-0" /></a>
        </div>
        <div className="guide-layout">
            <nav className="guide-toc" aria-label="가이드 목차"><p className="font-bold text-sm mb-2">이용 순서</p>{topics.map(([id, label]) => <a href={`#${id}`} key={id}>{label}</a>)}</nav>
            <div className="min-w-0">
                <Section id="join" number="01 · 나의 계정" title="이름과 PIN으로 등록해요">
                    <Steps items={[
                        ['참여자 또는 기부자를 선택해요', '홈에서 ‘참여자로 등록하기’ 또는 ‘기부자로 등록하기’를 눌러주세요. 물품을 기부하려면 기부자로 등록해요. 기부자도 같은 계정으로 입찰할 수 있어요.'],
                        ['이름과 숫자 4자리 PIN을 입력해요', 'PIN을 한 번 더 입력해 확인하고 등록해요. 같은 이름은 사용할 수 없으니 동명이인이 있다면 소속 등을 덧붙여 구분해주세요. 기부자는 기부 방식도 함께 선택해요.'],
                        ['다음부터는 같은 정보로 로그인해요', '다른 기기에서도 등록한 이름과 PIN을 사용해요. 이름 수정과 기부자 정보 관리는 상단 ‘내 정보’에서 할 수 있어요.'],
                    ]} />
                    <p className="notice mt-5"><Icon name="info" className="shrink-0" />이미 참여자로 등록했다면 다시 계정을 만들 필요가 없어요. ‘내 정보’에서 기부자 등록을 추가하세요.</p>
                </Section>
                <Section id="donor" number="02 · 기부자" title="기부 방식을 선택해요" demo="donor">
                    <p className="text-gray-600 mb-5">기부 방식은 물품마다 입력하는 것이 아니라 기부자별로 선택해요.</p>
                    <div className="grid sm:grid-cols-2 gap-4">
                        <div className="panel p-5"><span className="badge badge-blue mb-3">자체 기부</span><h3 className="font-bold mb-2">기부자가 직접 기부해요</h3><p className="text-sm text-gray-600 leading-relaxed">낙찰자가 입금할 기부자 본인의 은행명·계좌번호·예금주를 입력해요. 낙찰자에게 해당 계좌가 안내돼요.</p></div>
                        <div className="panel p-5"><span className="badge badge-blue mb-3">기부처에 기부</span><h3 className="font-bold mb-2">바자회 지정 기부처로 모아요</h3><p className="text-sm text-gray-600 leading-relaxed">기부처와 공통 입금 계좌는 운영진이 정해요. 기부자는 이 방식만 선택하면 되고, 별도로 기부처나 계좌를 입력하지 않아요.</p></div>
                    </div>
                    <p className="field-help mt-4">기부 방식과 개인 계좌는 ‘내 정보’에서 수정할 수 있어요. ‘확인 대기’인 물품이 있다면 입금 알림을 먼저 처리해야 기부 방식을 바꿀 수 있어요. 계좌 정보는 공개 물품 목록에 표시되지 않아요.</p>
                </Section>
                <Section id="items" number="03 · 물품 준비" title="내 기부 물품을 직접 등록해요" demo="items">
                    <Steps items={[
                        ['기부 물품 → 내 기부 물품으로 이동해요', '기부자로 등록된 계정으로 로그인하고 ‘물품 등록’을 눌러주세요. 기부자는 본인으로 자동 연결돼요.'],
                        ['물품 정보와 사진을 입력해요', '물품명과 시작가를 입력하고 분류를 선택해요. 상태·구성품은 설명에 적고, 사진은 선택 후 미리 확인하세요. 시작가는 0~999,999원까지 입력할 수 있어요.'],
                        ['등록된 물품을 확인해요', '등록하면 전체 물품 목록에도 보여요. 운영진이 순서를 정해 경매를 진행해요. 수정이나 삭제가 필요하면 운영진에게 요청해주세요.'],
                    ]} />
                </Section>
                <Section id="auction" number="04 · 실시간 경매" title="마음에 드는 물품에 입찰해요" demo="auction">
                    <Steps items={[
                        ['경매 시작을 기다려요', '행사 시작 전에는 총 남은 시간과 시작 예정 일시를 확인할 수 있어요. 운영진이 바자회를 시작하면 로그인한 사용자의 홈이 경매 화면으로 바뀌어요. 다른 화면을 보고 있다면 ‘홈’ 또는 ‘경매’를 눌러주세요.'],
                        ['최소 입찰 금액 이상을 입력해요', '현재 최고가와 최소 입찰 금액을 확인하세요. 금액을 직접 입력하거나 더하기 버튼으로 올린 뒤 ‘입찰하기’를 눌러요. 인상액은 행사 설정에 따라 달라져요.'],
                        ['순위와 마감 결과를 확인해요', '입찰 성공이 곧 낙찰은 아니에요. 마감 때 가장 높은 입찰자가 낙찰받아요. 마감 5초 이내 입찰이 들어오면 시간이 연장될 수 있으니 끝까지 확인해주세요.'],
                    ]} />
                </Section>
                <Section id="payment" number="05 · 낙찰 이후" title="정산하기에서 입금을 알리고 확인해요" demo="history">
                    <Steps items={[
                        ['낙찰 내역에서 ‘정산하기’를 눌러요', '낙찰된 물품과 합계를 살펴본 뒤 ‘정산하기’로 이동하세요. ‘보낼 돈’에서 자체 기부는 기부자별로, 기부처 기부는 공통 계좌로 모아서 볼 수 있어요.'],
                        ['은행 앱으로 송금하고 ‘입금했어요’를 눌러요', '계좌별로 ‘입금 전’인 물품의 금액을 보내주세요. 송금한 계좌에서 ‘입금했어요’를 누르면 해당 물품이 ‘확인 대기’로 바뀌어요. 잘못 알렸다면 확인 전에 ‘알림 취소’를 눌러주세요.'],
                        ['입금이 확인되면 ‘입금 확인됨’으로 바뀌어요', '자체 기부는 계정이 연결된 기부자가, 기부처 기부는 기부처 담당자가 확인해요. 연결된 계정이나 담당자가 없거나 기부 방식을 아직 정하지 않았다면 운영자가 확인해요.'],
                    ]} />
                    <div className="panel p-5 mt-5">
                        <h3 className="font-bold">자체 기부자나 기부처 담당자라면 ‘받을 돈’을 확인해요</h3>
                        <p className="text-sm text-gray-600 mt-2 leading-relaxed">‘낙찰 내역 → 정산하기 → 받을 돈’에서 낙찰자별로 물품과 금액을 통장 내역과 대조해주세요. 입금 알림이 있으면 ‘낙찰 내역’ 메뉴에 점이 생기고, 화면 위쪽의 ‘받을 돈 확인하기’로 바로 갈 수 있어요.</p>
                        <p className="text-sm text-gray-600 mt-2 leading-relaxed">돈이 들어왔다면 알림이 없어도 ‘입금 확인’을 누를 수 있어요. 물품이 여러 개라면 실제로 입금된 물품만 선택하고 합계를 확인해주세요. 잘못 확인한 물품은 ‘확인 취소’로 되돌리세요.</p>
                        <p className="text-sm text-gray-600 mt-2 leading-relaxed">알림이 왔는데 입금 내역이 없다면 ‘아직 안 들어왔어요’를 눌러주세요. 알림이 여러 건이면 입금이 확인되지 않은 물품만 골라 낙찰자에게 알려주세요.</p>
                    </div>
                </Section>
                <section id="faq" className="guide-section" aria-labelledby="faq-title">
                    <h2 id="faq-title" className="section-title mb-6">자주 묻는 질문</h2>
                    <div className="guide-faq">{[
                        ['PIN을 잊어버렸어요.', '운영진에게 PIN 초기화를 요청해주세요. 새 계정을 만들면 기존 계정의 낙찰 내역이나 기부자 연결이 이어지지 않아요.'],
                        ['운영진이 제 이름으로 기부자를 등록해뒀어요.', '먼저 참여자로 본인 계정을 만든 뒤 운영진에게 계정 연결을 요청해주세요. 이름이 같다는 이유만으로 자동 연결되지 않아요. 연결되면 기존 기부 물품도 확인할 수 있어요.'],
                        ['사진은 어떤 파일을 사용할 수 있나요?', 'JPG, PNG, WEBP를 사용할 수 있어요. 사진은 등록 전에 크기를 줄여 처리해요. 선택에 실패하면 다시 선택해보세요. 사진 없이도 물품을 등록할 수 있어요.'],
                        ['입금했는데 아직 ‘입금 전’으로 보여요.', '은행 거래는 자동으로 연동되지 않아요. ‘정산하기’에서 송금한 계좌의 ‘입금했어요’를 눌러주세요. 입금이 확인되지 않았다는 안내가 보이면 은행 앱에서 계좌와 금액을 다시 확인한 뒤 알려주세요.'],
                        ['입금할 계좌가 보이지 않아요.', '‘정산하기’에 계좌 준비 중 안내가 보이면 운영진에게 문의해주세요. 계좌가 등록되면 입금을 알릴 수 있어요.'],
                        ['바자회가 끝나도 낙찰 내역을 볼 수 있나요?', '등록한 이름과 PIN으로 로그인하면 행사 종료 후에도 ‘낙찰 내역’과 ‘정산하기’를 이용할 수 있어요.'],
                        ['샘플 체험에서 등록한 정보도 실제 행사에 반영되나요?', '샘플 체험은 연습용이에요. 실제 등록·입찰·입금은 일어나지 않아요. 페이지를 벗어나거나 새로고침하면 체험 내용이 초기화되므로 실제 참여는 Bazaar 홈에서 시작해주세요.'],
                    ].map(([question, answer]) => <details key={question}><summary>{question}<Icon name="chevronDown" size={18} className="shrink-0" /></summary><p>{answer}</p></details>)}</div>
                </section>
                <section className="guide-section" aria-labelledby="organizer-title">
                    <h2 id="organizer-title" className="text-xl font-bold mb-4">운영진이라면 이렇게 준비하세요</h2>
                    <p className="text-sm text-gray-600 mb-4">관리자 화면에서 행사 정보와 지정 기부처·공통 계좌를 먼저 설정해주세요.</p>
                    <ol className="list-decimal pl-5 space-y-3 text-sm text-gray-600">
                        <li>기부자와 물품을 확인하고, 기존 기부자는 필요한 경우 본인 계정을 연결해요.</li>
                        <li>‘운영 설정 → 바자회 지정 기부처’의 ‘기부처 담당자’에서 공통 계좌를 확인할 사람의 계정을 고르고 ‘지정 기부처 저장’을 눌러요. 지정한 담당자만 입금을 확인할 수 있어요. 운영자가 확인하려면 ‘지정 안 함 (운영자가 확인)’을 선택하세요.</li>
                        <li>‘운영 설정’에서 바자회를 시작하고, ‘물품 · 경매’에서 다음 순서를 정해 경매를 시작해요.</li>
                        <li>‘참가자 · 정산’에서 ‘확인 대기만 보기’로 입금 알림을 찾아보세요. 운영자가 확인할 물품만 통장 내역과 대조해 ‘입금 확인’을 눌러요. ‘전체 입금 확인’과 ‘전체 확인 취소’에서도 기부자나 담당자가 확인할 물품은 빠져요.</li>
                        <li>‘기부처’에서 지정 기부처의 낙찰 총액과 입금 상태별 금액을 확인해요. ‘기부 내역 내려받기 (CSV)’를 누르면 필터와 관계없이 낙찰자 이름이 포함된 전체 내역을 받아요.</li>
                    </ol>
                </section>
                <div className="learning-invite mb-4"><div><h2 className="font-bold text-lg">이제, 나눔에 함께해볼까요?</h2><p className="text-sm text-gray-500 mt-1">연습이 더 필요하다면 샘플 체험부터 시작해보세요.</p></div><div className="flex flex-wrap gap-2"><a href="/demo" className="btn btn-secondary">샘플 체험</a><a href="/#join" className="btn btn-primary">Bazaar에서 참여하기</a></div></div>
            </div>
        </div>
    </main></LearningLayout>;
}
