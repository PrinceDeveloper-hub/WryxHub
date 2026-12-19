import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getUserPreferences,
  saveUserPreferences,
  resetUserPreferences,
  getShortcut,
  setShortcut,
  resetShortcut,
  resetAllShortcuts,
  getAppSetting,
  setAppSetting,
  removeAppSetting,
  exportPreferences,
  importPreferences,
  DEFAULT_PREFERENCES,
  __resetUserPreferencesForTests,
} from '../devzone/wryxos/system/userPreferences';
import { clearMemoryStoreForTests } from '../devzone/wryxos/system/store';

function resetPrefs() {
  clearMemoryStoreForTests();
  __resetUserPreferencesForTests();
}

test('userPreferences: defaults are returned when nothing stored', () => {
  resetPrefs();
  const prefs = getUserPreferences();
  assert.deepEqual(prefs.theme, DEFAULT_PREFERENCES.theme);
  assert.deepEqual(prefs.desktop, DEFAULT_PREFERENCES.desktop);
  assert.deepEqual(prefs.windows, DEFAULT_PREFERENCES.windows);
  assert.deepEqual(prefs.fileManager, DEFAULT_PREFERENCES.fileManager);
  assert.deepEqual(prefs.terminal, DEFAULT_PREFERENCES.terminal);
  assert.deepEqual(prefs.notifications, DEFAULT_PREFERENCES.notifications);
  assert.deepEqual(prefs.privacy, DEFAULT_PREFERENCES.privacy);
  assert.deepEqual(prefs.accessibility, DEFAULT_PREFERENCES.accessibility);
  assert.equal(prefs.shortcuts.length, DEFAULT_PREFERENCES.shortcuts.length);
  assert.equal(prefs.version, 1);
});

test('userPreferences: save and load partial updates', () => {
  resetPrefs();
  
  // Save a theme change
  saveUserPreferences({
    theme: { mode: 'light', accentColor: 'blue', scrimLevel: 'deep', fontScale: 1.2 },
  });
  
  const prefs = getUserPreferences();
  assert.equal(prefs.theme.mode, 'light');
  assert.equal(prefs.theme.accentColor, 'blue');
  assert.equal(prefs.theme.scrimLevel, 'deep');
  assert.equal(prefs.theme.fontScale, 1.2);
  // Other theme properties should remain
  assert.ok(prefs.desktop);
  assert.ok(prefs.windows);
});

test('userPreferences: deep merge preserves nested objects', () => {
  resetPrefs();
  
  // Save only part of desktop config
  saveUserPreferences({
    desktop: { wallpaper: '/custom/wallpaper.png' },
  } as Partial<import('../devzone/wryxos/system/userPreferences').UserPreferences>);
  
  const prefs = getUserPreferences();
  assert.equal(prefs.desktop.wallpaper, '/custom/wallpaper.png');
  // Other desktop properties should remain from defaults
  assert.equal(prefs.desktop.wallpaperMode, 'fill');
  assert.equal(prefs.desktop.showDesktopIcons, true);
  assert.equal(prefs.desktop.iconSize, 'medium');
});

test('userPreferences: shortcut management', () => {
  resetPrefs();
  
  // Get existing shortcut
  const terminalShortcut = getShortcut('open_terminal');
  assert.ok(terminalShortcut);
  assert.equal(terminalShortcut.key, 't');
  assert.equal(terminalShortcut.ctrl, true);
  assert.equal(terminalShortcut.alt, true);
  
  // Set new shortcut
  setShortcut('custom_action', { key: 'x', ctrl: true, meta: true });
  const custom = getShortcut('custom_action');
  assert.ok(custom);
  assert.equal(custom.key, 'x');
  assert.equal(custom.ctrl, true);
  assert.equal(custom.meta, true);
  
  // Update existing shortcut - merges with existing, preserves other properties
  setShortcut('open_terminal', { key: 't', meta: true });
  const updated = getShortcut('open_terminal')!;
  assert.equal(updated.key, 't');
  assert.equal(updated.meta, true);
  // alt is preserved from default since not specified in update
  assert.equal(updated.alt, true);
  assert.equal(updated.ctrl, true);
});

test('userPreferences: reset shortcut to default', () => {
  resetPrefs();
  
  // Modify a shortcut
  setShortcut('open_terminal', { key: 't', meta: true });
  let shortcut = getShortcut('open_terminal');
  assert.equal(shortcut?.meta, true);
  
  // Reset to default
  resetShortcut('open_terminal');
  shortcut = getShortcut('open_terminal');
  // Default has meta: undefined, ctrl: true, alt: true
  assert.equal(shortcut?.meta, undefined);
  assert.equal(shortcut?.ctrl, true);
  assert.equal(shortcut?.alt, true);
});

test('userPreferences: reset all shortcuts', () => {
  resetPrefs();
  
  // Modify multiple shortcuts
  setShortcut('open_terminal', { key: 'x' });
  setShortcut('open_file_manager', { key: 'y' });
  
  // Reset all
  resetAllShortcuts();
  
  const terminal = getShortcut('open_terminal');
  const fileManager = getShortcut('open_file_manager');
  assert.deepEqual(terminal, DEFAULT_PREFERENCES.shortcuts.find(s => s.action === 'open_terminal'));
  assert.deepEqual(fileManager, DEFAULT_PREFERENCES.shortcuts.find(s => s.action === 'open_file_manager'));
});

test('userPreferences: app settings', () => {
  resetPrefs();
  
  // Set app settings
  setAppSetting('terminal', 'fontSize', 14);
  setAppSetting('terminal', 'theme', 'dark');
  setAppSetting('editor', 'tabSize', 2);
  
  assert.equal(getAppSetting('terminal', 'fontSize'), 14);
  assert.equal(getAppSetting('terminal', 'theme'), 'dark');
  assert.equal(getAppSetting('editor', 'tabSize'), 2);
  assert.equal(getAppSetting('terminal', 'nonexistent'), undefined);
  assert.equal(getAppSetting('nonexistent', 'key'), undefined);
  
  // Remove setting
  removeAppSetting('terminal', 'theme');
  assert.equal(getAppSetting('terminal', 'theme'), undefined);
  assert.equal(getAppSetting('terminal', 'fontSize'), 14); // Other setting remains
  
  // Remove all settings for an app
  removeAppSetting('terminal', 'fontSize');
  assert.equal(getAppSetting('terminal', 'fontSize'), undefined);
});

test('userPreferences: export and import', () => {
  resetPrefs();
  
  // Modify preferences
  saveUserPreferences({
    theme: { mode: 'light', accentColor: 'blue', scrimLevel: 'deep', fontScale: 1.2 },
    desktop: { wallpaper: '/custom.png' },
  } as Partial<import('../devzone/wryxos/system/userPreferences').UserPreferences>);
  
  // Export
  const exported = exportPreferences();
  assert.ok(exported.length > 0);
  
  // Reset and import
  resetPrefs();
  const imported = importPreferences(exported);
  
  assert.equal(imported.theme.mode, 'light');
  assert.equal(imported.theme.accentColor, 'blue');
  assert.equal(imported.desktop.wallpaper, '/custom.png');
  
  // Verify it's persisted
  const prefs = getUserPreferences();
  assert.equal(prefs.theme.mode, 'light');
});

test('userPreferences: import validates and merges with defaults', () => {
  resetPrefs();
  
  // Import partial JSON
  const partialJson = JSON.stringify({
    theme: { mode: 'light' },
    desktop: { wallpaper: '/test.png' },
  });
  
  const imported = importPreferences(partialJson);
  
  // Should have the imported values
  assert.equal(imported.theme.mode, 'light');
  assert.equal(imported.desktop.wallpaper, '/test.png');
  
  // Should have defaults for missing values
  assert.equal(imported.theme.accentColor, 'purple'); // default
  assert.equal(imported.theme.scrimLevel, 'subtle'); // default
  assert.equal(imported.desktop.wallpaperMode, 'fill'); // default
});

test('userPreferences: reset clears everything to defaults', () => {
  resetPrefs();
  
  // Modify many settings
  saveUserPreferences({
    theme: { mode: 'light', accentColor: 'blue', scrimLevel: 'deep', fontScale: 1.5 },
    desktop: { wallpaper: '/custom.png' },
    windows: { defaultWidth: 1200, defaultHeight: 800 },
    shortcuts: [{ action: 'test', key: 'x' }],
  } as Partial<import('../devzone/wryxos/system/userPreferences').UserPreferences>);
  
  // Reset
  const reset = resetUserPreferences();
  
  assert.deepEqual(reset.theme, DEFAULT_PREFERENCES.theme);
  assert.deepEqual(reset.desktop, DEFAULT_PREFERENCES.desktop);
  assert.deepEqual(reset.windows, DEFAULT_PREFERENCES.windows);
  assert.deepEqual(reset.shortcuts, DEFAULT_PREFERENCES.shortcuts);
});

test('userPreferences: version is maintained', () => {
  resetPrefs();
  
  const prefs = getUserPreferences();
  assert.equal(prefs.version, 1);
  
  saveUserPreferences({ theme: { mode: 'light', accentColor: 'purple', scrimLevel: 'subtle', fontScale: 1 } } as Partial<import('../devzone/wryxos/system/userPreferences').UserPreferences>);
  const updated = getUserPreferences();
  assert.equal(updated.version, 1);
  
  resetUserPreferences();
  const reset = getUserPreferences();
  assert.equal(reset.version, 1);
});

test('userPreferences: updatedAt is set on changes', () => {
  resetPrefs();
  
  const before = Date.now();
  saveUserPreferences({ theme: { mode: 'light', accentColor: 'purple', scrimLevel: 'subtle', fontScale: 1 } } as Partial<import('../devzone/wryxos/system/userPreferences').UserPreferences>);
  const after = Date.now();
  
  const prefs = getUserPreferences();
  assert.ok(prefs.updatedAt >= before);
  assert.ok(prefs.updatedAt <= after);
});

test('userPreferences: shortcut with all modifiers', () => {
  resetPrefs();
  
  setShortcut('complex_action', { key: 'x', ctrl: true, meta: true, shift: true, alt: true });
  const shortcut = getShortcut('complex_action');
  
  assert.ok(shortcut);
  assert.equal(shortcut.key, 'x');
  assert.equal(shortcut.ctrl, true);
  assert.equal(shortcut.meta, true);
  assert.equal(shortcut.shift, true);
  assert.equal(shortcut.alt, true);
});

test('userPreferences: app settings persistence across resets', () => {
  resetPrefs();
  
  setAppSetting('terminal', 'fontSize', 16);
  setAppSetting('editor', 'theme', 'dark');
  
  // Partial reset (theme only)
  saveUserPreferences({ theme: { mode: 'light', accentColor: 'purple', scrimLevel: 'subtle', fontScale: 1 } } as Partial<import('../devzone/wryxos/system/userPreferences').UserPreferences>);
  
  // App settings should persist
  assert.equal(getAppSetting('terminal', 'fontSize'), 16);
  assert.equal(getAppSetting('editor', 'theme'), 'dark');
});

test('userPreferences: removeAppSetting cleans up empty objects', () => {
  resetPrefs();
  
  setAppSetting('terminal', 'setting1', 'value1');
  setAppSetting('terminal', 'setting2', 'value2');
  
  removeAppSetting('terminal', 'setting1');
  // setting2 should remain
  assert.equal(getAppSetting('terminal', 'setting2'), 'value2');
  
  removeAppSetting('terminal', 'setting2');
  // terminal object should be cleaned up
  const prefs = getUserPreferences();
  assert.equal(prefs.appSettings.terminal, undefined);
});

test('userPreferences: import throws on invalid JSON', () => {
  resetPrefs();
  
  assert.throws(() => {
    importPreferences('invalid json{');
  }, /Failed to import preferences/);
});

test('userPreferences: all default shortcuts have required properties', () => {
  for (const shortcut of DEFAULT_PREFERENCES.shortcuts) {
    assert.ok(shortcut.action, 'Shortcut must have action');
    assert.ok(shortcut.key, 'Shortcut must have key');
    assert.ok(typeof shortcut.action === 'string', 'Action must be string');
    assert.ok(typeof shortcut.key === 'string', 'Key must be string');
    // Modifiers are optional but if present must be boolean
    if (shortcut.ctrl !== undefined) assert.equal(typeof shortcut.ctrl, 'boolean');
    if (shortcut.meta !== undefined) assert.equal(typeof shortcut.meta, 'boolean');
    if (shortcut.shift !== undefined) assert.equal(typeof shortcut.shift, 'boolean');
    if (shortcut.alt !== undefined) assert.equal(typeof shortcut.alt, 'boolean');
  }
});