import { useCallback, useRef } from 'react';
import { api, errorMessage } from '../api';
import { useToast } from '../components/common/Toast';

/** Optimistic like toggle for items held by useItemPages. Guests are asked to log in. */
export default function useItemLike(updateItem) {
    const toast = useToast();
    const pending = useRef(new Set());
    return useCallback(async (item) => {
        if (pending.current.has(item.id)) return;
        pending.current.add(item.id);
        const liked = !item.liked;
        updateItem(item.id, { liked, likeCount: Math.max(0, (item.likeCount || 0) + (liked ? 1 : -1)) });
        try {
            const result = await (liked ? api.likeItem(item.id) : api.unlikeItem(item.id));
            updateItem(item.id, { liked: result.liked, likeCount: result.likeCount, likerNames: result.likerNames });
        } catch (err) {
            updateItem(item.id, { liked: item.liked, likeCount: item.likeCount, likerNames: item.likerNames });
            toast.error(err?.response?.status === 401 ? '로그인하면 마음에 드는 물품에 좋아요를 누를 수 있어요.' : errorMessage(err, '좋아요를 반영하지 못했어요.'));
        } finally {
            pending.current.delete(item.id);
        }
    }, [updateItem, toast]);
}
