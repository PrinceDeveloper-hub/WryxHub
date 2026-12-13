import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Search,
  Users,
  Activity,
  MoreHorizontal,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface Member {
  id: string;
  name: string;
  role: string;
  status: "online" | "idle" | "dnd" | "offline";
  avatar?: string;
}

const mockMembers: Member[] = [
  { id: "1", name: "Maya Okafor", role: "Owner", status: "online" },
  { id: "2", name: "Dev Raman", role: "Admin", status: "online" },
  { id: "3", name: "Kenji Mori", role: "Admin", status: "idle" },
  { id: "4", name: "Lina Sørensen", role: "Member", status: "online" },
  { id: "5", name: "Tobias Krantz", role: "Member", status: "dnd" },
  { id: "6", name: "Priya Nair", role: "Member", status: "offline" },
  { id: "7", name: "Ruth Adeyemi", role: "Member", status: "offline" },
  { id: "8", name: "Sana Qureshi", role: "Member", status: "online" },
  { id: "9", name: "Nina Horvat", role: "Member", status: "idle" },
  { id: "10", name: "Marcus Bell", role: "Guest", status: "online" },
];

const mockActivity = [
  { id: "1", actor: "Dev Raman", action: "Opened party", target: "Launch room", at: "2h ago" },
  { id: "2", actor: "Kenji Mori", action: "Scheduled room", target: "Incident review", at: "4h ago" },
  { id: "3", actor: "Maya Okafor", action: "Invited member", target: "ana@wryxhub.com", at: "2d ago" },
  { id: "4", actor: "Maya Okafor", action: "Suspended member", target: "Jon Park", at: "12d ago" },
  { id: "5", actor: "Kenji Mori", action: "Resolved report", target: "Repeated off-topic posts", at: "4d ago" },
];

export function RightPanel() {
  const [activeTab, setActiveTab] = useState<"members" | "activity" | "search">("members");
  const [searchQuery, setSearchQuery] = useState("");

  const handleTabChange = (value: string) => {
    setActiveTab(value as "members" | "activity" | "search");
  };

  return (
    <aside className="w-80 flex flex-col bg-background border-l border-border hidden lg:flex">
      {/* Tabs */}
      <div className="border-b border-border">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
          <TabsList className="grid w-full grid-cols-3 bg-transparent p-0">
            <TabsTrigger value="members" className="px-2 py-1.5 text-xs">
              <div className="flex items-center justify-center gap-1.5">
                <Users size={13} />
                <span>Members</span>
              </div>
            </TabsTrigger>
            <TabsTrigger value="activity" className="px-2 py-1.5 text-xs">
              <div className="flex items-center justify-center gap-1.5">
                <Activity size={13} />
                <span>Activity</span>
              </div>
            </TabsTrigger>
            <TabsTrigger value="search" className="px-2 py-1.5 text-xs">
              <div className="flex items-center justify-center gap-1.5">
                <Search size={13} />
                <span>Search</span>
              </div>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-hidden">
        <TabsContent value="members" className="h-full flex flex-col">
          <div className="p-3 border-b border-border">
            <div className="relative">
              <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                placeholder="Filter members..."
                className="w-full pl-8 pr-3 py-1.5 bg-accent border-0 rounded-lg text-sm outline-none focus:ring-2 focus:ring-ring"
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-2">
              {mockMembers
                .filter((m) =>
                  m.name.toLowerCase().includes(searchQuery.toLowerCase())
                )
                .map((member) => (
                  <MemberItem key={member.id} member={member} />
                ))}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="activity" className="h-full flex flex-col">
          <div className="p-3 border-b border-border">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Recent Activity
            </h3>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-3">
              {mockActivity.map((item) => (
                <ActivityItem key={item.id} item={item} />
              ))}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="search" className="h-full flex flex-col">
          <div className="p-3 border-b border-border">
            <div className="relative">
              <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                placeholder="Search messages, files, people..."
                className="w-full pl-8 pr-3 py-1.5 bg-accent border-0 rounded-lg text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Search across all channels and DMs
            </p>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-3">
              <div className="text-center py-12 text-muted-foreground">
                <Search size={32} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">Start typing to search</p>
              </div>
            </div>
          </ScrollArea>
        </TabsContent>
      </div>
    </aside>
  );
}

function MemberItem({ member }: { member: Member }) {
  const statusColors = {
    online: "bg-green-500",
    idle: "bg-yellow-500",
    dnd: "bg-red-500",
    offline: "bg-gray-400",
  };

  const getInitials = (name: string) =>
    name
      .split(" ")
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

  return (
    <button
      type="button"
      className={cn(
        "flex items-center gap-3 w-full px-2 py-2 rounded-lg hover:bg-accent transition-colors text-left",
        "group"
      )}
    >
      <div className="relative flex-shrink-0">
        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm font-medium">
          {getInitials(member.name)}
        </div>
        <span
          className={cn(
            "absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-background",
            statusColors[member.status]
          )}
        />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{member.name}</p>
        <p className="text-xs text-muted-foreground capitalize">{member.role}</p>
      </div>
      <button
        type="button"
        className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent opacity-0 group-hover:opacity-100 transition-opacity"
        aria-label={`More options for ${member.name}`}
      >
        <MoreHorizontal size={14} />
      </button>
    </button>
  );
}

function ActivityItem({ item }: { item: typeof mockActivity[0] }) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm">
          <span className="font-medium">{item.actor}</span>{" "}
          <span className="text-muted-foreground">{item.action.toLowerCase()}</span>{" "}
          <span className="font-medium">{item.target}</span>
        </p>
        <p className="text-xs text-muted-foreground">{item.at}</p>
      </div>
    </div>
  );
}