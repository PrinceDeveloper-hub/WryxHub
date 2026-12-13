import { Outlet, Navigate, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { ChannelSidebar } from "./ChannelSidebar";
import { RightPanel } from "./RightPanel";
import { BottomBar } from "./BottomBar";
import { MobileNav } from "./MobileNav";
import { useLocalAuth } from "@/components/LocalAuthProvider";
import { useTheme } from "@/lib/theme";

export function DashboardLayout() {
  const { isLoaded, isSignedIn } = useLocalAuth();
  const theme = useTheme();
  const location = useLocation();

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    // Never render an empty page: send the visitor back to the real sign-in.
    return <Navigate to="/login" replace />;
  }

  const isMobile = typeof window !== "undefined" && window.innerWidth < 1024;
  const isAdmin = location.pathname.startsWith("/admin");
  const isMessages = location.pathname.startsWith("/app/messages");
  const showChannelSidebar = !isMobile && !isAdmin && !isMessages;

  return (
    <div className={`min-h-screen bg-background ${theme === "dark" ? "dark" : ""}`} data-theme={theme}>
      {/* Mobile bottom nav */}
      <MobileNav />

      <div className="flex h-screen overflow-hidden">
        {/* Desktop Sidebar - hidden on mobile */}
        {!isMobile && !isAdmin && <Sidebar />}

        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Desktop Channel Sidebar - hidden on mobile and in the chat inbox */}
          {showChannelSidebar && <ChannelSidebar />}

          {/* Main Content */}
          <main className="flex-1 flex flex-col overflow-hidden min-w-0">
            <Outlet />
          </main>

          {/* Right Panel - hidden on mobile and in the chat inbox */}
          {!isMobile && !isAdmin && !isMessages && <RightPanel />}
        </div>

        {/* Bottom Bar - hidden on mobile (uses MobileNav instead) */}
        {!isMobile && !isAdmin && !isMessages && <BottomBar />}
      </div>
    </div>
  );
}