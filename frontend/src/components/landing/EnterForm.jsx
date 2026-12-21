import React, { useState } from 'react';
import { api } from '../../api';
import Form from '../common/Form';
import SecretInput from '../common/SecretInput';
import DonorFields, { EMPTY_DONOR, toPayload } from '../common/DonorFields';
import { Modal } from '../common/Modal';
import Icon from '../common/Icon';
import { useToast } from '../common/Toast';

/** Login or registration in one dialog, so people can switch without closing it. */
export function AccountModal({ initialMode = 'LOGIN', ended = false, designatedBeneficiaryName, onEntered, onClose }) {
    const [mode, setMode] = useState(initialMode);
    const [name, setName] = useState('');
    const [pin, setPin] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [donor, setDonor] = useState(EMPTY_DONOR);
    const [saving, setSaving] = useState(false);
    const toast = useToast();
    const registering = mode !== 'LOGIN';
    const donating = mode === 'DONOR';
    const title = registering ? donating ? '기부자 등록' : '참여자 등록' : '로그인';
    const switchTo = (next) => { setMode(next); setConfirmation(''); };
    const submit = async () => {
        setSaving(true);
        try {
            const { user } = registering
                ? await api.register({ ...(donating ? toPayload(donor) : {}), name, pin, registrationType: mode })
                : await api.login(name, pin);
            onEntered(user);
            onClose();
            toast.success(registering ? `${donating ? '기부자' : '참여자'}로 등록했어요.` : '로그인했어요.');
        } finally { setSaving(false); }
    };
    return <Modal title={title} onClose={saving ? () => {} : onClose} closeDisabled={saving}>
        <p className="text-sm text-gray-500 mb-6">{registering ? donating ? '기부 방식을 정하고 등록해주세요. 같은 계정으로 경매에도 참여할 수 있어요.' : '이름과 PIN을 정하면 준비 끝. 경매가 시작되면 바로 참여할 수 있어요.' : '등록할 때 사용한 이름과 PIN을 입력해주세요.'}</p>
        <Form noValidate onSubmit={submit}>
            <div>
                <label htmlFor="enter-name" className="field-label">이름</label>
                <input id="enter-name" autoComplete="username" className="field" maxLength={20} value={name} onChange={(event) => setName(event.target.value)} placeholder="이름 입력" required aria-describedby="enter-name-help" />
                <p id="enter-name-help" className="field-help">{registering ? '동명이인은 이름 뒤에 소속을 붙여주세요. 로그인할 때도 같은 이름을 사용해요.' : 'PIN을 잊었다면 운영진에게 문의해주세요.'}</p>
            </div>
            <div>
                <label htmlFor="enter-pin" className="field-label">PIN 번호</label>
                <SecretInput id="enter-pin" inputMode="numeric" autoComplete={registering ? 'new-password' : 'current-password'} pattern="[0-9]{4}" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="숫자 4자리" required />
            </div>
            {registering && <div>
                <label htmlFor="enter-confirmation" className="field-label">PIN 한 번 더 입력</label>
                <SecretInput id="enter-confirmation" inputMode="numeric" autoComplete="new-password" pattern={pin || '[0-9]{4}'} maxLength={4} value={confirmation} onChange={(event) => setConfirmation(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="같은 PIN을 한 번 더 입력해주세요" required />
            </div>}
            {donating && <DonorFields form={donor} onChange={setDonor} showName={false} designatedBeneficiary={designatedBeneficiaryName ? { name: designatedBeneficiaryName } : null} />}
            {donating && <p className="field-help">계좌 정보는 운영진과 해당 물품 낙찰자에게만 안내해요. 등록 후 기부 물품 → 내 기부 물품에서 물품을 직접 등록할 수 있어요.</p>}
            <button className="btn btn-primary btn-lg w-full">{registering ? '등록 완료하기' : '로그인하기'}</button>
        </Form>
        {registering
            ? <p className="entry-switch">이미 등록했나요?<button type="button" className="entry-switch-link" disabled={saving} onClick={() => switchTo('LOGIN')}>로그인하기</button></p>
            : !ended && <p className="entry-switch">처음이신가요?<button type="button" className="entry-switch-link" disabled={saving} onClick={() => switchTo('PARTICIPANT')}>참여자 등록</button><span aria-hidden="true" className="text-gray-300">·</span><button type="button" className="entry-switch-link" disabled={saving} onClick={() => switchTo('DONOR')}>기부자 등록</button></p>}
    </Modal>;
}

export default function EnterForm({ compact = false, ended, designatedBeneficiaryName, onEntered }) {
    const [mode, setMode] = useState(null);
    return <div className={compact ? 'grid gap-2.5 md:grid-cols-3' : 'space-y-3'}>
        {!ended && <>
            <button className="btn btn-primary btn-lg w-full" onClick={() => setMode('PARTICIPANT')}><Icon name="user" size={20} />참여자로 등록하기</button>
            <button className="btn btn-soft btn-lg w-full" onClick={() => setMode('DONOR')}><Icon name="gift" size={20} />기부자로 등록하기</button>
            {!compact && <>
                <p className="text-sm text-gray-500 text-center">기부자도 같은 계정으로 경매에 참여할 수 있어요.</p>
                <p className="entry-divider"><span>이미 등록했나요?</span></p>
            </>}
        </>}
        <button className={`btn btn-lg w-full ${ended ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMode('LOGIN')}>{ended ? '등록한 계정으로 로그인' : '로그인하기'}<Icon name="arrow-right" size={19} /></button>
        {mode && <AccountModal key={mode} initialMode={mode} ended={ended} designatedBeneficiaryName={designatedBeneficiaryName} onEntered={onEntered} onClose={() => setMode(null)} />}
    </div>;
}
