import { useState } from 'react';
import { DEFAULT_AVATAR_URL } from '../lib/worldlyService';

export function MediaAvatar({
  src,
  alt,
  size = 'md',
  isOnline,
}: {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-14 h-14 text-lg'
        : size === 'xl'
          ? 'w-20 h-20 text-2xl'
          : 'w-10 h-10 text-sm';

  const initials = (alt || 'W')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className={`relative shrink-0 ${dims}`}>
      {!failed ? (
        <img
          src={src || DEFAULT_AVATAR_URL}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${dims} rounded-full object-cover border border-white/15 bg-[#11131c]`}
        />
      ) : (
        <div
          className={`${dims} rounded-full bg-gradient-to-br from-blue-600/30 to-purple-600/30 border border-white/15 flex items-center justify-center font-semibold text-white`}
        >
          {initials || 'W'}
        </div>
      )}
      {typeof isOnline === 'boolean' && isOnline && (
        <span
          title="Online now"
          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-black"
        />
      )}
    </div>
  );
}

export function formatRelativeTime(ms?: number): string {
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d`;
}
