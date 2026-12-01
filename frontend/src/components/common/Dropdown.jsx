import React from 'react';
import Icon from './Icon';

/** Native keyboard and mobile selection, with the application's shared field styling. */
export default function Dropdown({ children, className = '', ...props }) {
    return <div className="relative">
        <select {...props} className={`field appearance-none pr-12 cursor-pointer ${className}`}>{children}</select>
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500"><Icon name="chevronDown" size={18} /></span>
    </div>;
}
