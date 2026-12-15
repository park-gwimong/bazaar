import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import useSnapTrack from '../../hooks/useSnapTrack';
import Icon from './Icon';

/**
 * Full-screen photo viewer over everything else, opened at `startIndex`.
 * Swipe, the arrow keys or the buttons move between photos; Esc or the close button calls `onClose(index)`
 * with the photo last shown, so the opener can continue from there.
 */
export default function PhotoViewer({ images, title, startIndex = 0, onClose }) {
    const dialog = useRef(null);
    const titleId = useId();
    const count = images.length;
    const { track, index, goTo, followScroll } = useSnapTrack(count);
    const latest = useRef(index);
    latest.current = index;
    const close = () => onClose(latest.current);

    useEffect(() => {
        const node = dialog.current;
        const previouslyFocused = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        node.showModal();
        document.body.style.overflow = 'hidden';
        // The track has a width only once the dialog is open.
        goTo(startIndex, true);
        return () => {
            node.close();
            document.body.style.overflow = previousOverflow;
            if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
        };
        // Opening happens once; later index changes come from the viewer itself.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onKeyDown = (event) => {
        if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(index - 1); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); goTo(index + 1); }
    };

    return createPortal(
        <dialog ref={dialog} className="photo-viewer" aria-labelledby={titleId} onKeyDown={onKeyDown} onCancel={(event) => { event.preventDefault(); close(); }}>
            <div className="photo-viewer-bar">
                <p id={titleId} className="photo-viewer-title">{title}</p>
                {count > 1 && <span className="photo-viewer-counter" aria-live="polite">{index + 1} / {count}</span>}
                <button type="button" className="photo-viewer-close" onClick={close} aria-label="크게 보기 닫기"><Icon name="close" size={24} /></button>
            </div>
            <div ref={track} className="photo-viewer-track" onScroll={followScroll}>
                {images.map((src, position) => <div key={src} className="photo-viewer-slide" aria-hidden={position !== index}>
                    <img src={src} alt={count > 1 ? `${title} 사진 ${position + 1}` : title} draggable="false" />
                </div>)}
            </div>
            {count > 1 && <>
                <button type="button" className="photo-viewer-nav photo-viewer-prev" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="이전 사진"><Icon name="chevronLeft" size={26} /></button>
                <button type="button" className="photo-viewer-nav photo-viewer-next" onClick={() => goTo(index + 1)} disabled={index === count - 1} aria-label="다음 사진"><Icon name="chevronRight" size={26} /></button>
            </>}
        </dialog>,
        document.body
    );
}
