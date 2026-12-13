import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Globe, Lock, Image } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function CreateWorkspace() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (name.trim().length < 2) {
      setError("Workspace name must be at least 2 characters");
      return;
    }

    if (!slug) {
      setError("Add at least one letter or number to the name");
      return;
    }

    setLoading(true);
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setLoading(false);

    // In real app, this would call Convex mutation. Use the slug the form previewed
    // instead of a fixed "new-workspace" address.
    navigate(`/app/workspaces/${slug}`, { replace: true });
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-2xl mx-auto">
      <Link
        to="/app/workspaces"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ArrowLeft size={16} />
        Back to workspaces
      </Link>

      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Create a workspace</h1>
          <p className="text-muted-foreground mt-1">Set up a new space for your team or community</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Avatar upload */}
          <div>
            <Label className="block mb-2">Workspace icon (optional)</Label>
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className={cn(
                  "w-20 h-20 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold text-2xl overflow-hidden",
                  avatar && "bg-cover bg-center"
                )}>
                  {!avatar && name ? name.charAt(0).toUpperCase() : "W"}
                </div>
                <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-accent flex items-center justify-center cursor-pointer hover:bg-accent/80">
                  <Image size={18} className="text-muted-foreground" />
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
              </div>
              <div className="text-sm text-muted-foreground">
                <p>Recommended: 512x512px</p>
                <p>Max 5MB • JPG, PNG, GIF</p>
              </div>
            </div>
          </div>

          {/* Name */}
          <div>
            <Label htmlFor="name">Workspace name *</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Acme Inc"
              maxLength={50}
            />
            <p className="text-xs text-muted-foreground mt-1">
              {name ? `URL: wryxhub.com/${slug}` : "This will be your workspace URL"}
            </p>
          </div>

          {/* Description */}
          <div>
            <Label htmlFor="description">Description (optional)</Label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What's this workspace for?"
              rows={3}
              className="w-full rounded-lg border border-[var(--field-line)] bg-[var(--field-bg)] px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-ring/20"
            />
          </div>

          {/* Visibility */}
          <div>
            <Label className="block mb-2">Visibility</Label>
            <div className="grid grid-cols-2 gap-3">
              <label className={cn(
                "relative cursor-pointer p-4 rounded-lg border-2 transition-colors",
                isPublic ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
              )}>
                <input
                  type="radio"
                  name="visibility"
                  value="public"
                  checked={isPublic}
                  onChange={() => setIsPublic(true)}
                  className="sr-only"
                />
                <div className="flex items-center gap-3">
                  <Globe size={24} className={cn(isPublic ? "text-primary" : "text-muted-foreground")} />
                  <div>
                    <p className="font-medium">Public</p>
                    <p className="text-sm text-muted-foreground">Anyone can find and join</p>
                  </div>
                </div>
              </label>
              <label className={cn(
                "relative cursor-pointer p-4 rounded-lg border-2 transition-colors",
                !isPublic ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
              )}>
                <input
                  type="radio"
                  name="visibility"
                  value="private"
                  checked={!isPublic}
                  onChange={() => setIsPublic(false)}
                  className="sr-only"
                />
                <div className="flex items-center gap-3">
                  <Lock size={24} className={cn(!isPublic ? "text-primary" : "text-muted-foreground")} />
                  <div>
                    <p className="font-medium">Private</p>
                    <p className="text-sm text-muted-foreground">Invite only</p>
                  </div>
                </div>
              </label>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button variant="outline" asChild>
              <Link to="/app/workspaces">Cancel</Link>
            </Button>
            <Button type="submit" disabled={loading || name.trim().length < 2}>
              {loading ? "Creating..." : "Create workspace"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}