import React from 'react';

/** A native vector illustration, independent of remote images and brand assets. */
export default function GiftIllustration({ className = 'hero-art' }) {
    return (
        <svg viewBox="0 0 240 220" fill="none" aria-hidden="true" className={className}>
            <ellipse cx="124" cy="192" rx="79" ry="12" fill="#e5e8eb" />
            <g transform="rotate(-8 120 120)">
                <rect x="55" y="93" width="137" height="96" rx="18" fill="#3182f6" />
                <path d="M174 93h18v78a18 18 0 0 1-18 18V93Z" fill="#2272eb" />
                <rect x="47" y="76" width="153" height="39" rx="12" fill="#64a8ff" />
                <path d="M112 76h24v113h-24z" fill="#e8f3ff" />
                <path d="M122 76C71 79 72 29 97 39c18 7 25 37 25 37Z" stroke="#90c2ff" strokeWidth="13" strokeLinejoin="round" />
                <path d="M124 76c51 3 50-47 25-37-18 7-25 37-25 37Z" stroke="#c9e2ff" strokeWidth="13" strokeLinejoin="round" />
            </g>
            <path d="M184 36c-10-15-27-3-19 10l19 19 19-19c8-13-9-25-19-10Z" fill="#f98d99" transform="rotate(12 184 46)" />
            <circle cx="43" cy="56" r="7" fill="#c9e2ff" />
            <path d="m208 116 3 7 8 3-8 3-3 8-3-8-7-3 7-3 3-7Z" fill="#90c2ff" />
        </svg>
    );
}
