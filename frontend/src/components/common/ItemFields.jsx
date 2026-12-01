import React, { useId, useRef } from 'react';
import Dropdown from './Dropdown';
import WonInput from './WonInput';

const CATEGORIES = ['생활', '도서', '전자기기', '패션', '취미', '아웃도어', '먹거리', '기타'];

export default function ItemFields({ form, onChange, priceLocked, donors, donor, autoFocus = false }) {
    const id = useId();
    const originalCategory = useRef(form.category).current;
    const set = (key) => (event) => onChange({ ...form, [key]: event.target.value });
    const categories = [...new Set([...CATEGORIES, originalCategory, form.category].filter(Boolean))];
    return (
        <>
            <div><label htmlFor={`${id}-title`} className="field-label">물품명</label><input id={`${id}-title`} className="field" placeholder="어떤 물품을 나누시나요?" maxLength={100} value={form.title} onChange={set('title')} autoFocus={autoFocus} required /></div>
            <div className="item-fields-grid">
                <div><label htmlFor={`${id}-price`} className="field-label">시작가</label><WonInput id={`${id}-price`} placeholder="0" value={form.startPrice} onChange={(startPrice) => onChange({ ...form, startPrice })} disabled={priceLocked} aria-describedby={`${id}-price-help`} required /><p id={`${id}-price-help`} className="field-help">0~999,999원까지 입력할 수 있어요.</p></div>
                <div><label htmlFor={`${id}-donor`} className="field-label">기부자</label>{donor ? <input id={`${id}-donor`} className="field" value={donor.name} readOnly aria-describedby={`${id}-donor-help`} /> : <Dropdown id={`${id}-donor`} value={form.donorId} onChange={set('donorId')} aria-describedby={`${id}-donor-help`} required><option value="">{donors ? '기부자 선택' : '불러오는 중...'}</option>{donors?.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</Dropdown>}<p id={`${id}-donor-help`} className="field-help">{donor ? '본인 기부자로 자동 연결돼요.' : '‘기부자’ 메뉴에서 먼저 등록해주세요.'}</p></div>
                <div><label htmlFor={`${id}-category`} className="field-label">분류 (선택)</label><Dropdown id={`${id}-category`} value={form.category} onChange={set('category')}><option value="">분류 선택</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</Dropdown></div>
            </div>
            <div><label htmlFor={`${id}-description`} className="field-label">설명 (선택)</label><textarea id={`${id}-description`} className="field resize-none" rows={3} placeholder="물품의 상태와 특징을 알려주세요" maxLength={500} value={form.description} onChange={set('description')} /></div>
        </>
    );
}
