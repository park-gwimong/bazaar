import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../api';
import useCountdown from '../../hooks/useCountdown';
import { csvToItems, ITEM_CSV_TEMPLATE } from '../../lib/csv';
import { formatTime, formatWon } from '../../lib/format';
import { resizeImage } from '../../lib/image';
import { ConfirmModal, Modal } from '../common/Modal';
import { useToast } from '../common/Toast';

const input = 'border p-2 rounded w-full';
const EMPTY_ITEM = { title: '', startPrice: '', provider: '', category: '', description: '' };
const toPayload = (form) => ({ ...form, startPrice: Number(form.startPrice) });

const STATUS_BADGE = {
    NONE: { label: '대기 전', className: 'bg-blue-50 text-blue-600' },
    STANDBY: { label: '다음 순서', className: 'bg-yellow-100 text-yellow-800' },
    RUNNING: { label: '경매 중', className: 'bg-red-100 text-red-700' },
    CLOSED: { label: '종료', className: 'bg-gray-200 text-gray-600' },
};

function ItemFields({ form, onChange, priceLocked }) {
    const set = (key) => (event) => onChange({ ...form, [key]: event.target.value });
    return (
        <>
            <input className={input} placeholder="물품명" aria-label="물품명" maxLength={100} value={form.title} onChange={set('title')} required />
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                <input className={input} type="number" min={0} max={999999} placeholder="시작가 (원)" aria-label="시작가" value={form.startPrice}
                    onChange={set('startPrice')} disabled={priceLocked} required />
                <input className={input} placeholder="기부자" aria-label="기부자" maxLength={50} value={form.provider} onChange={set('provider')} required />
                <input className={`${input} col-span-2 md:col-span-1`} placeholder="분류 (선택)" aria-label="분류" maxLength={30} value={form.category} onChange={set('category')} />
            </div>
            <textarea className={input} rows={2} placeholder="설명 (선택)" aria-label="설명" maxLength={500} value={form.description} onChange={set('description')} />
        </>
    );
}

function AddItemForm({ onChanged }) {
    const toast = useToast();
    const [form, setForm] = useState(EMPTY_ITEM);
    const fileInput = useRef(null);

    const create = async (event) => {
        event.preventDefault();
        try {
            await api.admin.createItem(toPayload(form));
            setForm(EMPTY_ITEM);
            toast.success('물품을 등록했습니다. 사진은 목록의 ✏️ 수정에서 추가할 수 있습니다.');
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
        <div className="bg-white p-4 md:p-6 rounded shadow">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                <h2 className="text-lg font-bold">물품 등록</h2>
                <div className="flex items-center gap-3">
                    <a href={templateUrl} download="items-template.csv" className="text-sm text-blue-600 hover:underline">CSV 양식</a>
                    <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden" onChange={importCsv} />
                    <button type="button" onClick={() => fileInput.current.click()} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded text-sm font-bold">
                        📂 CSV 가져오기
                    </button>
                </div>
            </div>
            <form onSubmit={create} className="space-y-2">
                <ItemFields form={form} onChange={setForm} />
                <button className="bg-black text-white px-6 py-2 rounded font-bold">등록</button>
            </form>
        </div>
    );
}

function EditItemModal({ item, onClose, onChanged }) {
    const toast = useToast();
    const [form, setForm] = useState({
        title: item.title,
        startPrice: item.startPrice,
        provider: item.provider,
        category: item.category || '',
        description: item.description || '',
    });
    const [imageUrl, setImageUrl] = useState(item.imageUrl);
    const [uploading, setUploading] = useState(false);
    const priceLocked = item.status === 'RUNNING' || item.status === 'CLOSED';

    const save = async (event) => {
        event.preventDefault();
        try {
            await api.admin.updateItem(item.id, toPayload(form));
            toast.success('수정했습니다.');
            onChanged();
            onClose();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    const uploadImage = async (event) => {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        setUploading(true);
        try {
            const data = await api.admin.setItemImage(item.id, await resizeImage(file));
            setImageUrl(data.item.imageUrl);
            onChanged();
        } catch (err) {
            toast.error(errorMessage(err, err.message));
        } finally {
            setUploading(false);
        }
    };

    const removeImage = async () => {
        try {
            await api.admin.removeItemImage(item.id);
            setImageUrl(null);
            onChanged();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    return (
        <Modal title="물품 수정" onClose={onClose}>
            <div className="mb-4">
                {imageUrl && <img src={imageUrl} alt="" className="w-full h-40 object-cover rounded mb-2" />}
                <div className="flex gap-2">
                    <label className="flex-1 text-center cursor-pointer bg-gray-200 hover:bg-gray-300 px-3 py-2 rounded text-sm font-bold">
                        {uploading ? '올리는 중...' : imageUrl ? '사진 바꾸기' : '📷 사진 추가'}
                        <input type="file" accept="image/*" className="hidden" onChange={uploadImage} disabled={uploading} />
                    </label>
                    {imageUrl && (
                        <button type="button" onClick={removeImage} className="bg-gray-200 hover:bg-red-100 hover:text-red-600 px-3 py-2 rounded text-sm font-bold">
                            사진 삭제
                        </button>
                    )}
                </div>
            </div>

            <form onSubmit={save} className="space-y-2">
                <ItemFields form={form} onChange={setForm} priceLocked={priceLocked} />
                {priceLocked && <p className="text-xs text-red-500">경매가 진행 중이거나 종료된 물품은 시작가를 변경할 수 없습니다.</p>}
                <div className="flex gap-2 justify-end pt-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded bg-gray-200 hover:bg-gray-300 font-bold">취소</button>
                    <button type="submit" className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold">저장</button>
                </div>
            </form>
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
                ⏱ {formatTime(seconds)}
            </span>
            <button onClick={onExtend} className="bg-blue-500 text-white px-4 py-2 rounded font-bold hover:bg-blue-600">+30초</button>
            <button onClick={onClose} className="bg-red-500 text-white px-4 py-2 rounded font-bold hover:bg-red-600">경매 종료</button>
        </div>
    );
}

function ItemRow({ item, state, runningItem, onAction }) {
    const badge = STATUS_BADGE[item.status] || STATUS_BADGE.NONE;
    const blockedBy = runningItem && runningItem.id !== item.id ? `다른 경매가 진행 중입니다 (${runningItem.title})` : '';
    const isStandby = item.status === 'STANDBY';
    const canStart = isStandby && !blockedBy && state.bazaarStatus === 'LIVE';
    const startHint = blockedBy || (!isStandby ? "먼저 '다음 순서'로 지정하세요" : state.bazaarStatus !== 'LIVE' ? '바자회를 먼저 시작하세요' : '');
    const button = 'font-bold py-2 px-3 rounded text-sm whitespace-nowrap';
    const disabled = 'bg-gray-100 text-gray-400 cursor-not-allowed';

    return (
        <li className={`bg-white p-4 rounded shadow flex flex-col md:flex-row md:items-center gap-3 ${item.status === 'RUNNING' ? 'ring-2 ring-red-400' : ''}`}>
            <div className="flex items-center gap-3 flex-1 min-w-0">
                {item.imageUrl ? (
                    <img src={item.imageUrl} alt="" className="w-14 h-14 object-cover rounded shrink-0" />
                ) : (
                    <div className="w-14 h-14 rounded bg-gray-100 flex items-center justify-center text-gray-300 shrink-0" aria-hidden="true">📦</div>
                )}
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="font-bold truncate">{item.title}</span>
                        <span className={`px-2 py-0.5 rounded text-xs font-bold shrink-0 ${badge.className}`}>{badge.label}</span>
                    </div>
                    <p className="text-sm text-gray-500 truncate">
                        {item.category || '미분류'} · 기부자 {item.provider} · 시작가 {formatWon(item.startPrice)}
                    </p>
                </div>
            </div>

            <div className="text-sm md:w-44 md:text-right shrink-0">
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
                <div className="flex gap-2 shrink-0">
                    <button
                        onClick={() => onAction('standby', item)}
                        disabled={!!blockedBy}
                        title={blockedBy}
                        className={`${button} flex-1 ${blockedBy ? disabled : isStandby ? 'bg-orange-100 text-orange-700 hover:bg-orange-200' : 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'}`}
                    >
                        {isStandby ? '순서 취소' : '다음 순서로'}
                    </button>
                    <button
                        onClick={() => onAction('start', item)}
                        disabled={!canStart}
                        title={startHint}
                        className={`${button} flex-1 ${canStart ? 'bg-blue-600 text-white hover:bg-blue-700' : disabled}`}
                    >
                        {item.hasBeenAuctioned ? '재경매 시작' : '경매 시작'}
                    </button>
                    <button onClick={() => onAction('edit', item)} aria-label={`${item.title} 수정`} className={`${button} bg-gray-200 text-gray-600 hover:bg-blue-100`}>✏️</button>
                    <button onClick={() => onAction('delete', item)} aria-label={`${item.title} 삭제`} className={`${button} bg-gray-200 text-gray-600 hover:bg-red-100`}>🗑️</button>
                </div>
            )}
        </li>
    );
}

export default function ItemsTab({ state }) {
    const toast = useToast();
    const [items, setItems] = useState(null);
    const [editing, setEditing] = useState(null);
    const [confirm, setConfirm] = useState(null); // { type: 'delete' | 'restart' | 'close', item }

    const load = useCallback(
        () => api.admin.getItems().then((data) => setItems(data.items)).catch((err) => toast.error(errorMessage(err))),
        [toast]
    );

    // The server pushes a snapshot on every bid and auction change: reload the list with it.
    useEffect(() => {
        load();
    }, [load, state.serverTime]);

    const run = async (request) => {
        try {
            await request();
            await load();
        } catch (err) {
            toast.error(errorMessage(err));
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

    const confirmed = () => {
        const { type, item } = confirm;
        setConfirm(null);
        if (type === 'delete') return run(() => api.admin.deleteItem(item.id));
        if (type === 'close') return run(() => api.admin.closeAuction(item.id));
        return run(() => api.admin.startAuction(item.id));
    };

    const runningItem = items?.find((item) => item.status === 'RUNNING') || null;

    return (
        <div className="space-y-6 max-w-5xl">
            <AddItemForm onChanged={load} />

            <div className="space-y-3">
                <h2 className="text-lg font-bold">물품 목록 {items && <span className="text-gray-400 font-normal">({items.length})</span>}</h2>
                {state.bazaarStatus !== 'LIVE' && (
                    <p className="text-sm bg-yellow-50 border border-yellow-200 text-yellow-800 rounded p-3">
                        바자회가 진행 중이 아니어서 경매를 시작할 수 없습니다. ‘운영 설정’에서 바자회를 시작하세요.
                    </p>
                )}
                {!items ? (
                    <p className="text-gray-500">불러오는 중...</p>
                ) : items.length === 0 ? (
                    <p className="text-gray-500 bg-white p-6 rounded shadow text-center">등록된 물품이 없습니다. 위에서 등록하거나 CSV로 가져오세요.</p>
                ) : (
                    <ul className="space-y-3">
                        {items.map((item) => (
                            <ItemRow key={item.id} item={item} state={state} runningItem={runningItem} onAction={onAction} />
                        ))}
                    </ul>
                )}
            </div>

            {editing && <EditItemModal item={editing} onClose={() => setEditing(null)} onChanged={load} />}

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
