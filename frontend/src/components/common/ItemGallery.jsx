import React, { useEffect, useRef, useState } from 'react';
import useSnapTrack from '../../hooks/useSnapTrack';
import Icon from './Icon';
import PhotoViewer from './PhotoViewer';

/**
 * An item's photos one at a time. Swipe or scroll the track (it snaps per photo, and arrow keys work once focused),
 * or use the previous/next buttons and thumbnails. Clicking a photo, or the expand button, opens it full screen.
 * Without photos it shows the gift placeholder.
 */
export default function ItemGallery({ images = [], title }) {
    const [failed, setFailed] = useState({});
    const [viewing, setViewing] = useState(null);
    const expandButton = useRef(null);
    const count = images.length;
    const { track, index, goTo, followScroll } = useSnapTrack(count);
    const imagesKey = images.join('\n');
    // The viewer skips photos that failed to load.
    const viewable = images.filter((src) => !failed[src]);

    // A live update may replace the photos: start again from the cover.
    useEffect(() => {
        goTo(0, true);
        setViewing(null);
    }, [imagesKey, goTo]);

    // Focus returns to the expand button when the viewer closes, even when the photo opened it.
    const openViewer = (position) => {
        expandButton.current?.focus({ preventScroll: true });
        setViewing(position);
    };
    const closeViewer = (lastIndex) => {
        setViewing(null);
        goTo(lastIndex, true);
    };
    const photo = (src, position) => {
        const alt = count > 1 ? `${title} 사진 ${position + 1}` : title;
        if (failed[src]) return <div className="item-placeholder" role="img" aria-label={`${title} ${position + 1}번째 사진을 불러오지 못했어요`}><Icon name="gift" /></div>;
        // The visible expand button is the keyboard route; the photo itself is a large pointer target.
        return <button type="button" className="gallery-zoom" tabIndex={-1} onClick={() => openViewer(position)} aria-label={`${alt} 크게 보기`}>
            <img src={src} alt={alt} loading={position === 0 ? 'eager' : 'lazy'} draggable="false" onError={() => setFailed((previous) => ({ ...previous, [src]: true }))} />
        </button>;
    };

    if (count === 0) {
        return <div className="gallery"><div className="gallery-track"><div className="gallery-slide"><div className="item-placeholder" role="img" aria-label="등록된 사진이 없어요"><Icon name="gift" /></div></div></div></div>;
    }
    return <section className="gallery" aria-roledescription="사진 슬라이드" aria-label={`${title} 사진 ${count}장`}>
        <div className="gallery-stage">
            <div ref={track} className="gallery-track" tabIndex={count > 1 ? 0 : undefined} onScroll={followScroll} aria-label={count > 1 ? '사진 목록, 좌우로 넘겨 보기' : undefined}>
                {images.map((src, position) => <div key={src} className="gallery-slide" aria-roledescription="사진" aria-label={`${count}장 중 ${position + 1}번째`} aria-hidden={position !== index}>{photo(src, position)}</div>)}
            </div>
            {!failed[images[index]] && <button ref={expandButton} type="button" className="gallery-expand" onClick={() => openViewer(index)} aria-label={count > 1 ? `${index + 1}번째 사진 크게 보기` : '사진 크게 보기'} aria-haspopup="dialog"><Icon name="expand" size={20} /></button>}
            {count > 1 && <>
                <button type="button" className="gallery-nav gallery-prev" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="이전 사진"><Icon name="chevronLeft" size={22} /></button>
                <button type="button" className="gallery-nav gallery-next" onClick={() => goTo(index + 1)} disabled={index === count - 1} aria-label="다음 사진"><Icon name="chevronRight" size={22} /></button>
                <span className="gallery-counter" aria-hidden="true">{index + 1} / {count}</span>
            </>}
        </div>
        {count > 1 && <div className="gallery-thumbs">
            {images.map((src, position) => <button key={src} type="button" className="gallery-thumb" onClick={() => goTo(position)} aria-current={position === index} aria-label={`${position + 1}번째 사진 보기`}>
                {failed[src] ? <Icon name="gift" /> : <img src={src} alt="" loading="lazy" />}
            </button>)}
        </div>}
        {viewing !== null && viewable.length > 0 && <PhotoViewer images={viewable} title={title} startIndex={Math.max(viewable.indexOf(images[viewing]), 0)} onClose={(last) => closeViewer(images.indexOf(viewable[last]))} />}
    </section>;
}
