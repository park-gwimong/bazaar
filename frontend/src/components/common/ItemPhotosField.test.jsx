import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ItemPhotosField, { MAX_PHOTOS, photosFromUrls, photoValues, samePhotos } from './ItemPhotosField';

vi.mock('../../lib/image', () => ({
    resizeImage: vi.fn(async (file) => {
        if (file.name.startsWith('broken')) throw new Error('unreadable');
        return `data:image/jpeg;base64,${file.name}`;
    }),
}));

afterEach(cleanup);

/** The field with its own state, reporting each change. */
function Harness({ initial = [], onChange = () => {} }) {
    const [photos, setPhotos] = useState(() => photosFromUrls(initial));
    return <ItemPhotosField photos={photos} onChange={(next) => { setPhotos(next); onChange(next); }} />;
}

const choose = (...names) => {
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: names.map((name) => new File(['x'], name, { type: 'image/jpeg' })) } });
};
const previews = () => screen.queryAllByRole('img').map((image) => image.getAttribute('src'));

describe('photo list helpers', () => {
    it('send saved URLs and new data URLs in display order', () => {
        const photos = [...photosFromUrls(['/uploads/a.jpg']), { key: 'new-1', src: 'data:image/jpeg;base64,b' }];
        expect(photoValues(photos)).toEqual(['/uploads/a.jpg', 'data:image/jpeg;base64,b']);
    });

    it('detect any change of the saved photos, including order', () => {
        expect(samePhotos(photosFromUrls(['/a', '/b']), ['/a', '/b'])).toBe(true);
        expect(samePhotos(photosFromUrls(['/b', '/a']), ['/a', '/b'])).toBe(false);
        expect(samePhotos([], undefined)).toBe(true);
        expect(samePhotos(photosFromUrls(['/a']), [])).toBe(false);
    });
});

describe('ItemPhotosField', () => {
    it('adds several photos at once after the existing ones', async () => {
        render(<Harness initial={['/uploads/saved.jpg']} />);
        choose('one.jpg', 'two.jpg');
        await waitFor(() => expect(previews()).toHaveLength(3));
        expect(previews()).toEqual(['/uploads/saved.jpg', 'data:image/jpeg;base64,one.jpg', 'data:image/jpeg;base64,two.jpg']);
        expect(screen.getByText(`3/${MAX_PHOTOS}`)).toBeTruthy();
    });

    it(`keeps at most ${MAX_PHOTOS} photos and says how many were added`, async () => {
        render(<Harness initial={['/1', '/2', '/3', '/4']} />);
        choose('five.jpg', 'six.jpg');
        await waitFor(() => expect(previews()).toHaveLength(MAX_PHOTOS));
        expect(screen.getByRole('alert').textContent).toContain('1장만 추가했어요');
        expect(screen.getByRole('button', { name: '사진 추가' }).disabled).toBe(true);
    });

    it('reports photos it cannot read and keeps the ones it could', async () => {
        render(<Harness />);
        choose('good.jpg', 'broken.jpg');
        await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('사진 1장을 읽지 못했어요'));
        expect(previews()).toEqual(['data:image/jpeg;base64,good.jpg']);
    });

    it('removes a photo and moves another one to the cover', () => {
        render(<Harness initial={['/a', '/b', '/c']} />);
        fireEvent.click(screen.getByRole('button', { name: '3번째 사진을 대표 사진으로 지정' }));
        expect(previews()).toEqual(['/c', '/a', '/b']);
        fireEvent.click(screen.getByRole('button', { name: '2번째 사진 빼기' }));
        expect(previews()).toEqual(['/c', '/b']);
        expect(screen.queryByRole('button', { name: /1번째 사진을 대표/ })).toBeNull();
    });
});
