import { useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Edit, Settings, Moon, Sun, Bell, Shield, Key, LogOut, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTheme } from "@/lib/theme";
import { useLocalAuth } from "@/components/LocalAuthProvider";

export default function Profile() {
  const { user, logout } = useLocalAuth();
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(user?.name || "");
  const [name, setName] = useState(user?.name || "");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);

  // Save now updates the card. Before, the button closed the form and threw the
  // edit away, so the page looked like it ignored the user.
  const handleSave = () => {
    const next = name.trim() || user?.name || "User";
    setDisplayName(next);
    setName(next);
    setEditing(false);
  };

  const handleCancel = () => {
    setName(user?.name || "");
    setBio("");
    setEditing(false);
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Profile</h1>
          <p className="text-muted-foreground mt-1">Manage your account and preferences</p>
        </div>
      </div>

      {/* Profile Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 mb-6">
            <div className="relative">
              <div className={cn(
                "w-24 h-24 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-3xl font-bold overflow-hidden",
                avatar && "bg-cover bg-center"
              )}>
                {!avatar ? (displayName || user?.name || "U").charAt(0).toUpperCase() : ""}
              </div>
              {editing && (
                <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-accent flex items-center justify-center cursor-pointer hover:bg-accent/80">
                  <Camera size={18} className="text-muted-foreground" />
                  <input
                    type="file"
                    accept="image/*"
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (e) => setAvatar(e.target?.result as string);
                        reader.readAsDataURL(file);
                      }
                    }}
                  />
                </label>
              )}
            </div>
            <div className="flex-1 min-w-0">
              {editing ? (
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="profileName">Display Name</Label>
                    <Input
                      id="profileName"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="profileBio">Bio</Label>
                    <textarea
                      id="profileBio"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      rows={3}
                      className="w-full rounded-lg border border-[var(--field-line)] bg-[var(--field-bg)] px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-ring/20"
                      placeholder="Tell others about yourself..."
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={handleSave}>Save</Button>
                    <Button variant="outline" onClick={handleCancel}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div>
                  <h2 className="text-2xl font-semibold">{displayName || user?.name || "User"}</h2>
                  <p className="text-muted-foreground mt-1">{user?.email}</p>
                  {bio && <p className="mt-3 text-sm">{bio}</p>}
                  <Button variant="outline" className="mt-4 gap-2" onClick={() => setEditing(true)}>
                    <Edit size={16} />
                    Edit Profile
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Settings Sections */}
      <div className="grid gap-4 md:grid-cols-2">
        {[
          { id: "appearance", label: "Appearance", icon: theme === "dark" ? Moon : Sun, href: "/app/settings/appearance", desc: "Theme, message display, animations" },
          { id: "notifications", label: "Notifications", icon: Bell, href: "/app/settings/notifications", desc: "Email, push, desktop, sounds" },
          { id: "privacy", label: "Privacy & Safety", icon: Shield, href: "/app/settings/privacy", desc: "Online status, DMs, blocked users" },
          { id: "devices", label: "Voice & Video", icon: Settings, href: "/app/settings/devices", desc: "Camera, microphone, speakers" },
          { id: "security", label: "Security", icon: Key, href: "/app/settings/security", desc: "Password, 2FA, sessions" },
        ].map((item) => (
          <Link key={item.id} to={item.href} className="block">
            <Card className="h-full hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <item.icon size={20} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium">{item.label}</h3>
                    <p className="text-sm text-muted-foreground mt-1">{item.desc}</p>
                  </div>
                  <ChevronRight size={20} className="text-muted-foreground flex-shrink-0" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Account Actions */}
      <Card className="border-destructive/50">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-destructive">Delete Account</h3>
              <p className="text-sm text-muted-foreground mt-1">Permanently delete your account and all associated data. This action cannot be undone.</p>
            </div>
            <Button variant="destructive">Delete Account</Button>
          </div>
        </CardContent>
      </Card>

      {/* Sign Out */}
      <div className="text-center pt-4">
        <Button variant="ghost" onClick={logout} className="gap-2">
          <LogOut size={16} />
          Sign Out
        </Button>
      </div>
    </div>
  );
}