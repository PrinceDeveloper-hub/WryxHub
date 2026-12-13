import { Link, useSearchParams } from "react-router-dom";
import { Search, Globe, Users, Lock, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const categories = [
  { name: "Technology", count: 45, icon: "💻" },
  { name: "Design", count: 23, icon: "🎨" },
  { name: "Gaming", count: 67, icon: "🎮" },
  { name: "Music", count: 34, icon: "🎵" },
  { name: "Education", count: 28, icon: "📚" },
  { name: "General", count: 156, icon: "💬" },
];

const featuredWorkspaces = [
  {
    id: "1",
    name: "React Developers",
    description: "A community for React developers to share knowledge, ask questions, and showcase projects.",
    memberCount: 12500,
    isPublic: true,
    category: "Technology",
    avatar: "RD",
    tags: ["React", "JavaScript", "Frontend", "Hooks"],
  },
  {
    id: "2",
    name: "Design Systems",
    description: "Discussion about design systems, component libraries, and UI consistency across products.",
    memberCount: 3400,
    isPublic: true,
    category: "Design",
    avatar: "DS",
    tags: ["Design Systems", "Figma", "Components", "Tokens"],
  },
  {
    id: "3",
    name: "Indie Game Devs",
    description: "Independent game developers sharing progress, feedback, and resources.",
    memberCount: 8900,
    isPublic: true,
    category: "Gaming",
    avatar: "GD",
    tags: ["Unity", "Godot", "Pixel Art", "Game Design"],
  },
  {
    id: "4",
    name: "TypeScript Masters",
    description: "Advanced TypeScript patterns, type gymnastics, and best practices.",
    memberCount: 5600,
    isPublic: false,
    category: "Technology",
    avatar: "TS",
    tags: ["TypeScript", "Types", "Generics", "Advanced"],
  },
  {
    id: "5",
    name: "Music Producers",
    description: "Electronic music production, mixing, mastering, and sound design.",
    memberCount: 4200,
    isPublic: true,
    category: "Music",
    avatar: "MP",
    tags: ["Ableton", "FL Studio", "Sound Design", "Mixing"],
  },
  {
    id: "6",
    name: "Learn Programming",
    description: "Beginner-friendly community for learning to code. Ask questions, get help!",
    memberCount: 15200,
    isPublic: true,
    category: "Education",
    avatar: "LP",
    tags: ["Python", "JavaScript", "Career", "Resources"],
  },
];

export default function Discover() {
  const [searchQuery, setSearchQuery] = useState("");
  // The category cards link to ?category=Name, so the filter must live in the URL.
  // Before, the state was local and those links did nothing.
  const [params, setParams] = useSearchParams();
  const categoryParam = params.get("category");
  const selectedCategory = categories.some((cat) => cat.name === categoryParam)
    ? categoryParam
    : null;

  const selectCategory = (name: string | null) => {
    const next = new URLSearchParams(params);
    if (name) next.set("category", name);
    else next.delete("category");
    setParams(next, { replace: true });
  };

  const filteredWorkspaces = featuredWorkspaces.filter((w) => {
    const matchesSearch = w.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      w.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      w.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = !selectedCategory || w.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold">Discover Communities</h1>
        <p className="text-muted-foreground mt-1">Find and join public workspaces that match your interests</p>
      </div>

      {/* Search and filters */}
      <div className="flex flex-col gap-3">
        <div className="relative w-full max-w-sm">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search communities..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={!selectedCategory ? "default" : "outline"}
            size="sm"
            onClick={() => selectCategory(null)}
            className="gap-1"
          >
            <Globe size={14} />
            All
          </Button>
          {categories.map((cat) => (
            <Button
              key={cat.name}
              variant={selectedCategory === cat.name ? "default" : "outline"}
              size="sm"
              onClick={() => selectCategory(cat.name)}
              className="gap-1"
            >
              <span>{cat.icon}</span>
              {cat.name}
              <span className="px-1.5 py-0.5 text-xs bg-muted rounded-full">{cat.count}</span>
            </Button>
          ))}
        </div>
      </div>

      {/* Featured workspaces */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Featured Communities</h2>
          <span className="text-sm text-muted-foreground">
            {filteredWorkspaces.length} workspaces
          </span>
        </div>

        {filteredWorkspaces.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Search size={48} className="mx-auto mb-3 opacity-30" />
            <p className="text-lg">No communities found</p>
            <p className="text-sm mt-1">Try adjusting your search or filters</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredWorkspaces.map((workspace) => (
              <DiscoverCard key={workspace.id} workspace={workspace} />
            ))}
          </div>
        )}
      </div>

      {/* Categories */}
      <div>
        <h2 className="text-lg font-semibold mb-4">Browse by Category</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {categories.map((cat) => (
            <Link
              key={cat.name}
              to={`/app/discover?category=${cat.name}`}
              className="group p-4 rounded-xl border border-border hover:border-primary/50 hover:bg-accent/50 transition-colors"
            >
              <div className="text-3xl mb-2">{cat.icon}</div>
              <p className="font-medium group-hover:text-primary transition-colors">{cat.name}</p>
              <p className="text-sm text-muted-foreground">{cat.count} workspaces</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function DiscoverCard({ workspace }: { workspace: typeof featuredWorkspaces[0] }) {
  return (
    <Link to={`/app/workspaces/${workspace.id}`} className="block">
      <Card className="h-full transition-shadow hover:shadow-lg">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between">
            <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg">
              {workspace.avatar}
            </div>
            <div className="flex items-center gap-1">
              {workspace.isPublic ? (
                <Globe size={16} className="text-muted-foreground" aria-label="Public workspace" />
              ) : (
                <Lock size={16} className="text-muted-foreground" aria-label="Private workspace" />
              )}
            </div>
          </div>
          <CardTitle className="mt-2">{workspace.name}</CardTitle>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          <p className="text-sm text-muted-foreground line-clamp-2">{workspace.description}</p>
          <div className="flex flex-wrap gap-1">
            {workspace.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="px-2 py-0.5 text-xs bg-muted rounded-full text-muted-foreground">
                {tag}
              </span>
            ))}
            {workspace.tags.length > 3 && (
              <span className="px-2 py-0.5 text-xs bg-muted rounded-full text-muted-foreground">
                +{workspace.tags.length - 3}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Users size={14} />
              <span>{workspace.memberCount.toLocaleString()} members</span>
            </div>
            <ChevronRight size={16} className="text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}