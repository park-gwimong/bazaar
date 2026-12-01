import React, { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../../lib/socket';
import { api, errorMessage } from '../../api';
import useCountdown from '../../hooks/useCountdown';
import { csvToItems, ITEM_CSV_TEMPLATE } from '../../lib/csv';
import { formatTime, formatWon } from '../../lib/format';
import { resizeImage } from '../../lib/image';
import { ConfirmModal, Modal } from '../common/Modal';
import { useToast } from '../common/Toast';
import Form from '../common/Form';
import ItemFields from '../common/ItemFields';
import ItemPhotoField from '../common/ItemPhotoField';
import Icon from '../common/Icon';

const EMPTY_ITEM = { title: '', startPrice: '', donorId: '', category: '', description: '' };
const toPayload = (form) => ({ ...form, startPrice: Number(form.startPrice) });

const STATUS_BADGE = {
    NONE: { label: '대기 전', className: 'badge-blue' },
    STANDBY: { label: '다음 순서', className: 'badge-amber' },
    RUNNING: { label: '경매 중', className: 'badge-green' },
    CLOSED: { label: '종료', className: '' },
};

function AddItemForm({ onChanged, donors }) {
    const toast = useToast();
    const [form, setForm] = useState(EMPTY_ITEM);
    const fileInput = useRef(null);

    const create = async (event) => {
        event.preventDefault();
        try {
            await api.admin.createItem(toPayload(form));
            setForm(EMPTY_ITEM);
            toast.success('물품을 등록했습니다. 사진은 목록의 수정 버튼에서 추가할 수 있습니다.');
            onChanged();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    const importCsv = async (event) => {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        try {
            const items = csvToItems(await file.text());
            if (items.length === 0) return toast.error('CSV에서 물품을 찾지 못했습니다.');
            const { count } = await api.admin.importItems(items);
            toast.success(`${count}개 물품을 등록했습니다.`);
            onChanged();
        } catch (err) {
            toast.error(errorMessage(err, 'CSV를 가져오지 못했습니다.'));
        }
    };

    const templateUrl = `data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${ITEM_CSV_TEMPLATE}`)}`;

    return (
        <div className="panel p-5 md:p-6">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                <h2 className="text-lg font-bold">물품 등록</h2>
                <div className="flex items-center gap-3">
                    <a href={templateUrl} download="items-template.csv" className="text-sm text-blue-600 hover:underline">CSV 양식</a>
                    <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden" onChange={importCsv} />
                    <button type="button" onClick={() => fileInput.current.click()} className="btn btn-soft">
                        <Icon name="upload" size={17} /> CSV 가져오기
                    </button>
                </div>
            </div>
            <Form noValidate onSubmit={create}>
                <ItemFields form={form} onChange={setForm} donors={donors} />
                <button className="btn btn-primary">물품 등록</button>
            </Form>
        </div>
    );
}

function EditItemModal({ item, onClose, onChanged, donors }) {
    const toast = useToast();
    const [form, setForm] = useState({
        title: item.title,
        startPrice: item.startPrice,
        donorId: item.donorId || '',
        category: item.category || '',
        description: item.description || '',
    });
    const [imageUrl, setImageUrl] = useState(item.imageUrl);
    const [imageName, setImageName] = useState('');
    const [imageError, setImageError] = useState('');
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const priceLocked = item.status === 'RUNNING' || item.status === 'CLOSED';

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            await api.admin.updateItem(item.id, toPayload(form));
            toast.success('수정했습니다.');
            onChanged();
            onClose();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally { setSaving(false); }
    };

    const uploadImage = async (file) => {
        setImageError('');
        setUploading(true);
        try {
            const data = await api.admin.setItemImage(item.id, await resizeImage(file));
            setImageUrl(data.item.imageUrl);
            setImageName(file.name);
            onChanged();
        } catch (err) {
            setImageError(err.isAxiosError ? errorMessage(err) : '사진을 읽지 못했어요. JPG, PNG, WEBP 파일을 다시 선택해주세요.');
        } finally {
            setUploading(false);
        }
    };

    const removeImage = async () => {
        setUploading(true);
        setImageError('');
        try {
            await api.admin.removeItemImage(item.id);
            setImageUrl(null);
            setImageName('');
            onChanged();
        } catch (err) {
            setImageError(errorMessage(err));
        } finally { setUploading(false); }
    };

    return (
        <Modal title="물품 수정" onClose={saving || uploading ? () => {} : onClose} closeDisabled={saving || uploading}>
            <Form noValidate onSubmit={save} disabled={uploading}>
                <ItemFields form={form} onChange={setForm} priceLocked={priceLocked} donors={donors} />
                {priceLocked && <p className="text-xs text-red-500">경매가 진행 중이거나 종료된 물품은 시작가를 변경할 수 없습니다.</p>}
                <ItemPhotoField imageUrl={imageUrl} fileName={imageName} pending={uploading} pendingLabel="사진 변경을 반영하고 있어요..." error={imageError} onSelect={uploadImage} onRemove={removeImage} />
                <p className="field-help">사진 변경·삭제는 바로 반영돼요.</p>
                <div className="flex gap-2 justify-end pt-2">
                    <button type="button" onClick={onClose} className="btn btn-secondary">취소</button>
                    <button type="submit" className="btn btn-primary">저장</button>
                </div>
            </Form>
        </Modal>
    );
}

function RunningControls({ auction, clockOffset, onExtend, onClose }) {
    const seconds = Math.ceil(useCountdown(auction?.endsAt, clockOffset) / 1000);
    return (
        <div className="flex gap-2 items-stretch w-full md:w-auto">
            <span className={`flex-1 md:flex-none md:w-28 text-center py-2 rounded font-mono font-bold text-lg ${
                seconds <= 30 ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-700'
            }`}>
                {formatTime(seconds)}
            </span>
            <button onClick={onExtend} className="btn btn-soft">+30초</button>
            <button onClick={onClose} className="btn btn-danger">경매 종료</button>
        </div>
    );
}

function ItemRow({ item, state, runningItem, onAction }) {
    const badge = STATUS_BADGE[item.status] || STATUS_BADGE.NONE;
    const blockedBy = runningItem && runningItem.id !== item.id ? `다른 경매가 진행 중입니다 (${runningItem.title})` : '';
    const isStandby = item.status === 'STANDBY';
    const canStart = isStandby && !blockedBy && state.bazaarStatus === 'LIVE';
    const startHint = blockedBy || (!isStandby ? "먼저 '다음 순서'로 지정하세요" : state.bazaarStatus !== 'LIVE' ? '바자회를 먼저 시작하세요' : '');
    const button = 'btn px-3 whitespace-nowrap';
    const disabled = 'btn-secondary';

    return (
        <li className={`panel p-5 flex flex-col xl:flex-row xl:items-center gap-4 ${item.status === 'RUNNING' ? 'ring-2 ring-primary/30' : ''}`}>
            <div className="flex items-center gap-3 flex-1 min-w-0">
                {item.imageUrl ? (
                    <img src={item.imageUrl} alt="" className="w-16 h-16 object-cover rounded-2xl shrink-0" />
                ) : (
                    <div className="w-16 h-16 rounded-2xl bg-primary/5 flex items-center justify-center text-primary shrink-0" aria-hidden="true"><Icon name="gift" size={27} /></div>
                )}
                <div className="min-w-0">
                    <div className="flex items-start flex-wrap gap-2">
                        <span className="font-bold break-words">{item.title}</span>
                        <span className={`badge shrink-0 ${badge.className}`}>{badge.label}</span>
                    </div>
                    <p className="text-sm text-gray-500 break-words mt-1">
                        {item.category || '미분류'} · 기부자 {item.provider} · 시작가 {formatWon(item.startPrice)}
                    </p>
                </div>
            </div>

            <div className="text-sm xl:w-44 xl:text-right shrink-0">
                {item.status === 'RUNNING' ? (
                    item.currentHighestBid ? (
                        <>
                            <span className="text-xs font-bold text-red-500">현재 최고가</span>
                            <p><b className="text-blue-600">{item.currentHighestBid.userName}</b> · {formatWon(item.currentHighestBid.amount)}</p>
                        </>
                    ) : (
                        <span className="text-gray-400">입찰 대기 중</span>
                    )
                ) : item.result ? (
                    <>
                        <span className="text-xs font-bold text-gray-400">낙찰 {item.result.paid && '· 입금 확인'}</span>
                        <p><b className="text-blue-600">{item.result.winnerName}</b> · {formatWon(item.result.finalPrice)}</p>
                    </>
                ) : item.lastAuctionUnsold ? (
                    <span className="text-gray-400">유찰</span>
                ) : null}
            </div>

            {item.status === 'RUNNING' ? (
                <RunningControls
                    auction={state.activeAuction?.auction}
                    clockOffset={state.clockOffset}
                    onExtend={() => onAction('extend', item)}
                    onClose={() => onAction('close', item)}
                />
            ) : (
                <div className="admin-item-actions">
                    <button
                        onClick={() => onAction('standby', item)}
                        disabled={!!blockedBy}
                        title={blockedBy}
                        className={`${button} flex-1 ${blockedBy ? disabled : isStandby ? 'btn-soft' : 'btn-secondary'}`}
                    >
                        {isStandby ? '순서 취소' : '다음 순서로'}
                    </button>
                    <button
                        onClick={() => onAction('start', item)}
                        disabled={!canStart}
                        title={startHint}
                        className={`${button} flex-1 ${canStart ? 'btn-primary' : disabled}`}
                    >
                        {item.hasBeenAuctioned ? '재경매 시작' : '경매 시작'}
                    </button>
                    <button onClick={() => onAction('edit', item)} aria-label={`${item.title} 수정`} className={`${button} btn-secondary`}><Icon name="edit" size={17} /></button>
                    <button onClick={() => onAction('delete', item)} aria-label={`${item.title} 삭제`} className={`${button} btn-secondary hover:text-red-600`}><Icon name="trash" size={17} /></button>
                </div>
            )}
        </li>
    );
}

export default function ItemsTab({ state }) {
    const toast = useToast();
    const [items, setItems] = useState(null);
    const [donors, setDonors] = useState(null);
    const [loadError, setLoadError] = useState('');
    const loadId = useRef(0);
    const [visibleCount, setVisibleCount] = useState(20);
    const [editing, setEditing] = useState(null);
    const [confirm, setConfirm] = useState(null); // { type: 'delete' | 'restart' | 'close', item }

    const load = useCallback(async () => {
        const id = ++loadId.current;
        setLoadError('');
        try {
            const [data, donorData] = await Promise.all([api.admin.getItems(), api.admin.getDonors()]);
            if (id === loadId.current) { setItems(data.items); setDonors(donorData.donors); }
        } catch (err) {
            if (id === loadId.current) setLoadError(errorMessage(err));
        }
    }, []);

    // The server pushes a snapshot on every bid and auction change: reload the list with it.
    useEffect(() => {
        load();
        return () => { loadId.current += 1; };
    }, [load, state.serverTime]);

    useEffect(() => {
        socket.on('settlement:update', load);
        socket.on('items:update', load);
        return () => { socket.off('settlement:update', load); socket.off('items:update', load); };
    }, [load]);

    const run = async (request) => {
        try {
            await request();
            await load();
            return true;
        } catch (err) {
            toast.error(errorMessage(err));
            return false;
        }
    };

    const onAction = (type, item) => {
        if (type === 'edit') return setEditing(item);
        if (type === 'delete' || type === 'close') return setConfirm({ type, item });
        if (type === 'start' && item.result) return setConfirm({ type: 'restart', item });
        if (type === 'start') return run(() => api.admin.startAuction(item.id));
        if (type === 'standby') return run(() => api.admin.toggleStandby(item.id));
        if (type === 'extend') return run(() => api.admin.extendAuction(state.activeAuction?.auction.id));
        return undefined;
    };

    const confirmed = async () => {
        const { type, item } = confirm;
        const succeeded = await run(() => type === 'delete' ? api.admin.deleteItem(item.id) : type === 'close' ? api.admin.closeAuction(item.id) : api.admin.startAuction(item.id));
        if (succeeded) setConfirm(null);
    };

    const runningItem = items?.find((item) => item.status === 'RUNNING') || null;

    return (
        <div className="space-y-8">
            <AddItemForm onChanged={load} donors={donors} />

            <div className="space-y-3">
                <h2 className="text-lg font-bold">물품 목록 {items && <span className="text-gray-400 font-normal">({items.length})</span>}</h2>
                {state.bazaarStatus !== 'LIVE' && (
                    <p className="notice notice-warning">
                        바자회가 진행 중이 아니어서 경매를 시작할 수 없습니다. ‘운영 설정’에서 바자회를 시작하세요.
                    </p>
                )}
                {loadError && <div className="notice notice-error flex-wrap"><p role="alert">{loadError}</p><button onClick={load} className="btn btn-secondary">다시 불러오기</button></div>}
                {!items && !loadError ? (
                    <p className="text-gray-500">불러오는 중...</p>
                ) : items?.length === 0 ? (
                    <p className="text-gray-500 panel p-6 text-center">등록된 물품이 없습니다. 위에서 등록하거나 CSV로 가져오세요.</p>
                ) : (
                    <ul className="space-y-3">
                        {items?.slice(0, visibleCount).map((item) => (
                            <ItemRow key={item.id} item={item} state={state} runningItem={runningItem} onAction={onAction} />
                        ))}
                    </ul>
                )}
            </div>

            {items && items.length > visibleCount && <button className="btn btn-secondary" onClick={() => setVisibleCount(visibleCount + 20)}>물품 더 보기 ({visibleCount}/{items.length})</button>}

            {editing && <EditItemModal item={editing} onClose={() => setEditing(null)} onChanged={load} donors={donors} />}

            {confirm?.type === 'delete' && (
                <ConfirmModal title="물품 삭제" confirmLabel="삭제" danger onConfirm={confirmed} onClose={() => setConfirm(null)}>
                    <b>{confirm.item.title}</b>을(를) 삭제할까요?
                    <br />
                    <span className="text-red-600 font-bold">이 물품의 모든 입찰·낙찰 기록이 함께 삭제</span>되어 누적 기부금과 참가자별 금액이 줄어듭니다.
                    되돌릴 수 없습니다.
                </ConfirmModal>
            )}
            {confirm?.type === 'close' && (
                <ConfirmModal title="경매 종료" confirmLabel="지금 종료" danger onConfirm={confirmed} onClose={() => setConfirm(null)}>
                    <b>{confirm.item.title}</b> 경매를 남은 시간과 관계없이 지금 종료합니다.
                    {confirm.item.currentHighestBid
                        ? ` 현재 최고 입찰자 ${confirm.item.currentHighestBid.userName} 님에게 ${formatWon(confirm.item.currentHighestBid.amount)}에 낙찰됩니다.`
                        : ' 입찰자가 없어 유찰 처리됩니다.'}
                </ConfirmModal>
            )}
            {confirm?.type === 'restart' && (
                <ConfirmModal title="재경매 시작" confirmLabel="재경매 시작" onConfirm={confirmed} onClose={() => setConfirm(null)}>
                    <b>{confirm.item.title}</b>은(는) 이미 <b>{confirm.item.result.winnerName}</b> 님에게 {formatWon(confirm.item.result.finalPrice)}에 낙찰되었습니다.
                    <br />
                    재경매에서 새 낙찰자가 나오면 기존 낙찰은 무효가 됩니다. 입찰자가 없으면 기존 낙찰이 유지됩니다.
                </ConfirmModal>
            )}
        </div>
    );
}
