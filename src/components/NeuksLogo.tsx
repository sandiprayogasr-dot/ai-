import React from 'react';

interface NeuksLogoProps {
  size?: number;
  animated?: boolean;
  className?: string;
}

export const NeuksLogo: React.FC<NeuksLogoProps> = ({
  size = 32,
  animated = false,
  className = '',
}) => {
  const gradId = React.useId();
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        animated ? 'neuks-logo-float' : ''
      } ${className}`}
      style={{ width: size, height: size }}
      aria-label="Neuks AI"
    >
      {animated && (
        <div
          className="absolute inset-0 rounded-full opacity-35 blur-md pointer-events-none neuks-orb-glow"
          style={{ transform: 'scale(1.18)' }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10"
      >
        <defs>
          <linearGradient id={gradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="50%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>
        {/* Original Neuks AI faceted diamond-spark emblem */}
        <path
          d="M32 6C34.2 19.6 44.4 29.8 58 32C44.4 34.2 34.2 44.4 32 58C29.8 44.4 19.6 34.2 6 32C19.6 29.8 29.8 19.6 32 6Z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M32 18C33.1 25.1 38.9 30.9 46 32C38.9 33.1 33.1 38.9 32 46C30.9 38.9 25.1 33.1 18 32C25.1 30.9 30.9 25.1 32 18Z"
          fill="var(--bg)"
          fillOpacity="0.28"
        />
        <circle cx="32" cy="32" r="4.2" fill="#FFFFFF" fillOpacity="0.92" />
      </svg>
    </div>
  );
};
