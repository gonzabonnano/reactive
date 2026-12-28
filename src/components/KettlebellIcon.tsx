import React from 'react';

interface KettlebellIconProps {
  className?: string;
}

export const KettlebellIcon: React.FC<KettlebellIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Top handle arch */}
    <path d="M8.5 9V6.5a3.5 3.5 0 0 1 7 0V9" />
    {/* Flat-bottom rounded bell body */}
    <path d="M6.8 9.8C5.1 11.1 4 13.1 4 15.3c0 2.5 1.3 4.6 3.2 5.7h9.6c1.9-1.1 3.2-3.2 3.2-5.7 0-2.2-1.1-4.2-2.8-5.5-.8-.5-1.9-.8-3.2-.8h-4c-1.3 0-2.4.3-3.2.8z" />
    {/* Subtle center collar detail */}
    <path d="M9.5 14h5" />
  </svg>
);
