import { useState } from 'react';
import {
  AtSign,
  Bell,
  CheckCheck,
  DollarSign,
  Heart,
  LifeBuoy,
  MessageCircle,
  MessageSquare,
  UserPlus,
} from 'lucide-react';
import { NotificationItem, NotificationType } from '../types/worldly';
import { markAllNotificationsRead, markNotificationRead } from '../lib/worldlyService';
import { MediaAvatar, formatRelativeTime } from './MediaAvatar';

function notificationIcon(type: NotificationType) {
  switch (type) {
    case 'like':
      return <Heart className="w-4 h-4 text-purple-400" />;
    case 'comment':
      return <MessageCircle className="w-4 h-4 text-blue-400" />;
    case 'follow':
      return <UserPlus className="w-4 h-4 text-blue-400" />;
    case 'message':
      return <MessageSquare className="w-4 h-4 text-purple-400" />;
    case 'mention':
      return <AtSign className="w-4 h-4 text-blue-400" />;
    case 'monetization':
    case 'withdrawal':
      return <DollarSign className="w-4 h-4 text-blue-400" />;
    case 'support':
      return <LifeBuoy className="w-4 h-4 brand-accent-text" />;
  }
}

export function NotificationsView({
  notifications,
}: {
  notifications: NotificationItem[];
}) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">Notifications</h2>
          <p className="text-xs text-slate-400">
            Likes, comments, new followers, messages, mentions, and creator updates
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 bg-[#08090e] border border-white/[0.08] rounded-xl">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                filter === 'all'
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                filter === 'unread'
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(notifications)}
              className="min-h-[38px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-blue-400" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center space-y-2">
          <Bell className="w-6 h-6 text-slate-500 mx-auto" />
          <p className="text-sm font-medium text-white">No notifications to show</p>
          <p className="text-xs text-slate-500">
            Real-time activity updates appear here automatically.
          </p>
        </div>
      ) : (
        <div className="surface-card rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
          {visible.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => !n.isRead && markNotificationRead(n.id)}
              className={`w-full p-4 text-left flex items-start gap-3.5 transition-colors cursor-pointer ${
                n.isRead ? 'opacity-75 hover:bg-white/[0.02]' : 'bg-blue-600/[0.06] hover:bg-blue-600/10'
              }`}
            >
              <MediaAvatar src={n.actorAvatar} alt={n.actorName} size="md" />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    {notificationIcon(n.type)}
                    <span className="capitalize">{n.type}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(n.createdAt?.toMillis?.())}</span>
                  </div>
                  {!n.isRead && (
                    <span className="text-[11px] font-medium text-blue-400">New</span>
                  )}
                </div>
                <p className="text-sm text-white leading-snug">{n.previewText}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
