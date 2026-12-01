import React, { useId, useRef } from 'react';
import Icon from './Icon';

/** A photo picker with an application-owned empty state, filename and preview. */
export default function ItemPhotoField({ imageUrl, fileName, pending, pendingLabel = '사진을 준비하고 있어요...', error, onSelect, onRemove, removeLabel = '사진 삭제' }) {
    const id = useId();
    const fileInput = useRef(null);
    const descriptions = `${id}-status ${id}-help${error ? ` ${id}-error` : ''}`;
    const select = (event) => {
        const file = event.target.files[0];
        event.target.value = '';
        if (file) onSelect(file);
    };
    return <div>
        <label htmlFor={`${id}-file`} className="field-label">물품 사진 (선택)</label>
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 space-y-4">
            <input ref={fileInput} id={`${id}-file`} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={pending} onChange={select} />
            {imageUrl ? <img src={imageUrl} alt="물품 사진 미리 보기" className="w-full h-40 rounded-xl object-contain bg-white" /> : <div className="flex items-start gap-3">
                <span className="flex items-center justify-center w-11 h-11 bg-white rounded-xl text-primary shrink-0"><Icon name="image" size={23} /></span>
                <div className="min-w-0"><p className="text-sm font-semibold">사진으로 물품을 소개해주세요</p><p className="text-sm text-gray-500 mt-1">물품의 상태가 잘 보이는 사진이 좋아요.</p></div>
            </div>}
            <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-soft" onClick={() => fileInput.current.click()} disabled={pending} aria-describedby={descriptions} aria-invalid={!!error}><Icon name="upload" size={17} />{imageUrl ? '사진 바꾸기' : '사진 선택'}</button>
                {imageUrl && <button type="button" className="btn btn-secondary" onClick={onRemove} disabled={pending}>{removeLabel}</button>}
            </div>
            <p id={`${id}-status`} role="status" className="text-sm text-gray-600 break-all">{pending ? pendingLabel : imageUrl ? fileName || '등록된 사진' : '사진 없이도 등록할 수 있어요.'}</p>
            <p id={`${id}-help`} className="text-xs text-gray-500">JPG, PNG, WEBP · 사진은 크기를 줄여 등록해요.</p>
        </div>
        {error && <p id={`${id}-error`} role="alert" className="field-error">{error}</p>}
    </div>;
}
