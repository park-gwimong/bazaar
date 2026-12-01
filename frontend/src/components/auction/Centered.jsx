import React from 'react';

export default function Centered({ children }) {
    return <main id="main" className="page-container flex flex-col items-center justify-center text-center py-12 sm:py-20 min-h-[calc(100dvh-220px)]">{children}</main>;
}
