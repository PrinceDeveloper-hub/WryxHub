import { Link } from "react-router-dom";
import { useState } from "react";
import { Plus, Calendar, Video, Clock, Search, MoreHorizontal, Users, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";

const upcomingMeetings = [
  {
    id: "1",
    title: "Weekly Team Sync",
    description: "Q4 launch scope and open decisions",
    host: "Maya Okafor",
    time: "Today 2:00 PM",
    duration: "30 min",
    type: "scheduled",
    attendees: 8,
    meetingId: "wryx-weekly-sync",
  },
  {
    id: "2",
    title: "Design Critique",
    description: "Console navigation, second pass",
    host: "Lina Sørensen",
    time: "Today 4:00 PM",
    duration: "45 min",
    type: "scheduled",
    attendees: 5,
    meetingId: "wryx-design-critique",
  },
  {
    id: "3",
    title: "Incident Review",
    description: "Queue delay on Tuesday",
    host: "Kenji Mori",
    time: "Tomorrow 10:00 AM",
    duration: "60 min",
    type: "scheduled",
    attendees: 9,
    meetingId: "wryx-incident-review",
  },
  {
    id: "4",
    title: "Launch Room",
    description: "Release day war room",
    host: "Dev Raman",
    time: "2 hours ago",
    duration: "2h 15m",
    type: "ended",
    attendees: 14,
    meetingId: "wryx-launch-room",
  },
];

const instantMeetingOptions = [
  { label: "Start instant meeting", description: "Create a meeting right now", icon: Video },
  { label: "Schedule for later", description: "Plan a meeting for a future time", icon: Calendar },
  { label: "Share meeting link", description: "Copy a link to invite others", icon: Clock },
];

export default function Meetings() {
  const [activeTab, setActiveTab] = useState<"upcoming" | "past">("upcoming");
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Meetings</h1>
          <p className="text-muted-foreground mt-1">Upcoming and past meetings</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/meetings/new">
              <Plus size={16} className="mr-2" />
              Schedule Meeting
            </Link>
          </Button>
          <Button asChild>
            <Link to="/app/meetings/instant">
              <Video size={16} className="mr-2" />
              New Meeting
            </Link>
          </Button>
        </div>
      </div>

      {/* Quick actions for instant meetings */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {instantMeetingOptions.map((opt) => (
          <Button
            key={opt.label}
            variant="outline"
            className="h-24 flex-col items-start gap-2 text-left"
            asChild
          >
            <Link to={`/app/meetings/${opt.label === "Start instant meeting" ? "instant" : opt.label === "Schedule for later" ? "new" : "share"}`}>
              <opt.icon size={24} className="text-primary" />
              <span className="font-medium">{opt.label}</span>
              <span className="text-sm text-muted-foreground">{opt.description}</span>
            </Link>
          </Button>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-4 border-b border-border">
        <button
          onClick={() => setActiveTab("upcoming")}
          className={cn(
            "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
            activeTab === "upcoming"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Clock size={16} className="inline mr-1" />
          Upcoming ({upcomingMeetings.filter(m => m.type === "scheduled").length})
        </button>
        <button
          onClick={() => setActiveTab("past")}
          className={cn(
            "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
            activeTab === "past"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Clock size={16} className="inline mr-1" />
          Past ({upcomingMeetings.filter(m => m.type === "ended").length})
        </button>
      </div>

      {/* Search */}
      <div className="max-w-xl">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search meetings..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Meeting list */}
      <ScrollArea className="flex-1">
        <div className="space-y-3">
          {(activeTab === "upcoming"
            ? upcomingMeetings.filter(m => m.type === "scheduled")
            : upcomingMeetings.filter(m => m.type === "ended")
          )
            .filter((m) =>
              m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
              m.description.toLowerCase().includes(searchQuery.toLowerCase())
            )
            .map((meeting) => (
              <MeetingCard key={meeting.id} meeting={meeting} />
            ))}

          {(activeTab === "upcoming"
            ? upcomingMeetings.filter(m => m.type === "scheduled")
            : upcomingMeetings.filter(m => m.type === "ended")
          ).length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <Calendar size={48} className="mx-auto mb-3 opacity-30" />
              <p className="text-lg">No {activeTab === "upcoming" ? "upcoming" : "past"} meetings</p>
              <p className="text-sm mt-1">
                {activeTab === "upcoming" ? "Schedule a meeting to get started" : "Your past meetings will appear here"}
              </p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function MeetingCard({ meeting }: { meeting: typeof upcomingMeetings[0] }) {
  const isEnded = meeting.type === "ended";

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-medium">{meeting.title}</h3>
              <span className={cn(
                "px-2 py-0.5 text-xs rounded-full",
                isEnded ? "bg-gray-500/10 text-gray-500" : "bg-blue-500/10 text-blue-500"
              )}>
                {isEnded ? "Ended" : "Scheduled"}
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-1 line-clamp-1">{meeting.description}</p>
            <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground flex-wrap">
              <span className="flex items-center gap-1">
                <Calendar size={14} />
                {meeting.time}
              </span>
              <span className="flex items-center gap-1">
                <Clock size={14} />
                {meeting.duration}
              </span>
              <span className="flex items-center gap-1">
                <Users size={14} />
                {meeting.attendees} attendees
              </span>
              <span className="flex items-center gap-1">
                <User size={14} />
                Host: {meeting.host}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button variant="outline" size="sm" asChild>
              <Link to={`/app/meetings/${meeting.id}`}>
                {isEnded ? "View Details" : "Join"}
              </Link>
            </Button>
            <Button variant="ghost" size="icon"><MoreHorizontal size={18} /></Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}