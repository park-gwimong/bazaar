import React, { useState } from 'react';
import { api, errorMessage } from '../../api';
import useItemPages from '../../hooks/useItemPages';
import useItemLike from '../../hooks/useItemLike';
import Icon from '../common/Icon';
import ItemCard from './ItemCard';
import { ConfirmModal } from '../common/Modal';
import { useToast } from '../common/Toast';
import EditItemModal from '../admin/EditItemModal';

/** Edit and delete controls for an administrator browsing the public catalog. */
function useAdminItemActions(enabled, refresh) {
    const toast = useToast();
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [donors, setDonors] = useState(null);
    const edit = (item) => {
        setEditing(item);
        if (!donors) api.admin.getDonors().then((data) => setDonors(data.donors)).catch((err) => toast.error(errorMessage(err, '기부자 목록을 불러오지 못했어요.')));
    };
    const remove = async () => {
        try {
            await api.admin.deleteItem(deleting.id);
            toast.success('물품을 삭제했어요.');
            setDeleting(null);
            refresh();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };
    const actions = (item) => !enabled ? null : item.status === 'RUNNING'
        ? <p className="text-xs text-gray-500">경매 중인 물품은 운영자 화면에서 관리해주세요.</p>
        : <>
            <button type="button" className="btn btn-secondary flex-1" onClick={() => edit(item)} aria-label={`${item.title} 수정 (운영자)`}><Icon name="edit" size={16} />수정</button>
            <button type="button" className="btn btn-secondary flex-1 hover:text-red-600" onClick={() => setDeleting(item)} aria-label={`${item.title} 삭제 (운영자)`}><Icon name="trash" size={16} />삭제</button>
        </>;
    const modals = enabled && <>
        {editing && <EditItemModal item={editing} donors={donors} onChanged={refresh} onClose={() => setEditing(null)} />}
        {deleting && <ConfirmModal title="물품 삭제" confirmLabel="삭제" danger onConfirm={remove} onClose={() => setDeleting(null)}>
            <b className="break-words">{deleting.title}</b>을(를) 삭제할까요?
            <br />
            <span className="text-red-600 font-bold">이 물품의 모든 입찰·낙찰 기록이 함께 삭제</span>되어 누적 기부금과 참가자별 금액이 줄어듭니다.
            되돌릴 수 없습니다.
        </ConfirmModal>}
    </>;
    return { actions, modals };
}

export default function ItemCatalog({ preview = false, isAdmin = false, liked = false }) {
    const { items, loading, error, hasMore, loadMore, retry, refresh, updateItem } = useItemPages(liked ? api.getLikedItems : api.getItems, preview ? 3 : 9);
    const admin = useAdminItemActions(isAdmin && !preview, refresh);
    const toggleLike = useItemLike(updateItem);
    return <>
        {admin.modals}
        {isAdmin && !preview && <p className="notice notice-warning mb-5">운영자로 로그인되어 있어 물품을 바로 수정하거나 삭제할 수 있어요.</p>}
        {items.length > 0 && <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-5">{items.map((item) => <ItemCard key={item.id} item={item} showStatus={isAdmin && !preview} actions={admin.actions(item)} onLike={toggleLike} />)}</div>}
        {items.length === 0 && !loading && !error && (liked
            ? <div className="panel empty-state"><span className="text-4xl" aria-hidden="true">🤍</span><p className="font-semibold text-gray-700">아직 좋아요한 물품이 없어요</p><p className="text-sm">전체 물품에서 마음에 드는 물품의 하트를 눌러보세요.</p><a href="/items" className="btn btn-secondary mt-2">전체 물품 보기</a></div>
            : <div className="panel empty-state"><Icon name="gift" size={40} /><p className="font-semibold text-gray-700">아직 준비 중이에요</p><p className="text-sm">기부 물품이 등록되면 여기에 보여드릴게요.</p></div>)}
        <div className="min-h-[76px] flex flex-col items-center justify-center gap-3 mt-4" aria-live="polite">
            {loading ? <div className="flex items-center gap-3 text-sm text-gray-500" role="status"><span className="loading-spinner" />물품을 불러오고 있어요</div> : error ? <><p className="field-error" role="alert">물품을 불러오지 못했어요.</p><button onClick={retry} className="btn btn-secondary">다시 불러오기</button></> : preview ? <a href="/items" className="btn btn-secondary px-8">전체 물품 보기<Icon name="arrow-right" size={17} /></a> : hasMore ? <button onClick={loadMore} className="btn btn-secondary px-10">물품 더 보기</button> : items.length > 0 && <p className="text-sm text-gray-500">{liked ? '좋아요한 물품을 모두 둘러봤어요' : '모든 기부 물품을 둘러봤어요'}</p>}
        </div>
    </>;
}
