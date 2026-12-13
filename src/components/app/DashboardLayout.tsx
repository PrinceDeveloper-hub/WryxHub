import { Outlet, Navigate, useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Sidebar } from "./Sidebar";
import { RightPanel } from "./RightPanel";
import { BottomBar } from "./BottomBar";
import { MobileNav } from "./MobileNav";
import { useLocalAuth } from "@/components/LocalAuthProvider";

export function DashboardLayout() {
  const { isLoaded, isSignedIn } = useLocalAuth();
  const location = useLocation();
  const reduce = useReducedMotion();
  const isMessages = location.pathname.startsWith("/app/messages");

  if (!isLoaded) {
    return (
      <div className="app-shell flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-11 w-11 animate-spin rounded-full border-2 border-[#3f7cff]/30 border-t-[#3f7cff]" />
          <p className="text-sm text-[#8ea2c4]">Loading your workspace...</p>
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    // Never render an empty page: send the visitor back to the real sign-in.
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="app-shell flex h-screen flex-col overflow-hidden">
      <div className="app-ambient" aria-hidden="true" />

      <div className="relative z-10 flex min-h-0 flex-1">
        <Sidebar />

        <div className="flex min-w-0 flex-1">
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <motion.div
              key={location.pathname}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 0.7, 0.2, 1] }}
              className="flex h-full min-h-0 flex-col pb-16 lg:pb-0"
            >
              <Outlet />
            </motion.div>
          </main>

          {!isMessages && <RightPanel />}
        </div>
      </div>

      <div className="relative z-10">
        <BottomBar />
      </div>

      <MobileNav />
    </div>
  );
}
