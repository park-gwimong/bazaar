import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ItemGallery from './ItemGallery';

// jsdom has no element scrolling and no modal dialogs.
Element.prototype.scrollTo ??= function scrollTo({ left }) { this.scrollLeft = left; };
HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };

afterEach(cleanup);

describe('ItemGallery', () => {
    it('shows the placeholder when the item has no photos', () => {
        render(<ItemGallery images={[]} title="텀블러" />);
        expect(screen.getByRole('img', { name: '등록된 사진이 없어요' })).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('shows a single photo without navigation', () => {
        render(<ItemGallery images={['/uploads/a.jpg']} title="텀블러" />);
        expect(screen.getByRole('img', { name: '텀블러' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: '다음 사진' })).toBeNull();
    });

    it('moves between photos with the buttons and thumbnails', () => {
        render(<ItemGallery images={['/a.jpg', '/b.jpg', '/c.jpg']} title="텀블러" />);
        const current = () => screen.getAllByRole('button', { name: /번째 사진 보기/ }).findIndex((thumb) => thumb.getAttribute('aria-current') === 'true');
        expect(current()).toBe(0);
        expect(screen.getByRole('button', { name: '이전 사진' }).disabled).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: '다음 사진' }));
        expect(current()).toBe(1);
        fireEvent.click(screen.getByRole('button', { name: '3번째 사진 보기' }));
        expect(current()).toBe(2);
        expect(screen.getByRole('button', { name: '다음 사진' }).disabled).toBe(true);
        expect(screen.getByText('3 / 3')).toBeTruthy();
    });
});

describe('ItemGallery full-screen viewer', () => {
    const current = () => screen.getAllByRole('button', { name: /번째 사진 보기/ }).findIndex((thumb) => thumb.getAttribute('aria-current') === 'true');
    const viewer = () => document.querySelector('dialog.photo-viewer');

    it('opens at the photo shown and continues the gallery from the last photo viewed', () => {
        render(<ItemGallery images={['/a.jpg', '/b.jpg', '/c.jpg']} title="텀블러" />);
        fireEvent.click(screen.getByRole('button', { name: '2번째 사진 보기' }));
        fireEvent.click(screen.getByRole('button', { name: '2번째 사진 크게 보기' }));
        expect(viewer().open).toBe(true);
        expect(viewer().querySelector('.photo-viewer-counter').textContent).toBe('2 / 3');

        fireEvent.keyDown(viewer(), { key: 'ArrowRight' });
        expect(viewer().querySelector('.photo-viewer-counter').textContent).toBe('3 / 3');
        fireEvent.click(screen.getByRole('button', { name: '크게 보기 닫기' }));
        expect(viewer()).toBeNull();
        expect(current()).toBe(2);
    });

    it('opens from the photo itself and closes with Esc', () => {
        render(<ItemGallery images={['/a.jpg']} title="텀블러" />);
        fireEvent.click(screen.getByRole('button', { name: '텀블러 크게 보기' }));
        expect(viewer().open).toBe(true);
        expect(viewer().querySelector('.photo-viewer-counter')).toBeNull();
        fireEvent(viewer(), new Event('cancel', { cancelable: true }));
        expect(viewer()).toBeNull();
    });
});
