import React, { useEffect, useState } from 'react';
import {
  getNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  dismiss,
  archive,
  onNotificationChange,
  type Notification,
  type NotificationAction,
} from '../system';

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  position?: 'top-right' | 'bottom-right';
}

/** Only http(s) URLs are safe to hand to window.open or Audio. */
export function isSafeNotificationUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value, typeof window !== 'undefined' ? window.location.href : undefined);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Play a configured notification sound; autoplay blocks are ignored. */
export function playNotificationSound(url: unknown): void {
  if (!isSafeNotificationUrl(url)) return;
  try {
    void new Audio(url).play().catch(() => {});
  } catch {
    // Audio is best-effort; never let it break notification delivery.
  }
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  isOpen,
  onClose,
  position = 'top-right',
}) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread' | 'archived'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    const update = () => setNotifications(getNotifications());
    update();

    const unsub = onNotificationChange((n: Notification, change: 'added' | 'updated' | 'removed') => {
      setNotifications((prev) => {
        if (change === 'added') return [n, ...prev];
        if (change === 'updated') return prev.map((p) => (p.id === n.id ? n : p));
        if (change === 'removed') return prev.filter((p) => p.id !== n.id);
        return prev;
      });
    });

    return () => unsub();
  }, []);

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'unread') return !n.read && !n.archived;
    if (filter === 'archived') return n.archived;
    return !n.archived; // 'all' shows unread + read, not archived
  });

  const handleAction = (notification: Notification, action: NotificationAction) => {
    switch (action.action) {
      case 'open_app':
        // This would need integration with the app launcher
        if (action.payload?.appId) {
          // The parent component should handle app opening
          window.dispatchEvent(new CustomEvent('wryxos:open-app', { detail: action.payload }));
        }
        break;
      case 'open_settings':
        if (action.payload?.tab) {
          window.dispatchEvent(new CustomEvent('wryxos:open-settings', { detail: action.payload }));
        }
        break;
      case 'open_url':
        if (isSafeNotificationUrl(action.payload?.url)) {
          window.open(action.payload.url, '_blank', 'noopener,noreferrer');
        }
        break;
      case 'dismiss':
        dismiss(notification.id);
        break;
      case 'custom':
        // Custom actions handled by parent
        window.dispatchEvent(new CustomEvent('wryxos:notification-action', {
          detail: { notification, action },
        }));
        break;
    }
    if (action.dismiss) dismiss(notification.id);
  };

  const formatTime = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return new Date(timestamp).toLocaleDateString();
  };

  const getPriorityColor = (priority: Notification['priority']): string => {
    switch (priority) {
      case 'critical': return 'text-danger';
      case 'high': return 'text-warning';
      case 'normal': return 'text-dark-primary';
      case 'low': return 'text-dark-on-surface-variant';
      default: return 'text-dark-on-surface-variant';
    }
  };

  const getCategoryIcon = (category: Notification['category']): string => {
    switch (category) {
      case 'system': return 'memory';
      case 'application': return 'apps';
      case 'package': return 'extension';
      case 'security': return 'shield';
      case 'network': return 'wifi';
      case 'storage': return 'hard_drive';
      case 'recovery': return 'backup';
      case 'update': return 'system_update';
      case 'user': return 'person';
      default: return 'notifications';
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={`fixed z-50 w-96 max-h-[600px] bg-dark-surface-container border border-dark-outline-variant/40 rounded-xl shadow-2xl flex flex-col overflow-hidden ${
        position === 'top-right' ? 'top-14 right-4' : 'bottom-4 right-4'
      }`}
      role="dialog"
      aria-label="Notifications"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-gutter-md py-gutter-sm border-b border-dark-outline-variant/40 bg-dark-surface-container-low/50">
        <div className="flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-body-md text-dark-primary" aria-hidden="true">
            notifications
          </span>
          <span className="font-title text-title-sm text-dark-on-surface">Notifications</span>
          {getUnreadCount() > 0 && (
            <span className="px-1.5 py-0.5 text-xs rounded-full bg-danger text-white font-mono">
              {getUnreadCount()}
            </span>
          )}
        </div>
        <div className="flex items-center gap-gutter-xs">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as 'all' | 'unread' | 'archived')}
            className="px-2 py-1 text-xs rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
          >
            <option value="all">All</option>
            <option value="unread">Unread</option>
            <option value="archived">Archived</option>
          </select>
          <button
            type="button"
            onClick={() => { markAllRead(); }}
            disabled={getUnreadCount() === 0}
            className="px-2 py-1 text-xs rounded bg-dark-surface-container-high text-dark-on-surface hover:bg-dark-surface-bright disabled:opacity-40"
            title="Mark all as read"
          >
            Mark all read
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface"
            aria-label="Close notifications"
          >
            <span className="material-symbols-outlined text-body-md">close</span>
          </button>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-auto">
        {filteredNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-dark-on-surface-variant">
            <span className="material-symbols-outlined text-headline-md mb-2">notifications_off</span>
            <span className="font-body text-body-sm">
              {filter === 'unread'
                ? 'All caught up! No unread notifications.'
                : filter === 'archived'
                ? 'No archived notifications.'
                : 'No notifications yet.'}
            </span>
          </div>
        ) : (
          <ul className="divide-y divide-dark-outline-variant/30" role="list">
            {filteredNotifications.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                expanded={expandedId === notification.id}
                onToggleExpand={() => setExpandedId(expandedId === notification.id ? null : notification.id)}
                onMarkRead={() => markRead(notification.id)}
                onArchive={() => archive(notification.id)}
                onDismiss={() => dismiss(notification.id)}
                onAction={(action) => handleAction(notification, action)}
                formatTime={formatTime}
                getPriorityColor={getPriorityColor}
                getCategoryIcon={getCategoryIcon}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Footer */}
      <div className="px-gutter-md py-gutter-sm border-t border-dark-outline-variant/40 bg-dark-surface-container-low/50 flex items-center justify-between text-xs text-dark-on-surface-variant">
        <span>{notifications.length} total</span>
        <span>{getUnreadCount()} unread</span>
      </div>
    </div>
  );
};

interface NotificationItemProps {
  notification: Notification;
  expanded: boolean;
  onToggleExpand: () => void;
  onMarkRead: () => void;
  onArchive: () => void;
  onDismiss: () => void;
  onAction: (action: NotificationAction) => void;
  formatTime: (timestamp: number) => string;
  getPriorityColor: (priority: Notification['priority']) => string;
  getCategoryIcon: (category: Notification['category']) => string;
}

function NotificationItem({
  notification,
  expanded,
  onToggleExpand,
  onMarkRead,
  onArchive,
  onDismiss,
  onAction,
  formatTime,
  getPriorityColor,
  getCategoryIcon,
}: NotificationItemProps) {
  const isUnread = !notification.read && !notification.archived;

  return (
    <li
      className={`p-gutter-sm flex flex-col gap-gutter-xs transition-colors ${
        isUnread ? 'bg-dark-primary-container/10' : ''
      }`}
      role="listitem"
    >
      <div
        className="flex items-start justify-between gap-gutter-sm cursor-pointer"
        onClick={onToggleExpand}
      >
        <div className="flex items-start gap-gutter-sm flex-1 min-w-0">
          <span
            className={`material-symbols-outlined text-body-md shrink-0 ${getPriorityColor(notification.priority)}`}
            aria-hidden="true"
          >
            {getCategoryIcon(notification.category)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-gutter-xs">
              <span className={`font-title text-title-xs text-dark-on-surface ${isUnread ? 'font-semibold' : ''} truncate`}>
                {notification.title}
              </span>
              {isUnread && (
                <span className="w-1.5 h-1.5 rounded-full bg-dark-primary shrink-0" aria-label="Unread" />
              )}
              {notification.archived && (
                <span className="px-1 py-0.5 text-[10px] rounded bg-dark-surface-container-high text-dark-on-surface-variant font-mono">
                  Archived
                </span>
              )}
            </div>
            <div className="font-body text-body-xs text-dark-on-surface-variant truncate mt-0.5">
              {notification.message}
            </div>
            <div className="flex items-center gap-gutter-xs mt-1">
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                {formatTime(notification.timestamp)}
              </span>
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                ·
              </span>
              <span className="font-mono text-mono-xs text-dark-on-surface-variant capitalize">
                {notification.source}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onMarkRead(); }}
            disabled={!isUnread}
            className="p-1 rounded hover:bg-dark-surface-container-high disabled:opacity-40 text-dark-on-surface-variant"
            title={isUnread ? 'Mark as read' : 'Already read'}
            aria-label={isUnread ? 'Mark as read' : 'Already read'}
          >
            <span className="material-symbols-outlined text-body-sm">
              {isUnread ? 'mark_email_read' : 'mark_email_unread'}
            </span>
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onArchive(); }}
            className="p-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface-variant"
            title={notification.archived ? 'Unarchive' : 'Archive'}
            aria-label={notification.archived ? 'Unarchive' : 'Archive'}
          >
            <span className="material-symbols-outlined text-body-sm">
              {notification.archived ? 'unarchive' : 'archive'}
            </span>
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDismiss(); }}
            className="p-1 rounded hover:bg-danger/10 text-danger"
            title="Dismiss"
            aria-label="Dismiss"
          >
            <span className="material-symbols-outlined text-body-sm">close</span>
          </button>
        </div>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="mt-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/30 flex flex-col gap-gutter-xs">
          {notification.actions && notification.actions.length > 0 && (
            <div className="flex flex-wrap gap-gutter-xs">
              {notification.actions.map((action: NotificationAction, idx: number) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onAction(action); }}
                  className="px-2 py-1 text-xs rounded bg-dark-surface-container-high text-dark-on-surface hover:bg-dark-surface-bright border border-dark-outline-variant/40"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-gutter-xs text-[10px] text-dark-on-surface-variant font-mono">
            <span>ID: {notification.id}</span>
            <span>·</span>
            <span>Priority: {notification.priority}</span>
            <span>·</span>
            <span>Category: {notification.category}</span>
            {notification.metadata && (
              <>
                <span>·</span>
                <span>Meta: {JSON.stringify(notification.metadata)}</span>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** Toast notification component for transient alerts */
interface ToastProps {
  notification: Notification;
  onDismiss: () => void;
  onAction: (action: NotificationAction) => void;
  duration?: number;
}

export const Toast: React.FC<ToastProps> = ({ notification, onDismiss, onAction, duration = 8000 }) => {
  useEffect(() => {
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [duration, onDismiss]);

  const getPriorityBg = (priority: Notification['priority']) => {
    switch (priority) {
      case 'critical': return 'bg-danger/90';
      case 'high': return 'bg-warning/90';
      case 'normal': return 'bg-dark-primary-container/90';
      case 'low': return 'bg-dark-surface-container-high/90';
    }
  };

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 max-w-sm p-gutter-md rounded-lg shadow-2xl border border-dark-outline-variant/40 animate-slide-in ${getPriorityBg(notification.priority)}`}
      role="alert"
      aria-live="polite"
    >
      <div className="flex items-start gap-gutter-sm">
        <span
          className="material-symbols-outlined text-body-md shrink-0 mt-0.5"
          aria-hidden="true"
        >
          {notification.category === 'security' ? 'shield' :
           notification.category === 'package' ? 'extension' :
           notification.category === 'update' ? 'system_update' :
           'notifications'}
        </span>
        <div className="flex-1 min-w-0">
          <div className="font-title text-title-xs text-white truncate">
            {notification.title}
          </div>
          <div className="font-body text-body-xs text-white/90 mt-0.5">
            {notification.message}
          </div>
          {notification.actions && notification.actions.length > 0 && (
            <div className="flex gap-1 mt-gutter-xs">
              {notification.actions.map((action: NotificationAction, idx: number) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => { onAction(action); if (action.dismiss) onDismiss(); }}
                  className="px-2 py-0.5 text-[10px] rounded bg-white/20 text-white hover:bg-white/30 font-mono"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="p-1 rounded hover:bg-white/10 text-white/70 shrink-0"
          aria-label="Dismiss"
        >
          <span className="material-symbols-outlined text-body-sm">close</span>
        </button>
      </div>
    </div>
  );
};

/** Toast container to manage multiple toasts */
interface ToastContainerProps {
  toasts: Notification[];
  onDismiss: (id: string) => void;
  onAction: (notification: Notification, action: NotificationAction) => void;
  duration?: number;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss, onAction, duration }) => {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none" aria-live="polite">
      {toasts.slice(0, 3).map((notification) => (
        <div key={notification.id} className="pointer-events-auto">
          <Toast
            notification={notification}
            onDismiss={() => onDismiss(notification.id)}
            onAction={(action) => onAction(notification, action)}
            duration={duration}
          />
        </div>
      ))}
    </div>
  );
};