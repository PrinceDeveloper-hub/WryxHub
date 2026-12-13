import { MessageSquare } from "lucide-react";
import { useParams } from "react-router-dom";
import { ChatInbox } from "@/components/chat/ChatInbox";
import { ChatView } from "@/components/chat/ChatView";
import { cn } from "@/lib/utils";

export default function Messages() {
  const { conversationId } = useParams<{ conversationId: string }>();

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-background">
      <aside
        className={cn(
          "w-full flex-col border-r border-border lg:flex lg:w-80 xl:w-96",
          conversationId ? "hidden" : "flex",
        )}
      >
        <ChatInbox />
      </aside>

      <section
        className={cn(
          "min-w-0 flex-1 flex-col lg:flex",
          conversationId ? "flex" : "hidden",
        )}
      >
        {conversationId ? (
          <ChatView key={conversationId} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent">
              <MessageSquare size={26} className="text-muted-foreground" />
            </div>
            <div>
              <p className="font-medium">Select a conversation</p>
              <p className="text-sm text-muted-foreground">
                Choose a chat on the left to open it, or start a new one.
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
