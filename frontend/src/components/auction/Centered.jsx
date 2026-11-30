import React from 'react';

/** Full-height centered area used by the screens shown between auctions. */
export default function Centered({ children }) {
    return <div className="flex-1 flex flex-col items-center justify-center p-6 text-center overflow-y-auto">{children}</div>;
}
