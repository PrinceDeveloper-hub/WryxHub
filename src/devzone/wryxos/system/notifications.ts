import { readStoredJson, writeStoredJson } from './store';
import { eventBus } from './events';
import { getUserPreferences } from './userPreferences';

const NOTIFICATIONS_KEY = 'wryxos-notifications-v1';
const MAX_NOTIFICATIONS = 500;
const NOTIFICATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export type NotificationPriority = 'low' | 'normal' | 'high' | 'critical';
export type NotificationCategory =
  | 'system'
  | 'application'
  | 'package'
  | 'security'
  | 'network'
  | 'storage'
  | 'recovery'
  | 'update'
  | 'user';

export interface NotificationAction {
  label: string;
  /** Action type for the notification center to handle */
  action: 'open_app' | 'open_settings' | 'open_url' | 'run_command' | 'dismiss' | 'custom';
  /** Payload depends on action: appId, settingsTab, url, command, or custom data */
  payload?: Record<string, unknown>;
  /** Whether this action dismisses the notification */
  dismiss?: boolean;
}

export interface Notification {
  id: string;
  timestamp: number;
  title: string;
  message: string;
  priority: NotificationPriority;
  category: NotificationCategory;
  /** Source application or system component */
  source: string;
  /** Whether the user has seen this notification */
  read: boolean;
  /** Whether the notification has been archived (hidden from active list) */
  archived: boolean;
  /** Optional actions the user can take */
  actions?: NotificationAction[];
  /** Optional icon override (Material Symbols name) */
  icon?: string;
  /** Optional metadata for filtering/sorting */
  metadata?: Record<string, unknown>;
  /** Expiration time (optional) */
  expiresAt?: number;
}

export interface NotificationFilter {
  category?: NotificationCategory;
  priority?: NotificationPriority;
  source?: string;
  read?: boolean;
  archived?: boolean;
  since?: number;
  until?: number;
  limit?: number;
}

export interface NotificationStats {
  total: number;
  unread: number;
  byCategory: Record<NotificationCategory, number>;
  byPriority: Record<NotificationPriority, number>;
  bySource: Record<string, number>;
}

type NotificationListener = (notification: Notification) => void;
type NotificationChangeListener = (notification: Notification, change: 'added' | 'updated' | 'removed') => void;

const listeners = new Set<NotificationListener>();
const changeListeners = new Set<NotificationChangeListener>();

let notificationCache: Notification[] | null = null;

/** Generate a unique notification ID */
function generateId(): string {
  return `notif-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Load notifications from storage */
function loadNotifications(): Notification[] {
  if (notificationCache) return notificationCache;

  const stored = readStoredJson<Notification[]>(NOTIFICATIONS_KEY, []);
  const now = Date.now();
  // Filter out expired notifications
  const valid = stored
    .filter((n) => !n.expiresAt || n.expiresAt > now)
    .sort((a, b) => b.timestamp - a.timestamp); // Newest first
  notificationCache = valid;
  return valid;
}

/** Save notifications to storage */
function saveNotifications(notifications: Notification[]): void {
  notificationCache = notifications;
  writeStoredJson(NOTIFICATIONS_KEY, notifications);
}

/** Emit to all listeners */
function emit(notification: Notification, change: 'added' | 'updated' | 'removed'): void {
  // onNotification listeners only fire for new notifications (added)
  if (change === 'added') {
    for (const listener of listeners) {
      try {
        listener(notification);
      } catch {
        // Ignore listener errors
      }
    }
  }
  // onNotificationChange listeners fire for all changes with the change type
  for (const listener of changeListeners) {
    try {
      listener(notification, change);
    } catch {
      // Ignore listener errors
    }
  }
}

/** Clean up old/expired notifications */
function cleanup(): void {
  const notifications = loadNotifications();
  const now = Date.now();
  const initialLength = notifications.length;

  let cleaned = notifications.filter(
    (n) => !n.expiresAt || n.expiresAt > now,
  );

  // Keep only the most recent MAX_NOTIFICATIONS
  if (cleaned.length > MAX_NOTIFICATIONS) {
    cleaned = cleaned.slice(0, MAX_NOTIFICATIONS);
  }

  if (cleaned.length !== initialLength) {
    saveNotifications(cleaned);
  }
}

/** Public API */

export function getNotifications(filter?: NotificationFilter): Notification[] {
  let notifications = loadNotifications();

  if (filter) {
    if (filter.category) {
      notifications = notifications.filter((n) => n.category === filter.category);
    }
    if (filter.priority) {
      notifications = notifications.filter((n) => n.priority === filter.priority);
    }
    if (filter.source) {
      notifications = notifications.filter((n) => n.source === filter.source);
    }
    if (filter.read !== undefined) {
      notifications = notifications.filter((n) => n.read === filter.read);
    }
    if (filter.archived !== undefined) {
      notifications = notifications.filter((n) => n.archived === filter.archived);
    }
    if (filter.since) {
      notifications = notifications.filter((n) => n.timestamp >= filter.since!);
    }
    if (filter.until) {
      notifications = notifications.filter((n) => n.timestamp <= filter.until!);
    }
    if (filter.limit) {
      notifications = notifications.slice(0, filter.limit);
    }
  }

  return notifications;
}

export function getNotification(id: string): Notification | undefined {
  return loadNotifications().find((n) => n.id === id);
}

export function getUnreadCount(): number {
  return loadNotifications().filter((n) => !n.read && !n.archived).length;
}

export function getStats(): NotificationStats {
  const notifications = loadNotifications();
  const stats: NotificationStats = {
    total: notifications.length,
    unread: 0,
    byCategory: {} as Record<NotificationCategory, number>,
    byPriority: {} as Record<NotificationPriority, number>,
    bySource: {},
  };

  const categories: NotificationCategory[] = [
    'system',
    'application',
    'package',
    'security',
    'network',
    'storage',
    'recovery',
    'update',
    'user',
  ];
  const priorities: NotificationPriority[] = ['low', 'normal', 'high', 'critical'];

  for (const cat of categories) stats.byCategory[cat] = 0;
  for (const pri of priorities) stats.byPriority[pri] = 0;

  for (const n of notifications) {
    if (!n.read && !n.archived) stats.unread++;
    stats.byCategory[n.category] = (stats.byCategory[n.category] ?? 0) + 1;
    stats.byPriority[n.priority] = (stats.byPriority[n.priority] ?? 0) + 1;
    stats.bySource[n.source] = (stats.bySource[n.source] ?? 0) + 1;
  }

  return stats;
}

/** Whether the user currently allows this notification category. */
export function isNotificationEnabled(category: NotificationCategory): boolean {
  const prefs = getUserPreferences().notifications;
  return prefs.enabled && prefs.categories[category] !== false;
}

/**
 * Create a notification. The returned object always describes the attempted
 * notification, but it is only stored and emitted when the user's notification
 * settings allow that category. Callers should not treat the return value as
 * proof of delivery; use `isNotificationEnabled` when they need to branch.
 */
export function notify(notification: Omit<Notification, 'id' | 'timestamp' | 'read' | 'archived'>): Notification {
  const now = Date.now();
  const full: Notification = {
    ...notification,
    id: generateId(),
    timestamp: now,
    read: false,
    archived: false,
    expiresAt: notification.expiresAt ?? now + NOTIFICATION_TTL_MS,
  };

  if (!isNotificationEnabled(notification.category)) return full;

  const notifications = loadNotifications();
  // Remove expired before adding
  const cleaned = notifications.filter((n) => !n.expiresAt || n.expiresAt > now);
  cleaned.unshift(full);

  if (cleaned.length > MAX_NOTIFICATIONS) {
    cleaned.length = MAX_NOTIFICATIONS;
  }

  saveNotifications(cleaned);
  emit(full, 'added');

  // Also publish to event bus for cross-component awareness
  eventBus.publish('notification:new', full, { source: 'notifications' });

  return full;
}

/** Mark a notification as read */
export function markRead(id: string): boolean {
  const notifications = loadNotifications();
  const index = notifications.findIndex((n) => n.id === id);
  if (index === -1) return false;

  notifications[index] = { ...notifications[index], read: true };
  saveNotifications(notifications);
  emit(notifications[index], 'updated');
  return true;
}

/** Mark a notification as unread */
export function markUnread(id: string): boolean {
  const notifications = loadNotifications();
  const index = notifications.findIndex((n) => n.id === id);
  if (index === -1) return false;

  notifications[index] = { ...notifications[index], read: false };
  saveNotifications(notifications);
  emit(notifications[index], 'updated');
  return true;
}

/** Mark all notifications as read */
export function markAllRead(category?: NotificationCategory): number {
  const notifications = loadNotifications();
  let count = 0;
  for (let i = 0; i < notifications.length; i++) {
    if (!notifications[i].read && (!category || notifications[i].category === category)) {
      notifications[i] = { ...notifications[i], read: true };
      count++;
    }
  }
  if (count > 0) {
    saveNotifications(notifications);
    for (const n of notifications) emit(n, 'updated');
  }
  return count;
}

/** Archive a notification (hide from active list but keep in history) */
export function archive(id: string): boolean {
  const notifications = loadNotifications();
  const index = notifications.findIndex((n) => n.id === id);
  if (index === -1) return false;

  notifications[index] = { ...notifications[index], archived: true };
  saveNotifications(notifications);
  emit(notifications[index], 'updated');
  return true;
}

/** Unarchive a notification */
export function unarchive(id: string): boolean {
  const notifications = loadNotifications();
  const index = notifications.findIndex((n) => n.id === id);
  if (index === -1) return false;

  notifications[index] = { ...notifications[index], archived: false };
  saveNotifications(notifications);
  emit(notifications[index], 'updated');
  return true;
}

/** Delete a notification permanently */
export function dismiss(id: string): boolean {
  const notifications = loadNotifications();
  const index = notifications.findIndex((n) => n.id === id);
  if (index === -1) return false;

  const [removed] = notifications.splice(index, 1);
  saveNotifications(notifications);
  emit(removed, 'removed');
  return true;
}

/** Clear all notifications matching filter */
export function clear(filter?: NotificationFilter): number {
  const notifications = loadNotifications();
  const initialLength = notifications.length;
  const toRemove = filter
    ? notifications.filter((n) => {
        if (filter.category && n.category !== filter.category) return false;
        if (filter.priority && n.priority !== filter.priority) return false;
        if (filter.source && n.source !== filter.source) return false;
        if (filter.read !== undefined && n.read !== filter.read) return false;
        if (filter.archived !== undefined && n.archived !== filter.archived) return false;
        if (filter.since && n.timestamp < filter.since!) return false;
        if (filter.until && n.timestamp > filter.until!) return false;
        return true;
      })
    : notifications;

  for (const n of toRemove) {
    emit(n, 'removed');
  }

  const remaining = notifications.filter(
    (n) => !toRemove.some((r) => r.id === n.id),
  );
  saveNotifications(remaining);
  return initialLength - remaining.length;
}

/** Subscribe to new notifications */
export function onNotification(listener: NotificationListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Subscribe to notification changes (added/updated/removed) */
export function onNotificationChange(listener: NotificationChangeListener): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

/** Initialize the notification system (cleanup, start periodic cleanup) */
let cleanupInterval: ReturnType<typeof setInterval> | null = null;

export function initializeNotifications(): void {
  cleanup();
  if (!cleanupInterval && typeof window !== 'undefined') {
    cleanupInterval = setInterval(cleanup, 60 * 60 * 1000); // Every hour
  }
}

export function shutdownNotifications(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
  notificationCache = null;
}

/** Internal: reset all module state (for testing only) */
export function __resetForTests(): void {
  shutdownNotifications();
  listeners.clear();
  changeListeners.clear();
  notificationCache = null;
  // Clear stored data
  try {
    writeStoredJson(NOTIFICATIONS_KEY, []);
  } catch {
    // Ignore
  }
}

/** Convenience helpers for common notification types */

export function notifySystem(
  title: string,
  message: string,
  priority: NotificationPriority = 'normal',
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'system',
    source: 'wryxos',
    actions,
  });
}

export function notifyApp(
  appId: string,
  title: string,
  message: string,
  priority: NotificationPriority = 'normal',
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'application',
    source: `app:${appId}`,
    actions,
  });
}

export function notifyPackage(
  title: string,
  message: string,
  priority: NotificationPriority = 'normal',
  packageName?: string,
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'package',
    source: packageName ? `package:${packageName}` : 'wryxpkg',
    metadata: { packageName },
    actions,
  });
}

export function notifySecurity(
  title: string,
  message: string,
  priority: NotificationPriority = 'high',
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'security',
    source: 'security',
    actions,
  });
}

export function notifyUpdate(
  title: string,
  message: string,
  priority: NotificationPriority = 'normal',
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'update',
    source: 'wryxpkg',
    actions,
  });
}

export function notifyRecovery(
  title: string,
  message: string,
  priority: NotificationPriority = 'high',
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'recovery',
    source: 'recovery',
    actions,
  });
}

export function notifyNetwork(
  title: string,
  message: string,
  priority: NotificationPriority = 'normal',
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'network',
    source: 'network',
    actions,
  });
}

export function notifyStorage(
  title: string,
  message: string,
  priority: NotificationPriority = 'normal',
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'storage',
    source: 'storage',
    actions,
  });
}

export function notifyUser(
  title: string,
  message: string,
  priority: NotificationPriority = 'normal',
  actions?: NotificationAction[],
): Notification {
  return notify({
    title,
    message,
    priority,
    category: 'user',
    source: 'user',
    actions,
  });
}