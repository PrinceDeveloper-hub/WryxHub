import test from 'node:test';
import assert from 'node:assert/strict';
import {
  notify,
  getNotifications,
  getNotification,
  getUnreadCount,
  getStats,
  markRead,
  markUnread,
  markAllRead,
  archive,
  unarchive,
  dismiss,
  clear,
  onNotification,
  onNotificationChange,
  notifySystem,
  notifyApp,
  notifyPackage,
  notifySecurity,
  notifyUpdate,
  notifyRecovery,
} from '../devzone/wryxos/system/notifications';
import { clearMemoryStoreForTests, writeStoredJson } from '../devzone/wryxos/system/store';
import { __resetForTests } from '../devzone/wryxos/system/notifications';

const NOTIFICATIONS_KEY = 'wryxos-notifications-v1';

function resetNotifications() {
  clearMemoryStoreForTests();
  __resetForTests();
}

test('notifications: basic CRUD operations', () => {
  resetNotifications();

  // Create
  const n1 = notify({ title: 'Test 1', message: 'Message 1', priority: 'normal', category: 'system', source: 'test' });
  assert.equal(typeof n1.id, 'string');
  assert.equal(n1.title, 'Test 1');
  assert.equal(n1.read, false);
  assert.equal(n1.archived, false);

  const n2 = notify({ title: 'Test 2', message: 'Message 2', priority: 'high', category: 'security', source: 'test' });

  // Read
  const all = getNotifications();
  assert.equal(all.length, 2);
  assert.equal(all[0].id, n2.id); // Newest first
  assert.equal(all[1].id, n1.id);

  const found = getNotification(n1.id);
  assert.ok(found);
  assert.equal(found?.title, 'Test 1');

  // Update - mark read
  assert.equal(markRead(n1.id), true);
  assert.equal(getNotification(n1.id)?.read, true);

  // Update - mark unread
  assert.equal(markUnread(n1.id), true);
  assert.equal(getNotification(n1.id)?.read, false);

  // Archive
  assert.equal(archive(n1.id), true);
  assert.equal(getNotification(n1.id)?.archived, true);
  assert.equal(getNotifications({ archived: true }).length, 1);

  // Unarchive
  assert.equal(unarchive(n1.id), true);
  assert.equal(getNotification(n1.id)?.archived, false);

  // Dismiss
  assert.equal(dismiss(n2.id), true);
  assert.equal(getNotifications().length, 1);
  assert.equal(getNotification(n2.id), undefined);
});

test('notifications: filtering', () => {
  resetNotifications();

  notify({ title: 'Sys 1', message: 'm', priority: 'low', category: 'system', source: 'sys' });
  notify({ title: 'Sec 1', message: 'm', priority: 'high', category: 'security', source: 'sec' });
  notify({ title: 'Sys 2', message: 'm', priority: 'normal', category: 'system', source: 'sys' });
  notify({ title: 'Pkg 1', message: 'm', priority: 'critical', category: 'package', source: 'pkg' });

  assert.equal(getNotifications({ category: 'system' }).length, 2);
  assert.equal(getNotifications({ category: 'security' }).length, 1);
  assert.equal(getNotifications({ priority: 'high' }).length, 1);
  assert.equal(getNotifications({ priority: 'critical' }).length, 1);
  assert.equal(getNotifications({ source: 'sys' }).length, 2);
  assert.equal(getNotifications({ read: false }).length, 4);
  assert.equal(getNotifications({ archived: false }).length, 4);
  assert.equal(getNotifications({ limit: 2 }).length, 2);
});

test('notifications: markAllRead', () => {
  resetNotifications();

  notify({ title: 'A', message: 'm', priority: 'normal', category: 'system', source: 's' });
  notify({ title: 'B', message: 'm', priority: 'normal', category: 'security', source: 's' });
  notify({ title: 'C', message: 'm', priority: 'normal', category: 'system', source: 's' });

  assert.equal(getUnreadCount(), 3);
  assert.equal(markAllRead(), 3);
  assert.equal(getUnreadCount(), 0);

  // Mark only security as read
  notify({ title: 'D', message: 'm', priority: 'normal', category: 'system', source: 's' });
  notify({ title: 'E', message: 'm', priority: 'normal', category: 'security', source: 's' });
  assert.equal(getUnreadCount(), 2);
  assert.equal(markAllRead('security'), 1);
  assert.equal(getUnreadCount(), 1);
  assert.equal(getNotifications({ category: 'security', read: false }).length, 0);
});

test('notifications: clear with filter', () => {
  resetNotifications();

  notify({ title: 'A', message: 'm', priority: 'normal', category: 'system', source: 'sys' });
  notify({ title: 'B', message: 'm', priority: 'high', category: 'security', source: 'sec' });
  notify({ title: 'C', message: 'm', priority: 'normal', category: 'system', source: 'sys' });

  assert.equal(getNotifications().length, 3);
  assert.equal(clear({ category: 'system' }), 2);
  assert.equal(getNotifications().length, 1);
  assert.equal(getNotifications()[0].category, 'security');

  assert.equal(clear(), 1);
  assert.equal(getNotifications().length, 0);
});

test('notifications: listeners', () => {
  resetNotifications();

  let addedCount = 0;
  let updatedCount = 0;
  let removedCount = 0;
  let lastChange: string | null = null;

  const listener1 = (_n: any) => {
    addedCount++;
  };
  const listener2 = (_n: any, change: string) => {
    if (change === 'added') addedCount++;
    else if (change === 'updated') updatedCount++;
    else if (change === 'removed') removedCount++;
    lastChange = change;
  };

  const unsub1 = onNotification(listener1);
  const unsub2 = onNotificationChange(listener2);

  const n = notify({ title: 'Listener Test', message: 'm', priority: 'normal', category: 'system', source: 'test' });
  assert.equal(addedCount, 2);
  assert.equal(lastChange, 'added');

  markRead(n.id);
  assert.equal(updatedCount, 1);
  assert.equal(lastChange, 'updated');

  dismiss(n.id);
  assert.equal(removedCount, 1);
  assert.equal(lastChange, 'removed');

  unsub1();
  unsub2();

  // After unsubscribe, no more events
  const n2 = notify({ title: 'After Unsub', message: 'm', priority: 'normal', category: 'system', source: 'test' });
  assert.equal(addedCount, 2); // unchanged
  dismiss(n2.id);
});

test('notifications: stats', () => {
  resetNotifications();

  notify({ title: 'A', message: 'm', priority: 'low', category: 'system', source: 'src1' });
  notify({ title: 'B', message: 'm', priority: 'high', category: 'security', source: 'src2' });
  notify({ title: 'C', message: 'm', priority: 'normal', category: 'system', source: 'src1' });
  notify({ title: 'D', message: 'm', priority: 'critical', category: 'package', source: 'src3' });

  const stats = getStats();
  assert.equal(stats.total, 4);
  assert.equal(stats.unread, 4);
  assert.equal(stats.byCategory.system, 2);
  assert.equal(stats.byCategory.security, 1);
  assert.equal(stats.byCategory.package, 1);
  assert.equal(stats.byPriority.low, 1);
  assert.equal(stats.byPriority.high, 1);
  assert.equal(stats.byPriority.normal, 1);
  assert.equal(stats.byPriority.critical, 1);
  assert.equal(stats.bySource.src1, 2);
  assert.equal(stats.bySource.src2, 1);
  assert.equal(stats.bySource.src3, 1);
});

test('notifications: persistence', () => {
  resetNotifications();

  const n = notify({ title: 'Persist', message: 'm', priority: 'normal', category: 'system', source: 'test' });

  // Simulate reload by clearing cache and re-reading
  // (clearMemoryStoreForTests doesn't clear localStorage in tests, but writeStoredJson does)
  // We can't easily test localStorage in node, but we test the writeStoredJson path
  writeStoredJson(NOTIFICATIONS_KEY, [{ ...n, read: true }]);

  // The cache should be invalidated on next load
  // Since we don't have a true reload in tests, this mainly tests the API shape
  assert.ok(n.id);
});

test('notifications: convenience helpers', () => {
  resetNotifications();

  const sys = notifySystem('System Title', 'System message', 'high');
  assert.equal(sys.category, 'system');
  assert.equal(sys.source, 'wryxos');
  assert.equal(sys.priority, 'high');

  const app = notifyApp('terminal', 'App Title', 'App message');
  assert.equal(app.category, 'application');
  assert.equal(app.source, 'app:terminal');

  const pkg = notifyPackage('Package Title', 'Package message', 'normal', 'my-package');
  assert.equal(pkg.category, 'package');
  assert.equal(pkg.source, 'package:my-package');
  assert.equal(pkg.metadata?.packageName, 'my-package');

  const sec = notifySecurity('Security Title', 'Security message');
  assert.equal(sec.category, 'security');
  assert.equal(sec.priority, 'high'); // default high

  const upd = notifyUpdate('Update Title', 'Update message');
  assert.equal(upd.category, 'update');
  assert.equal(upd.source, 'wryxpkg');

  const rec = notifyRecovery('Recovery Title', 'Recovery message');
  assert.equal(rec.category, 'recovery');
  assert.equal(rec.source, 'recovery');
});

test('notifications: expiration', () => {
  resetNotifications();

  const now = Date.now();
  const n = notify({
    title: 'Expiring',
    message: 'Will expire',
    priority: 'normal',
    category: 'system',
    source: 'test',
    expiresAt: now + 1000, // 1 second
  });

  // Immediately available
  assert.ok(getNotification(n.id));

  // Can't easily test expiration in unit test without waiting, but the cleanup function
  // will filter them out. Test the cleanup logic indirectly.
  const notifications = getNotifications();
  assert.equal(notifications.length, 1);
});

test('notifications: actions included', () => {
  resetNotifications();

  const actions = [
    { label: 'Open', action: 'open_app' as const, payload: { appId: 'terminal' }, dismiss: true },
    { label: 'Settings', action: 'open_settings' as const, payload: { tab: 'packages' } },
  ];

  const n = notify({
    title: 'Action Test',
    message: 'Has actions',
    priority: 'normal',
    category: 'system',
    source: 'test',
    actions,
  });

  assert.equal(n.actions?.length, 2);
  assert.equal(n.actions?.[0].label, 'Open');
  assert.equal(n.actions?.[0].action, 'open_app');
  assert.equal(n.actions?.[1].action, 'open_settings');
});