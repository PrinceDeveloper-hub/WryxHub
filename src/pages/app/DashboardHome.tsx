import React from "react";
import { Link } from "react-router-dom";
import {
  MessageSquare,
  Users,
  Calendar,
  Plus,
  Mic,
  Clock,
  CheckCircle,
} from "lucide-react";
import { useLocalAuth } from "@/components/LocalAuthProvider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const recentConversations = [
  { id: "1", name: "Dev Raman", lastMessage: "Hey, ready for the sync?", time: "2m ago", unread: 2, type: "dm", avatar: "DR" },
  { id: "2", name: "Lina Sørensen", lastMessage: "Design review at 3pm", time: "15m ago", unread: 0, type: "dm", avatar: "LS" },
  { id: "3", name: "Kenji Mori", lastMessage: "Incident review scheduled", time: "1h ago", unread: 1, type: "dm", avatar: "KM" },
];

const activeRooms = [
  { id: "r1", name: "Weekly sync", type: "Room", people: 8, topic: "Q4 launch scope", state: "Live" },
  { id: "r2", name: "Design critique", type: "Room", people: 5, topic: "Console navigation", state: "Live" },
  { id: "r3", name: "Launch room", type: "Party", people: 14, topic: "Release day war room", state: "Live" },
];

const upcomingMeetings = [
  { id: "m1", title: "Incident review", time: "Today 3:00 PM", duration: "30 min", type: "scheduled" },
  { id: "m2", title: "Swag brainstorm", time: "Tomorrow 10:00 AM", duration: "45 min", type: "scheduled" },
  { id: "m3", title: "Board prep", time: "Yesterday 2:00 PM", duration: "60 min", type: "ended" },
];

const workspaceActivity = [
  { actor: "Dev Raman", action: "Opened party", target: "Launch room", at: "2h ago" },
  { actor: "Kenji Mori", action: "Scheduled room", target: "Incident review", at: "4h ago" },
  { actor: "Maya Okafor", action: "Invited member", target: "ana@wryxhub.com", at: "2d ago" },
];

export default function DashboardHome() {
  const { user } = useLocalAuth();

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Welcome header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Welcome back, {user?.name?.split(" ")[0] ?? "there"}!</h1>
          <p className="text-muted-foreground mt-1">Here's what's happening in your workspace today.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/meetings/new">
              <Plus size={16} className="mr-2" />
              New Meeting
            </Link>
          </Button>
          <Button asChild>
            <Link to="/app/workspaces/create">
              <Plus size={16} className="mr-2" />
              Create Workspace
            </Link>
          </Button>
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="Active Rooms"
          value={activeRooms.length}
          icon={<Mic size={24} />}
          color="bg-blue-500/10 text-blue-500"
        />
        <StatCard
          title="Unread Messages"
          value={recentConversations.reduce((sum, c) => sum + c.unread, 0)}
          icon={<MessageSquare size={24} />}
          color="bg-green-500/10 text-green-500"
        />
        <StatCard
          title="Upcoming Meetings"
          value={upcomingMeetings.filter(m => m.type === "scheduled").length}
          icon={<Calendar size={24} />}
          color="bg-purple-500/10 text-purple-500"
        />
        <StatCard
          title="Online Members"
          value={12}
          icon={<Users size={24} />}
          color="bg-orange-500/10 text-orange-500"
        />
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Recent conversations & Active rooms */}
        <div className="lg:col-span-2 space-y-6">
          {/* Recent conversations */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <MessageSquare size={18} />
                Recent Conversations
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/app/messages">View all</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {recentConversations.map((conv) => (
                  <Link
                    key={conv.id}
                    to={`/app/messages/${conv.id}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors"
                  >
                    <div className="relative flex-shrink-0">
                      <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm font-medium">
                        {conv.avatar}
                      </div>
                      {conv.unread > 0 && (
                        <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center">
                          {conv.unread > 9 ? "9+" : conv.unread}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="font-medium truncate">{conv.name}</p>
                        <p className="text-xs text-muted-foreground">{conv.time}</p>
                      </div>
                      <p className="text-sm text-muted-foreground truncate">{conv.lastMessage}</p>
                    </div>
                  </Link>
                ))}
                <Link
                  to="/app/messages"
                  className="flex items-center justify-center gap-2 px-4 py-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
                >
                  <Clock size={16} />
                  <span>View all conversations</span>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Active voice rooms */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Mic size={18} />
                Active Voice Rooms
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/app/workspaces">View all</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {activeRooms.map((room) => (
                  <Link
                    key={room.id}
                    to={`/app/voice/${room.id}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center flex-shrink-0">
                      {room.type === "Party" ? (
                        <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-green-500">
                          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                      ) : (
                        <Mic width={20} height={20} className="text-green-500" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium truncate">{room.name}</p>
                        <span className={cn(
                          "px-1.5 py-0.5 text-xs rounded-full",
                          room.state === "Live" && "bg-green-500/10 text-green-500",
                          room.state === "Scheduled" && "bg-yellow-500/10 text-yellow-500",
                          room.state === "Ended" && "bg-gray-500/10 text-gray-500"
                        )}>
                          {room.state}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <span>{room.people} people</span>
                        <span>·</span>
                        <span>{room.topic}</span>
                      </div>
                    </div>
                  </Link>
                ))}
                <Link
                  to="/app/workspaces"
                  className="flex items-center justify-center gap-2 px-4 py-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
                >
                  <Plus size={16} />
                  <span>Join or create a room</span>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Upcoming meetings & Activity */}
        <div className="space-y-6">
          {/* Upcoming meetings */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Calendar size={18} />
                Upcoming Meetings
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/app/meetings">View all</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {upcomingMeetings.map((meeting) => (
                  <Link
                    key={meeting.id}
                    to={`/app/meetings/${meeting.id}`}
                    className="flex items-start gap-3 px-4 py-3 hover:bg-accent/50 transition-colors"
                  >
                    <div className={cn(
                      "w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0",
                      meeting.type === "scheduled" && "bg-blue-500/10 text-blue-500",
                      meeting.type === "ended" && "bg-gray-500/10 text-gray-500"
                    )}>
                      {meeting.type === "scheduled" ? (
                        <Calendar size={20} />
                      ) : (
                        <CheckCircle size={20} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{meeting.title}</p>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                        <span>{meeting.time}</span>
                        <span>·</span>
                        <span>{meeting.duration}</span>
                      </div>
                    </div>
                  </Link>
                ))}
                <Link
                  to="/app/meetings/new"
                  className="flex items-center justify-center gap-2 px-4 py-3 text-sm text-primary hover:bg-primary/10 transition-colors"
                >
                  <Plus size={16} />
                  <span>Schedule meeting</span>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Workspace activity */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock size={18} />
                Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {workspaceActivity.map((activity) => (
                  <div key={activity.actor + activity.at} className="px-4 py-3">
                    <p className="text-sm">
                      <span className="font-medium">{activity.actor}</span>{" "}
                      <span className="text-muted-foreground">{activity.action.toLowerCase()}</span>{" "}
                      <span className="font-medium">{activity.target}</span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">{activity.at}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, color }: { title: string; value: number; icon: React.ReactNode; color: string }) {
  const renderIcon = () => {
    if (React.isValidElement(icon)) {
      return React.cloneElement(icon as React.ReactElement<any>, { width: 24, height: 24 });
    }
    return icon;
  };

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
          </div>
          <div className={cn("w-12 h-12 rounded-lg flex items-center justify-center", color)}>
            {renderIcon()}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}