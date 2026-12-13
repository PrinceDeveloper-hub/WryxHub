// @ts-ignore
import React, { useState } from "react";
// @ts-ignore
import { useParams } from "react-router-dom";
// @ts-ignore
import { Hash, Mic, Megaphone, Search, Settings, MoreHorizontal } from "lucide-react";
// @ts-ignore
import { cn } from "@/lib/utils";
// @ts-ignore
import { Button } from "@/components/ui/button";
// @ts-ignore
import { ScrollArea } from "@/components/ui/scroll-area";
// @ts-ignore
import { Card, CardContent } from "@/components/ui/card";

const mockChannels = [
  { id: "ch1", name: "general", type: "text", category: "GENERAL", unread: 3, active: true },
  { id: "ch2", name: "random", type: "text", category: "GENERAL", unread: 0 },
  { id: "ch3", name: "announcements", type: "announcement", category: "GENERAL", unread: 1 },
  { id: "ch4", name: "General Voice", type: "voice", category: "VOICE CHANNELS", unread: 0 },
  { id: "ch5", name: "Music Room", type: "voice", category: "VOICE CHANNELS", unread: 0 },
  { id: "ch6", name: "frontend", type: "text", category: "PROJECTS", unread: 2 },
  { id: "ch7", name: "backend", type: "text", category: "PROJECTS", unread: 0 },
  { id: "ch8", name: "design", type: "text", category: "PROJECTS", unread: 0, isPrivate: true },
];

const mockMessages = [
  { id: "1", sender: "Maya Okafor", content: "Welcome to the general channel! This is where we discuss all things WryxHub.", time: "9:00 AM", own: false, avatar: "MO" },
  { id: "2", sender: "Dev Raman", content: "Thanks for setting this up. Looking forward to collaborating!", time: "9:15 AM", own: false, avatar: "DR" },
  { id: "3", sender: "You", content: "Excited to be here! 🎉", time: "9:20 AM", own: true },
  { id: "4", sender: "Lina Sørensen", content: "Don't forget the design review at 3pm today.", time: "10:30 AM", own: false, avatar: "LS" },
];

export default function WorkspaceView() {
  const { workspaceId } = useParams();
  const [activeChannelId] = useState("ch1");
  const [message, setMessage] = useState("");
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  const activeChannel = mockChannels.find(c => c.id === activeChannelId);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [message, activeChannelId]);

  // workspaceId is available via useParams for future use
  void workspaceId;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* This page uses the DashboardLayout which provides sidebar, etc. */}
      {/* The channel content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Channel header */}
        <header className="flex items-center justify-between h-16 px-4 border-b border-border">
          <div className="flex items-center gap-3">
            {activeChannel && (
              <>
                <div className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0",
                  activeChannel.type === "voice" && "bg-green-500/10 text-green-500",
                  activeChannel.type === "announcement" && "bg-yellow-500/10 text-yellow-500",
                  activeChannel.type === "text" && "bg-primary/10 text-primary"
                )}>
                  {activeChannel.type === "voice" ? <Mic size={18} /> : activeChannel.type === "announcement" ? <Megaphone size={18} /> : <Hash size={18} />}
                </div>
                <div>
                  <p className="font-medium">#{activeChannel?.name}</p>
                  <p className="text-xs text-muted-foreground">{activeChannel?.category}</p>
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon"><Search size={18} /></Button>
            <Button variant="ghost" size="icon"><Settings size={18} /></Button>
            <Button variant="ghost" size="icon"><MoreHorizontal size={18} /></Button>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-hidden">
          <ScrollArea className="h-full p-4 space-y-4">
            {mockMessages.map((msg) => (
              <MessageItem key={msg.id} message={msg} />
            ))}
            <div ref={messagesEndRef} />
          </ScrollArea>
        </div>

        {/* Message input */}
        <div className="p-4 border-t border-border">
          <div className="flex items-end gap-2">
            <Button variant="outline" size="icon" className="h-10">
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </Button>
            <div className="flex-1 relative">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={`Message #${activeChannel?.name}`}
                className="w-full min-h-[44px] max-h-40 px-4 py-2 pr-12 bg-accent border-0 rounded-xl text-sm resize-none outline-none focus:ring-2 focus:ring-ring"
                rows={1}
              />
            </div>
            <Button variant="outline" size="icon" className="h-10">
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </Button>
            <Button
              disabled={!message.trim()}
              className="h-10"
              onClick={() => { setMessage(""); }}
            >
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageItem({ message }: { message: typeof mockMessages[0] }) {
  return (
    <div className={cn("flex gap-2", message.own && "flex-row-reverse")}>
      {!message.own && (
        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-medium flex-shrink-0">
          {message.avatar}
        </div>
      )}
      <div className={cn("flex flex-col max-w-[70%]", message.own && "items-end")}>
        {!message.own && <p className="text-xs text-muted-foreground ml-1 mb-1">{message.sender}</p>}
        <div className={cn(
          "px-4 py-2 rounded-2xl text-sm",
          message.own
            ? "bg-primary text-primary-foreground rounded-tr-sm"
            : "bg-accent rounded-tl-sm"
        )}>
          {message.content}
        </div>
        <p className={cn("text-xs text-muted-foreground mt-1 px-1", message.own ? "mr-1" : "ml-1")}>
          {message.time}
        </p>
      </div>
      {message.own && (
        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-medium flex-shrink-0">
          Y
        </div>
      )}
    </div>
  );
}