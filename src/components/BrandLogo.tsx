import React from 'react';

export function BrandLogo({
  size = 'md',
  showTagline = false,
  tagline = 'One World. One Platform.',
}: {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  tagline?: string;
}) {
  const iconBox =
    size === 'sm'
      ? 'w-8 h-8 rounded-xl'
      : size === 'lg'
        ? 'w-11 h-11 rounded-2xl'
        : 'w-10 h-10 rounded-xl';

  const svgSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';
  const titleSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className={`${iconBox} relative p-[1px] shadow-lg shrink-0 brand-gradient-bg`}
      >
        <div
          className="w-full h-full rounded-[inherit] flex items-center justify-center"
          style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)' }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className={svgSize}
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9.25" style={{ stroke: 'var(--accent-tertiary)' }} strokeWidth="1.75" />
            <ellipse cx="12" cy="12" rx="4.2" ry="9.25" style={{ stroke: 'var(--accent-primary)' }} strokeWidth="1.5" />
            <path d="M3.2 9.5H20.8M3.2 14.5H20.8" style={{ stroke: 'var(--accent-secondary)' }} strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      <div className="min-w-0 text-left">
        <span
          className={`font-display ${titleSize} font-extrabold tracking-tight leading-none whitespace-nowrap block brand-gradient-text`}
        >
          WORLDLY
        </span>
        {showTagline && (
          <span className="text-[11px] text-slate-400 whitespace-nowrap block leading-none mt-1 truncate max-w-[180px]">
            {tagline}
          </span>
        )}
      </div>
    </div>
  );
}
