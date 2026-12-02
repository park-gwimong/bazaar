import React, { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../api';
import { socket } from '../../lib/socket';
import { resizeImage } from '../../lib/image';
import ItemCard from '../landing/ItemCard';
import useItemPages from '../../hooks/useItemPages';
import Form from '../common/Form';
import ItemFields from '../common/ItemFields';
import ItemPhotoField from '../common/ItemPhotoField';
import { ConfirmModal } from '../common/Modal';
import Icon from '../common/Icon';
import { useToast } from '../common/Toast';

function MyItemForm({ donor, onCreated, onCancel, onBusyChange, onDirtyChange }) {
    const [form, setForm] = useState({ title: '', startPrice: '', category: '', description: '' });
    const [photo, setPhoto] = useState(null);
    const [photoName, setPhotoName] = useState('');
    const [photoError, setPhotoError] = useState('');
    const [preparingPhoto, setPreparingPhoto] = useState(false);
    useEffect(() => {
        onDirtyChange(Object.values(form).some((value) => value !== '') || !!photo);
    }, [form, photo, onDirtyChange]);
    const selectPhoto = async (file) => {
        setPhotoError('');
        setPreparingPhoto(true);
        onBusyChange(true);
        try {
            setPhoto(await resizeImage(file));
            setPhotoName(file.name);
        } catch {
            setPhotoError('사진을 읽지 못했어요. JPG, PNG, WEBP 파일을 다시 선택해주세요.');
        } finally { setPreparingPhoto(false); onBusyChange(false); }
    };
    const save = async () => {
        onBusyChange(true);
        try {
            await api.createMyItem({ ...form, startPrice: Number(form.startPrice), ...(photo ? { dataUrl: photo } : {}) });
            onCreated();
        } finally { onBusyChange(false); }
    };
    return <Form noValidate onSubmit={save} disabled={preparingPhoto}>
        <p className="text-sm text-gray-500">등록한 물품은 기부 물품 목록에 공개돼요. 운영진이 경매 순서를 정해 진행해요.</p>
        <ItemFields form={form} onChange={setForm} donor={donor} autoFocus />
        <ItemPhotoField imageUrl={photo} fileName={photoName} pending={preparingPhoto} error={photoError} onSelect={selectPhoto} onRemove={() => { setPhoto(null); setPhotoName(''); setPhotoError(''); }} removeLabel="선택한 사진 빼기" />
        <div className="form-actions flex flex-wrap gap-2"><button className="btn btn-primary">물품 등록 완료</button><button type="button" className="btn btn-secondary" onClick={onCancel}>취소</button></div>
    </Form>;
}

export default function MyItemsSection({ donor }) {
    const [creating, setCreating] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [leaveUrl, setLeaveUrl] = useState(null);
    const leaveAllowed = useRef(false);
    const registerButton = useRef(null);
    const wasCreating = useRef(false);
    const { items, loading, error, hasMore, loadMore, retry, refresh } = useItemPages(api.getMyItems, 5);
    const toast = useToast();
    useEffect(() => {
        if (!creating || (!busy && !dirty)) return undefined;
        const preventLeave = (event) => {
            if (leaveAllowed.current) return;
            event.preventDefault();
            event.returnValue = '';
        };
        const confirmNavigation = (event) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const link = event.target.closest?.('a[href]');
            if (!link || link.getAttribute('href').startsWith('#') || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
            event.preventDefault();
            setLeaveUrl(link.href);
        };
        window.addEventListener('beforeunload', preventLeave);
        document.addEventListener('click', confirmNavigation);
        return () => {
            window.removeEventListener('beforeunload', preventLeave);
            document.removeEventListener('click', confirmNavigation);
        };
    }, [busy, dirty, creating]);
    useEffect(() => {
        if (wasCreating.current && !creating) registerButton.current?.focus();
        wasCreating.current = creating;
    }, [creating]);
    useEffect(() => {
        const changed = (snapshot) => {
            if (['start', 'standby', 'end'].includes(snapshot.event?.type)) refresh();
        };
        const settingsChanged = () => refresh();
        socket.on('auction:snapshot', changed);
        socket.on('settings:update', settingsChanged);
        return () => { socket.off('auction:snapshot', changed); socket.off('settings:update', settingsChanged); };
    }, [refresh]);
    const created = () => {
        setCreating(false);
        toast.success('물품을 등록했어요. 아래 내 기부 물품에서 확인할 수 있어요.');
        refresh();
    };
    return <section className="space-y-6" aria-labelledby="my-items-title">
        {leaveUrl && <ConfirmModal title="작성 중인 물품이 있어요" confirmLabel="이동하기" cancelLabel="계속 작성" onClose={() => setLeaveUrl(null)} onConfirm={() => { leaveAllowed.current = true; window.location.assign(leaveUrl); }}>다른 화면으로 이동하면 입력한 내용과 선택한 사진이 사라져요.</ConfirmModal>}
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 id="my-items-title" className="text-xl font-bold">{creating ? '새 물품 등록' : '내 기부 물품'}</h2><p className="text-sm text-gray-500 mt-1 break-words">{donor.name} 님의 나눔</p></div>
            {!creating && <button ref={registerButton} className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="gift" size={17} />물품 등록</button>}
        </div>
        {creating ? <div className="panel p-5 sm:p-8 max-w-3xl"><MyItemForm donor={donor} onCreated={created} onCancel={() => setCreating(false)} onBusyChange={setBusy} onDirtyChange={setDirty} /></div> : <>
            {items.length > 0 && <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-5">{items.map((item) => <ItemCard key={item.id} item={item} showStatus />)}</div>}
            {error ? <div className="notice notice-error flex-col"><p role="alert">{errorMessage(error, '내 기부 물품을 불러오지 못했어요.')}</p><button className="btn btn-secondary" onClick={retry}>물품 다시 불러오기</button></div> : loading ? <p role="status" className="text-sm text-gray-500">내 기부 물품을 불러오고 있어요...</p> : items.length === 0 ? <div className="empty-state bg-gray-50 rounded-2xl py-6"><Icon name="gift" size={26} /><p className="text-sm">아직 등록한 물품이 없어요.<br />나누고 싶은 첫 물품을 등록해주세요.</p></div> : null}
            {hasMore && !loading && !error && <button className="btn btn-secondary w-full" onClick={loadMore}>내 기부 물품 더 보기</button>}
        </>}
    </section>;
}
