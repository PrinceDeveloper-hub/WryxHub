import { Link } from "react-router-dom";
import { Plus, Search, Users, Globe, Lock, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const myWorkspaces = [
  { id: "1", name: "WryxHub HQ", description: "Main workspace for the WryxHub team", memberCount: 24, isPublic: false, avatar: "WH" },
  { id: "2", name: "Design Team", description: "Design discussions and reviews", memberCount: 8, isPublic: false, avatar: "DT" },
  { id: "3", name: "Frontend Engineers", description: "Frontend development chat", memberCount: 12, isPublic: true, avatar: "FE" },
];

const discoverWorkspaces = [
  { id: "4", name: "React Developers", description: "Community for React developers", memberCount: 1250, isPublic: true, avatar: "RD" },
  { id: "5", name: "TypeScript Tips", description: "Share TypeScript knowledge", memberCount: 890, isPublic: true, avatar: "TS" },
  { id: "6", name: "Remote Workers", description: "Tips for remote work", memberCount: 2100, isPublic: true, avatar: "RW" },
];

export default function Workspaces() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"mine" | "discover">("mine");

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Workspaces</h1>
          <p className="text-muted-foreground mt-1">Your communities and teams</p>
        </div>
        <Button asChild>
          <Link to="/app/workspaces/create">
            <Plus size={16} className="mr-2" />
            Create Workspace
          </Link>
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 border-b border-border">
        <button
          onClick={() => setActiveTab("mine")}
          className={cn(
            "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
            activeTab === "mine"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Users size={16} className="inline mr-1" />
          My Workspaces ({myWorkspaces.length})
        </button>
        <button
          onClick={() => setActiveTab("discover")}
          className={cn(
            "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
            activeTab === "discover"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Globe size={16} className="inline mr-1" />
          Discover
        </button>
      </div>

      {/* Search */}
      <div className="max-w-xl">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search workspaces..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Workspace grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(activeTab === "mine" ? myWorkspaces : discoverWorkspaces)
          .filter((w) => w.name.toLowerCase().includes(searchQuery.toLowerCase()))
          .map((workspace) => (
            <WorkspaceCard key={workspace.id} workspace={workspace} />
          ))}
      </div>

      {((activeTab === "mine" ? myWorkspaces : discoverWorkspaces).filter((w) =>
        w.name.toLowerCase().includes(searchQuery.toLowerCase())
      )).length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <Search size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-lg">No workspaces found</p>
          <p className="text-sm mt-1">Try adjusting your search</p>
        </div>
      )}
    </div>
  );
}

function hueOf(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}

/**
 * Community canvas card: a cover band carries the workspace identity, so a
 * space reads as a place first and a row of metadata second.
 */
function WorkspaceCard({ workspace }: { workspace: typeof myWorkspaces[0] }) {
  const hue = hueOf(workspace.name);

  return (
    <Link to={`/app/workspaces/${workspace.id}`} className="group block h-full">
      <Card className="h-full overflow-hidden transition-shadow hover:shadow-lg">
        <div
          className="relative h-20"
          style={{
            backgroundImage: `linear-gradient(120deg, hsl(${hue} 70% 52%) 0%, hsl(${(hue + 40) % 360} 62% 38%) 100%)`,
          }}
          aria-hidden="true"
        >
          <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_-30%,rgba(255,255,255,0.4),transparent_60%)]" />
          <span className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-lg bg-white/15 text-white backdrop-blur-sm">
            {workspace.isPublic ? <Globe size={14} /> : <Lock size={14} />}
          </span>
          <span className="absolute -bottom-6 left-4 grid h-12 w-12 place-items-center rounded-2xl border-2 border-card bg-card text-sm font-bold text-foreground shadow-sm">
            {workspace.avatar}
          </span>
        </div>
        <CardHeader className="px-4 pb-1 pt-8">
          <CardTitle className="text-lg font-semibold">{workspace.name}</CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 pt-0">
          <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">{workspace.description}</p>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Users size={14} />
              <span>{workspace.memberCount} members</span>
            </div>
            <ChevronRight
              size={16}
              className="text-muted-foreground transition-transform group-hover:translate-x-0.5"
            />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}