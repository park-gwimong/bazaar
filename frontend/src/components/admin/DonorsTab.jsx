import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../api';
import { formatWon } from '../../lib/format';
import Form from '../common/Form';
import DonorFields, { EMPTY_DONOR, toPayload } from '../common/DonorFields';
import Icon from '../common/Icon';
import { Modal, ConfirmModal } from '../common/Modal';
import { useToast } from '../common/Toast';
import { socket } from '../../lib/socket';
import LinkDonorModal from './LinkDonorModal';

function EditDonorModal({ donor, onClose, onChanged, designatedBeneficiary }) {
    const [form, setForm] = useState({ name: donor.name, donationMode: donor.donationMode || '', bankAccount: donor.donationMode === 'SELF' && donor.bankAccount ? donor.bankAccount : { bank: '', account: '', holder: '' } });
    const [saving, setSaving] = useState(false);
    const toast = useToast();
    const save = async () => {
        setSaving(true);
        try {
            await api.admin.updateDonor(donor.id, toPayload(form));
            toast.success('기부자 정보를 수정했습니다.');
            await onChanged();
            onClose();
        } finally { setSaving(false); }
    };
    return (
        <Modal title="기부자 수정" onClose={saving ? () => {} : onClose} closeDisabled={saving}>
            <Form noValidate onSubmit={save}>
                <DonorFields form={form} onChange={setForm} designatedBeneficiary={designatedBeneficiary} />
                <p className="field-help">연결된 물품의 기부자 정보와 낙찰자의 입금 안내에도 반영돼요. 이미 기록한 입금 확인은 유지됩니다.</p>
                <div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={onClose}>취소</button><button className="btn btn-primary">저장</button></div>
            </Form>
        </Modal>
    );
}

export default function DonorsTab() {
    const [donors, setDonors] = useState(null);
    const [designatedBeneficiary, setDesignatedBeneficiary] = useState(null);
    const [form, setForm] = useState(EMPTY_DONOR);
    const [search, setSearch] = useState('');
    const [visibleCount, setVisibleCount] = useState(20);
    const [loadError, setLoadError] = useState('');
    const [editing, setEditing] = useState(null);
    const [linking, setLinking] = useState(null);
    const [removing, setRemoving] = useState(null);
    const loadId = useRef(0);
    const searchInput = useRef(null);
    const toast = useToast();
    const load = useCallback(async () => {
        const id = ++loadId.current;
        setLoadError('');
        try {
            const data = await api.admin.getDonors();
            if (id === loadId.current) { setDonors(data.donors); setDesignatedBeneficiary(data.designatedBeneficiary); }
        } catch (err) {
            if (id === loadId.current) setLoadError(errorMessage(err));
        }
    }, []);
    useEffect(() => {
        load();
        socket.on('settlement:update', load);
        socket.on('items:update', load);
        return () => { loadId.current += 1; socket.off('settlement:update', load); socket.off('items:update', load); };
    }, [load]);

    const create = async () => {
        await api.admin.createDonor(toPayload(form));
        setForm(EMPTY_DONOR);
        setSearch('');
        setVisibleCount(20);
        toast.success('기부자를 등록했습니다. 물품 등록 시 선택할 수 있어요.');
        await load();
    };
    const remove = async () => {
        try {
            await api.admin.deleteDonor(removing.id);
            setRemoving(null);
            toast.success('기부자를 삭제했습니다.');
            await load();
        } catch (err) { toast.error(errorMessage(err)); }
    };
    const filtered = donors?.filter((donor) => donor.name.toLowerCase().includes(search.trim().toLowerCase())) || [];
    const needsSetup = donors?.filter((donor) => !donor.donationMode || (donor.donationMode === 'SELF' && !donor.bankAccount)).length || 0;

    return (
        <div className="space-y-6">
            <Form noValidate onSubmit={create} className="panel p-5 sm:p-7 max-w-2xl">
                <div><h2 className="text-lg font-bold">기부자 등록</h2><p className="section-description">이름과 기부 방식을 정하세요. 자체 기부를 선택하면 입금 계좌도 입력해요.</p></div>
                <DonorFields form={form} onChange={setForm} designatedBeneficiary={designatedBeneficiary} />
                <button className="btn btn-primary"><Icon name="user" size={17} />기부자 등록</button>
            </Form>
            <section className="panel p-5 sm:p-7 space-y-5" aria-labelledby="donor-list-title">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
                    <h2 id="donor-list-title" className="text-lg font-bold">등록된 기부자 {donors && <span className="text-gray-500 font-normal">{donors.length}명</span>}</h2>
                    <div className="relative w-full sm:max-w-xs"><Icon name="search" className="absolute left-4 top-3.5 text-gray-500" /><input ref={searchInput} className="field pl-11 pr-12" aria-label="기부자 검색" placeholder="기부자 검색" value={search} onChange={(event) => { setSearch(event.target.value); setVisibleCount(20); }} />{search && <button type="button" className="icon-button absolute right-1 top-0.5" aria-label="기부자 검색 지우기" onClick={() => { setSearch(''); setVisibleCount(20); searchInput.current.focus(); }}><Icon name="close" size={17} /></button>}</div>
                </div>
                {loadError && <div className="notice notice-error flex-wrap"><p role="alert">{loadError}</p><button className="btn btn-secondary" onClick={load}>다시 불러오기</button></div>}
                {needsSetup > 0 && <p className="notice notice-warning">기부 정보 미설정 {needsSetup}명 · ‘수정’에서 기부 방식을 선택해주세요. 자체 기부는 계좌도 입력해요.</p>}
                {!designatedBeneficiary && donors?.some((donor) => donor.donationMode === 'BENEFICIARY') && <p className="notice notice-warning">기부처 기부자는 등록됐어요. 참가자 입금 안내를 위해 ‘운영 설정’에서 바자회 지정 기부처와 공통 계좌를 등록해주세요.</p>}
                {!donors && !loadError ? <p role="status" className="empty-state">기부자를 불러오고 있어요...</p> : donors && filtered.length === 0 ? <div className="empty-state"><Icon name="user" size={28} /><p>{search ? '검색 결과가 없어요.' : '아직 등록된 기부자가 없어요. 위에서 첫 기부자를 등록해주세요.'}</p></div> : <ul className="divide-y">{filtered.slice(0, visibleCount).map((donor) => (
                    <li key={donor.id} className="py-4 flex flex-col sm:flex-row sm:items-center gap-4">
                        <div className="flex items-start gap-3 min-w-0 flex-1"><span className="avatar shrink-0" aria-hidden="true">{donor.name.charAt(0)}</span><div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><p className="font-bold break-words">{donor.name}</p><span className={`badge ${!donor.donationMode ? 'badge-amber' : donor.donationMode === 'SELF' ? 'badge-blue' : 'badge-green'}`}>{!donor.donationMode ? '기부 정보 미설정' : donor.donationMode === 'SELF' ? '자체 기부' : '기부처에 기부'}</span></div>
                            {donor.donationMode === 'BENEFICIARY' && <p className="text-sm text-gray-600 mt-1 break-words">바자회 지정 기부처: {donor.beneficiary || '운영 설정에서 등록 예정'}</p>}
                            {donor.bankAccount && <p className="text-sm text-gray-600 mt-1 break-all">{donor.bankAccount.bank} {donor.bankAccount.account} · {donor.bankAccount.holder}</p>}
                            <p className="text-sm text-gray-500 mt-1">기부 물품 {donor.itemCount}개 · 낙찰 합계 <span className="font-mono">{formatWon(donor.total)}</span></p>
                            <p className="text-sm text-gray-500 mt-1 break-words">{donor.ownerName ? `본인 계정: ${donor.ownerName}` : '본인 계정 연결 전'}</p>
                        </div></div>
                        <div className="flex flex-wrap gap-2 shrink-0"><button className="btn btn-secondary" onClick={() => setLinking(donor)} aria-label={`${donor.name} 본인 계정 연결`}>계정 연결</button><button className="btn btn-secondary" onClick={() => setEditing(donor)} aria-label={`${donor.name} 수정`}><Icon name="edit" size={16} />수정</button><button className="btn btn-secondary" onClick={() => setRemoving(donor)} aria-label={`${donor.name} 삭제`} disabled={donor.itemCount > 0} title={donor.itemCount > 0 ? '연결된 물품이 있는 기부자는 삭제할 수 없습니다.' : undefined}><Icon name="trash" size={16} />삭제</button></div>
                    </li>
                ))}</ul>}
                {filtered.length > visibleCount && <button className="btn btn-secondary" onClick={() => setVisibleCount(visibleCount + 20)}>기부자 더 보기 ({visibleCount}/{filtered.length})</button>}
            </section>
            {editing && <EditDonorModal donor={editing} onClose={() => setEditing(null)} onChanged={load} designatedBeneficiary={designatedBeneficiary} />}
            {linking && <LinkDonorModal donor={linking} onClose={() => setLinking(null)} onChanged={load} />}
            {removing && <ConfirmModal title="기부자 삭제" confirmLabel="삭제" danger onClose={() => setRemoving(null)} onConfirm={remove}><b>{removing.name}</b> 님을 기부자 목록에서 삭제할까요?</ConfirmModal>}
        </div>
    );
}
