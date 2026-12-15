import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import ItemCard from './ItemCard';

const item = (likes) => ({ id: 1, title: '텀블러', provider: '김기부', startPrice: 5000, ...likes });
const summary = () => screen.queryByRole('button', { name: /좋아요한 사람 모두 보기/ });

afterEach(cleanup);

describe('ItemCard likers summary', () => {
    it('is hidden when nobody liked the item', () => {
        render(<ItemCard item={item({ likeCount: 0, liked: false, likerNames: [] })} />);
        expect(summary()).toBeNull();
    });

    it('names the most recent liker and counts the rest', () => {
        render(<ItemCard item={item({ likeCount: 4, liked: false, likerNames: ['밥', '찰리', '다은'] })} />);
        expect(summary().textContent).toContain('밥님 외 3명이 좋아합니다');
    });

    it('puts the viewer first as 회원님', () => {
        render(<ItemCard item={item({ likeCount: 3, liked: true, likerNames: ['밥', '찰리'] })} />);
        expect(summary().textContent).toContain('회원님, 밥님 외 1명이 좋아합니다');
    });

    it('reads naturally when the viewer is the only liker', () => {
        render(<ItemCard item={item({ likeCount: 1, liked: true, likerNames: [] })} />);
        expect(summary().textContent).toContain('회원님이 좋아합니다');
    });
});

describe('ItemCard detail link', () => {
    it('links the title to the item page and counts extra photos', () => {
        render(<ItemCard item={item({ images: ['/a.jpg', '/b.jpg', '/c.jpg'], imageUrl: '/a.jpg' })} />);
        expect(screen.getByRole('link', { name: '텀블러' }).getAttribute('href')).toBe('/items/1');
        expect(screen.getByLabelText('사진 3장')).toBeTruthy();
    });

    it('has no link for sample items and no count for a single photo', () => {
        render(<ItemCard item={item({ images: ['/a.jpg'], imageUrl: '/a.jpg' })} link={false} />);
        expect(screen.queryByRole('link')).toBeNull();
        expect(screen.queryByLabelText(/사진 \d장/)).toBeNull();
    });
});
