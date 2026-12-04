import React, { useState } from 'react';
import { api, errorMessage } from '../../api';
import { resizeImage } from '../../lib/image';
import { Modal } from '../common/Modal';
import { useToast } from '../common/Toast';
import Form from '../common/Form';
import ItemFields from '../common/ItemFields';
import ItemPhotoField from '../common/ItemPhotoField';

const toPayload = (form) => ({ ...form, startPrice: Number(form.startPrice) });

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
