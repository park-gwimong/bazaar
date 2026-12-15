import React, { useId, useRef, useState } from 'react';
import { resizeImage } from '../../lib/image';
import Icon from './Icon';

/** Must match MAX_ITEM_IMAGES on the server. */
export const MAX_PHOTOS = 5;

let photoKey = 0;

/** Field entries for an item's saved photo URLs. A new photo carries its data URL as `src`. */
export const photosFromUrls = (urls = []) => urls.map((url) => ({ key: url, src: url }));
/** The API's `images`: saved URLs to keep and data URLs to add, in display order. */
export const photoValues = (photos) => photos.map((photo) => photo.src);
/** Whether the field still shows exactly the saved photos, in the same order. */
export const samePhotos = (photos, urls = []) => photos.length === urls.length && photos.every((photo, index) => photo.src === urls[index]);

/**
 * Picks up to MAX_PHOTOS photos with an application-owned empty state, previews, removal and cover choice.
 * Photos are shrunk in the browser; the parent saves them with the rest of the form.
 */
export default function ItemPhotosField({ photos, onChange, onBusyChange = () => {} }) {
    const id = useId();
    const fileInput = useRef(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const remaining = MAX_PHOTOS - photos.length;
    const descriptions = `${id}-status ${id}-help${error ? ` ${id}-error` : ''}`;

    const select = async (event) => {
        const files = Array.from(event.target.files);
        event.target.value = '';
        if (!files.length) return;
        const chosen = files.slice(0, remaining);
        setError('');
        setPending(true);
        onBusyChange(true);
        const added = [];
        let failed = 0;
        for (const file of chosen) {
            try {
                added.push({ key: `new-${++photoKey}`, src: await resizeImage(file), name: file.name });
            } catch {
                failed += 1;
            }
        }
        const problems = [
            files.length > chosen.length && `사진은 ${MAX_PHOTOS}장까지 등록할 수 있어 ${chosen.length}장만 추가했어요.`,
            failed > 0 && `사진 ${failed}장을 읽지 못했어요. JPG, PNG, WEBP 파일을 다시 선택해주세요.`,
        ].filter(Boolean);
        setError(problems.join(' '));
        if (added.length) onChange([...photos, ...added]);
        setPending(false);
        onBusyChange(false);
    };
    const remove = (index) => {
        setError('');
        onChange(photos.filter((_, position) => position !== index));
    };
    const makeCover = (index) => onChange([photos[index], ...photos.filter((_, position) => position !== index)]);

    return <div>
        <div className="flex items-baseline justify-between gap-3">
            <label htmlFor={`${id}-file`} className="field-label">물품 사진 (선택)</label>
            <span className="text-sm text-gray-500 font-mono" aria-label={`${MAX_PHOTOS}장 중 ${photos.length}장 선택`}>{photos.length}/{MAX_PHOTOS}</span>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 space-y-4">
            <input ref={fileInput} id={`${id}-file`} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={pending || remaining <= 0} onChange={select} />
            {photos.length > 0 ? <ul className="photo-grid" aria-label="선택한 사진">
                {photos.map((photo, index) => <li key={photo.key} className={`photo-tile ${index === 0 ? 'is-cover' : ''}`}>
                    <img src={photo.src} alt={`물품 사진 ${index + 1}${index === 0 ? ' (대표 사진)' : ''} 미리 보기`} />
                    {index === 0 && <span className="photo-cover-badge" aria-hidden="true">대표</span>}
                    <button type="button" className="photo-remove" onClick={() => remove(index)} disabled={pending} aria-label={`${index + 1}번째 사진 빼기`}><Icon name="close" size={16} /></button>
                    {index > 0 && <button type="button" className="photo-make-cover" onClick={() => makeCover(index)} disabled={pending} aria-label={`${index + 1}번째 사진을 대표 사진으로 지정`}>대표로</button>}
                </li>)}
            </ul> : <div className="flex items-start gap-3">
                <span className="flex items-center justify-center w-11 h-11 bg-white rounded-xl text-primary shrink-0"><Icon name="image" size={23} /></span>
                <div className="min-w-0"><p className="text-sm font-semibold">사진으로 물품을 소개해주세요</p><p className="text-sm text-gray-500 mt-1">여러 각도에서 찍은 사진이 있으면 물품의 상태가 잘 보여요.</p></div>
            </div>}
            <button type="button" className="btn btn-soft" onClick={() => fileInput.current.click()} disabled={pending || remaining <= 0} aria-describedby={descriptions} aria-invalid={!!error}><Icon name="upload" size={17} />{photos.length ? '사진 추가' : '사진 선택'}</button>
            <p id={`${id}-status`} role="status" className="text-sm text-gray-600">{pending ? '사진을 준비하고 있어요...' : photos.length ? `사진 ${photos.length}장 · 첫 번째 사진이 목록과 경매 화면에 대표로 보여요.${remaining <= 0 ? ' 더 추가하려면 사진을 빼주세요.' : ''}` : '사진 없이도 등록할 수 있어요.'}</p>
            <p id={`${id}-help`} className="text-xs text-gray-500">JPG, PNG, WEBP · 최대 {MAX_PHOTOS}장 · 여러 장을 한 번에 고를 수 있어요. 사진은 크기를 줄여 등록해요.</p>
        </div>
        {error && <p id={`${id}-error`} role="alert" className="field-error">{error}</p>}
    </div>;
}
