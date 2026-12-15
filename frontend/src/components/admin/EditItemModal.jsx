import React, { useState } from 'react';
import { api, errorMessage } from '../../api';
import { Modal } from '../common/Modal';
import { useToast } from '../common/Toast';
import Form from '../common/Form';
import ItemFields from '../common/ItemFields';
import ItemPhotosField, { photosFromUrls, photoValues, samePhotos } from '../common/ItemPhotosField';

/** Administrator item editor, shared by the admin items tab and the public catalog. */
export default function EditItemModal({ item, onClose, onChanged, donors }) {
    const toast = useToast();
    const [form, setForm] = useState({
        title: item.title,
        startPrice: item.startPrice,
        donorId: item.donorId || '',
        category: item.category || '',
        description: item.description || '',
    });
    const [photos, setPhotos] = useState(() => photosFromUrls(item.images));
    const [preparingPhoto, setPreparingPhoto] = useState(false);
    const [saving, setSaving] = useState(false);
    const priceLocked = item.status === 'RUNNING' || item.status === 'CLOSED';
    const busy = saving || preparingPhoto;

    const save = async () => {
        setSaving(true);
        try {
            // Unchanged photos are not sent, so the server keeps them as they are.
            const images = samePhotos(photos, item.images) ? {} : { images: photoValues(photos) };
            await api.admin.updateItem(item.id, { ...form, startPrice: Number(form.startPrice), ...images });
            toast.success('수정했습니다.');
            onChanged();
            onClose();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally { setSaving(false); }
    };

    return (
        <Modal title="물품 수정" onClose={busy ? () => {} : onClose} closeDisabled={busy}>
            <Form noValidate onSubmit={save} disabled={preparingPhoto}>
                <ItemFields form={form} onChange={setForm} priceLocked={priceLocked} donors={donors} />
                {priceLocked && <p className="text-xs text-red-500">경매가 진행 중이거나 종료된 물품은 시작가를 변경할 수 없습니다.</p>}
                <ItemPhotosField photos={photos} onChange={setPhotos} onBusyChange={setPreparingPhoto} />
                <p className="field-help">사진 추가·삭제·대표 사진 변경은 저장하면 반영돼요.</p>
                <div className="flex gap-2 justify-end pt-2">
                    <button type="button" onClick={onClose} className="btn btn-secondary">취소</button>
                    <button type="submit" className="btn btn-primary">저장</button>
                </div>
            </Form>
        </Modal>
    );
}
