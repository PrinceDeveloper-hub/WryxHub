import { useState } from "react";
import { Link } from "react-router-dom";
import {
  User,
  Bell,
  Shield,
  Palette,
  Mic,
  Key,
  Moon,
  Sun,
  Monitor,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTheme, toggleTheme } from "@/lib/theme";
import { useLocalAuth } from "@/components/LocalAuthProvider";

const settingsSections = [
  { id: "profile", label: "Profile", icon: User },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "privacy", label: "Privacy & Safety", icon: Shield },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "devices", label: "Voice & Video", icon: Mic },
  { id: "security", label: "Security", icon: Key },
];

export default function Settings() {
  const { user } = useLocalAuth();
  const theme = useTheme();
  const [activeSection] = useState(settingsSections[0].id);
  const [settings, setSettings] = useState<{
    emailNotifications: boolean;
    pushNotifications: boolean;
    desktopNotifications: boolean;
    sounds: boolean;
    mentions: boolean;
    dms: boolean;
    calls: boolean;
    meetings: boolean;
    showOnlineStatus: boolean;
    allowDMsFrom: string;
    readReceipts: boolean;
    messageDisplay: string;
    showAvatars: boolean;
    animateEmojis: boolean;
    reduceMotion: boolean;
    noiseSuppression: boolean;
    echoCancellation: boolean;
    videoQuality: string;
    mirrorVideo: boolean;
  }>({
    // Notifications
    emailNotifications: true,
    pushNotifications: true,
    desktopNotifications: true,
    sounds: true,
    mentions: true,
    dms: true,
    calls: true,
    meetings: true,
    // Privacy
    showOnlineStatus: true,
    allowDMsFrom: "workspace_members",
    readReceipts: true,
    // Appearance
    messageDisplay: "comfortable",
    showAvatars: true,
    animateEmojis: true,
    reduceMotion: false,
    // Devices
    noiseSuppression: true,
    echoCancellation: true,
    videoQuality: "auto",
    mirrorVideo: true,
  });

  const section = settingsSections.find(s => s.id === activeSection);

  return (
    <div className="flex-1 overflow-hidden">
      <div className="flex h-full">
        {/* Sidebar navigation */}
        <aside className="w-64 border-r border-border bg-background/50">
          <div className="p-4 border-b border-border">
            <h2 className="text-lg font-semibold">Settings</h2>
          </div>
          <nav className="p-3 space-y-1 overflow-y-auto flex-1">
            {settingsSections.map((section) => (
              <Link
                key={section.id}
                to={`/app/settings/${section.id}`}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                  activeSection === section.id
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <section.icon size={18} strokeWidth={2} aria-hidden="true" />
                <span>{section.label}</span>
              </Link>
            ))}
          </nav>
          <div className="p-4 border-t border-border">
            <p className="text-xs text-muted-foreground">
              Version 1.0.0 • WryxHub
            </p>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto p-6 max-w-3xl">
          {section && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold flex items-center gap-2">
                  <section.icon size={24} strokeWidth={2} />
                  {section.label}
                </h1>
                <p className="text-muted-foreground mt-1">
                  {getSectionDescription(section.id)}
                </p>
              </div>

              <Card>
                <CardContent className="pt-6">
                  {renderSectionContent(section.id, settings, setSettings, theme, user)}
                </CardContent>
              </Card>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function getSectionDescription(id: string) {
  switch (id) {
    case "profile":
      return "Manage your profile, avatar, and display name";
    case "notifications":
      return "Configure how and when you receive notifications";
    case "privacy":
      return "Control your visibility and who can contact you";
    case "appearance":
      return "Customize the look and feel of WryxHub";
    case "devices":
      return "Configure your microphone, camera, and audio settings";
    case "security":
      return "Manage your password, sessions, and two-factor authentication";
    default:
      return "";
  }
}

function renderSectionContent(
  id: string,
  settings: any,
  setSettings: React.Dispatch<React.SetStateAction<any>>,
  theme: "light" | "dark",
  user: any
) {
  const updateSetting = (key: string, value: any) => {
    setSettings((prev: any) => ({ ...prev, [key]: value }));
  };

  switch (id) {
    case "profile":
      return (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-2xl font-bold">
              {user?.name?.charAt(0).toUpperCase() ?? "U"}
            </div>
            <div>
              <Button variant="outline">Change Avatar</Button>
              <p className="text-sm text-muted-foreground mt-1">JPG, PNG, GIF up to 5MB</p>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <Label htmlFor="displayName">Display Name</Label>
              <Input id="displayName" defaultValue={user?.name} placeholder="Your name" />
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" defaultValue={user?.email} disabled />
              <p className="text-sm text-muted-foreground mt-1">Email changes require verification</p>
            </div>
            <div>
              <Label htmlFor="bio">About Me</Label>
              <textarea
                id="bio"
                rows={3}
                className="w-full px-3 py-2 bg-field-bg border border-field-line rounded-lg text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/20"
                placeholder="Tell others about yourself..."
              />
            </div>
          </div>
          <Button>Save Changes</Button>
        </div>
      );

    case "notifications":
      return (
        <div className="space-y-6">
          <h3 className="font-medium">Notification Types</h3>
          <div className="space-y-3">
            {[
              { key: "mentions", label: "Mentions", desc: "When someone mentions you" },
              { key: "dms", label: "Direct Messages", desc: "New DMs and group messages" },
              { key: "calls", label: "Calls", desc: "Incoming voice and video calls" },
              { key: "meetings", label: "Meetings", desc: "Meeting invites and reminders" },
            ].map((item) => (
              <SettingRow key={item.key}>
                <div>
                  <p className="font-medium">{item.label}</p>
                  <p className="text-sm text-muted-foreground">{item.desc}</p>
                </div>
                <Switch
                  checked={settings[item.key]}
                  onCheckedChange={(v) => updateSetting(item.key, v)}
                />
              </SettingRow>
            ))}
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Delivery Methods</h3>
            <div className="space-y-3">
              {[
                { key: "desktopNotifications", label: "Desktop Notifications", desc: "Show system notifications" },
                { key: "emailNotifications", label: "Email Notifications", desc: "Receive email summaries" },
                { key: "pushNotifications", label: "Push Notifications", desc: "Mobile push notifications" },
                { key: "sounds", label: "Notification Sounds", desc: "Play sounds for notifications" },
              ].map((item) => (
                <SettingRow key={item.key}>
                  <div>
                    <p className="font-medium">{item.label}</p>
                    <p className="text-sm text-muted-foreground">{item.desc}</p>
                  </div>
                  <Switch
                    checked={settings[item.key]}
                    onCheckedChange={(v) => updateSetting(item.key, v)}
                  />
                </SettingRow>
              ))}
            </div>
          </div>
        </div>
      );

    case "privacy":
      return (
        <div className="space-y-6">
          <div className="space-y-3">
            {[
              { key: "showOnlineStatus", label: "Show Online Status", desc: "Let others see when you're online" },
              { key: "readReceipts", label: "Read Receipts", desc: "Show when you've read messages" },
            ].map((item) => (
              <SettingRow key={item.key}>
                <div>
                  <p className="font-medium">{item.label}</p>
                  <p className="text-sm text-muted-foreground">{item.desc}</p>
                </div>
                <Switch
                  checked={settings[item.key]}
                  onCheckedChange={(v) => updateSetting(item.key, v)}
                />
              </SettingRow>
            ))}
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Direct Messages</h3>
            <div className="space-y-2">
              <Label>Who can DM you</Label>
              <select
                value={settings.allowDMsFrom}
                onChange={(e) => updateSetting("allowDMsFrom", e.target.value)}
                className="w-full px-3 py-2 bg-field-bg border border-field-line rounded-lg text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/20"
              >
                <option value="everyone">Everyone</option>
                <option value="workspace_members">Workspace Members Only</option>
                <option value="contacts">Contacts Only</option>
                <option value="none">No One</option>
              </select>
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Blocked Users</h3>
            <p className="text-sm text-muted-foreground mb-4">Manage users you've blocked</p>
            <Button variant="outline">Manage Blocked Users</Button>
          </div>
        </div>
      );

    case "appearance":
      return (
        <div className="space-y-6">
          <div>
            <h3 className="font-medium mb-4">Theme</h3>
            <div className="grid grid-cols-3 gap-3">
              {(["light", "dark", "system"] as const).map((t) => {
                const isActive = t === "system" ? theme === "dark" || theme === "light" : theme === t;
                return (
                  <button
                    key={t}
                    onClick={() => toggleTheme()}
                    className={cn(
                      "relative p-4 rounded-lg border-2 transition-colors text-left",
                      isActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      {t === "light" && <Sun size={24} className={isActive ? "text-primary" : "text-muted-foreground"} />}
                      {t === "dark" && <Moon size={24} className={isActive ? "text-primary" : "text-muted-foreground"} />}
                      {t === "system" && <Monitor size={24} className={isActive ? "text-primary" : "text-muted-foreground"} />}
                      <div>
                        <p className="font-medium capitalize">{t}</p>
                        <p className="text-sm text-muted-foreground">
                          {t === "system" ? "Matches your system setting" : `${t.charAt(0).toUpperCase() + t.slice(1)} mode`}
                        </p>
                      </div>
                    </div>
                    {isActive && (
                      <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary flex items-center justify-center">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Display</h3>
            <div className="space-y-3">
              {[
                { key: "messageDisplay", label: "Message Display", options: ["compact", "comfortable"] as const, desc: "Spacing between messages", type: "select" as const },
                { key: "showAvatars", label: "Show Avatars", type: "boolean" as const, desc: "Display user avatars in messages" },
                { key: "animateEmojis", label: "Animate Emojis", type: "boolean" as const, desc: "Play animated emoji reactions" },
                { key: "reduceMotion", label: "Reduce Motion", type: "boolean" as const, desc: "Minimize animations and transitions" },
              ].map((item) => (
                <SettingRow key={item.key}>
                  <div>
                    <p className="font-medium">{item.label}</p>
                    <p className="text-sm text-muted-foreground">{item.desc}</p>
                  </div>
                  {item.type === "boolean" ? (
                    <Switch
                      checked={settings[item.key]}
                      onCheckedChange={(v) => updateSetting(item.key, v)}
                    />
                  ) : (
                    <select
                      value={settings[item.key]}
                      onChange={(e) => updateSetting(item.key, e.target.value)}
                      className="px-3 py-1.5 bg-field-bg border border-field-line rounded-lg text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/20"
                    >
                      {item.options.map((opt) => (
                        <option key={opt} value={opt}>{opt.charAt(0).toUpperCase() + opt.slice(1)}</option>
                      ))}
                    </select>
                  )}
                </SettingRow>
              ))}
            </div>
          </div>
        </div>
      );

    case "devices":
      return (
        <div className="space-y-6">
          <div>
            <h3 className="font-medium mb-4">Camera</h3>
            <div className="space-y-3">
              <SettingRow>
                <div>
                  <p className="font-medium">Camera</p>
                  <p className="text-sm text-muted-foreground">Select your video input device</p>
                </div>
                <select className="w-64 px-3 py-1.5 bg-field-bg border border-field-line rounded-lg text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/20">
                  <option>FaceTime HD Camera (Built-in)</option>
                  <option>Logitech C920</option>
                </select>
              </SettingRow>
              <SettingRow>
                <div>
                  <p className="font-medium">Mirror My Video</p>
                  <p className="text-sm text-muted-foreground">Flip your video preview horizontally</p>
                </div>
                <Switch
                  checked={settings.mirrorVideo}
                  onCheckedChange={(v) => updateSetting("mirrorVideo", v)}
                />
              </SettingRow>
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Microphone</h3>
            <div className="space-y-3">
              <SettingRow>
                <div>
                  <p className="font-medium">Microphone</p>
                  <p className="text-sm text-muted-foreground">Select your audio input device</p>
                </div>
                <select className="w-64 px-3 py-1.5 bg-field-bg border border-field-line rounded-lg text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/20">
                  <option>MacBook Pro Microphone</option>
                  <option>Blue Yeti</option>
                  <option>AirPods Pro</option>
                </select>
              </SettingRow>
              <SettingRow>
                <div>
                  <p className="font-medium">Input Volume</p>
                  <p className="text-sm text-muted-foreground">Adjust microphone sensitivity</p>
                </div>
                <input type="range" min="0" max="100" defaultValue={80} className="w-48" />
              </SettingRow>
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Speakers</h3>
            <div className="space-y-3">
              <SettingRow>
                <div>
                  <p className="font-medium">Output Device</p>
                  <p className="text-sm text-muted-foreground">Select where audio plays</p>
                </div>
                <select className="w-64 px-3 py-1.5 bg-field-bg border border-field-line rounded-lg text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/20">
                  <option>MacBook Pro Speakers</option>
                  <option>AirPods Pro</option>
                  <option>External Monitor</option>
                </select>
              </SettingRow>
              <SettingRow>
                <div>
                  <p className="font-medium">Output Volume</p>
                  <p className="text-sm text-muted-foreground">Adjust output volume</p>
                </div>
                <input type="range" min="0" max="100" defaultValue={70} className="w-48" />
              </SettingRow>
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Advanced</h3>
            <div className="space-y-3">
              {[
                { key: "noiseSuppression", label: "Noise Suppression", desc: "Remove background noise from your microphone" },
                { key: "echoCancellation", label: "Echo Cancellation", desc: "Remove echo from your microphone audio" },
                { key: "videoQuality", label: "Video Quality", type: "select", options: ["auto", "720p", "1080p", "4k"], desc: "Maximum video resolution" },
              ].map((item) => (
                <SettingRow key={item.key}>
                  <div>
                    <p className="font-medium">{item.label}</p>
                    <p className="text-sm text-muted-foreground">{item.desc}</p>
                  </div>
                  {item.type === "select" ? (
                    <select
                      value={settings[item.key]}
                      onChange={(e) => updateSetting(item.key, e.target.value)}
                      className="w-48 px-3 py-1.5 bg-field-bg border border-field-line rounded-lg text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/20"
                    >
                      {item.options.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  ) : (
                    <Switch
                      checked={settings[item.key]}
                      onCheckedChange={(v) => updateSetting(item.key, v)}
                    />
                  )}
                </SettingRow>
              ))}
            </div>
          </div>
        </div>
      );

    case "security":
      return (
        <div className="space-y-6">
          <div>
            <h3 className="font-medium mb-4">Password</h3>
            <div className="space-y-3">
              <SettingRow>
                <div>
                  <p className="font-medium">Change Password</p>
                  <p className="text-sm text-muted-foreground">Update your account password</p>
                </div>
                <Button variant="outline">Change Password</Button>
              </SettingRow>
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Two-Factor Authentication</h3>
            <p className="text-sm text-muted-foreground mb-4">Add an extra layer of security to your account</p>
            <Button variant="outline">Enable 2FA</Button>
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium mb-4">Active Sessions</h3>
            <p className="text-sm text-muted-foreground mb-4">Manage your active login sessions</p>
            <div className="space-y-2">
              <SessionRow
                device="MacBook Pro • Chrome"
                location="San Francisco, CA"
                current={true}
                lastActive="Active now"
              />
              <SessionRow
                device="iPhone 15 • Safari"
                location="San Francisco, CA"
                current={false}
                lastActive="2 hours ago"
              />
              <SessionRow
                device="Windows PC • Edge"
                location="New York, NY"
                current={false}
                lastActive="3 days ago"
              />
            </div>
            <Button variant="outline" className="mt-4">Log Out of All Sessions</Button>
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="font-medium text-destructive mb-4">Danger Zone</h3>
            <div className="space-y-3">
              <SettingRow>
                <div>
                  <p className="font-medium text-destructive">Delete Account</p>
                  <p className="text-sm text-muted-foreground">Permanently delete your account and all data</p>
                </div>
                <Button variant="destructive" className="w-fit">Delete Account</Button>
              </SettingRow>
            </div>
          </div>
        </div>
      );

    default:
      return <div>Select a section</div>;
  }
}

function SettingRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-3">
      {children}
    </div>
  );
}

function SessionRow({ device, location, current, lastActive }: {
  device: string;
  location: string;
  current: boolean;
  lastActive: string;
}) {
  return (
    <div className="flex items-center justify-between p-3 rounded-lg bg-accent/50">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <Monitor size={18} className="text-primary" />
        </div>
        <div>
          <p className="font-medium flex items-center gap-2">
            {device}
            {current && <span className="px-1.5 py-0.5 text-xs bg-primary/10 text-primary rounded-full">Current</span>}
          </p>
          <p className="text-sm text-muted-foreground">{location}</p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-sm text-muted-foreground">{lastActive}</p>
        {!current && (
          <Button variant="ghost" size="sm" className="mt-1">Log Out</Button>
        )}
      </div>
    </div>
  );
}