import { Route, Routes, Navigate, useLocation } from "react-router-dom";
import Home from "@/pages/Home";
import Join from "@/pages/Join";
import Create from "@/pages/Create";
import Product from "@/pages/Product";
import Pricing from "@/pages/Pricing";
import About from "@/pages/About";
import Contact from "@/pages/Contact";
import FilebaseDemo from "@/pages/FilebaseDemo";
import Login from "@/pages/Login";
import AdminLayout from "@/pages/admin/AdminLayout";
import AdminOverview from "@/pages/admin/AdminOverview";
import AdminMembers from "@/pages/admin/AdminMembers";
import AdminRooms from "@/pages/admin/AdminRooms";
import AdminModeration from "@/pages/admin/AdminModeration";
import AdminSettings from "@/pages/admin/AdminSettings";
import { DashboardLayout } from "@/components/app/DashboardLayout";
import DashboardHome from "@/pages/app/DashboardHome";
import Messages from "@/pages/app/Messages";
import Workspaces from "@/pages/app/Workspaces";
import CreateWorkspace from "@/pages/app/CreateWorkspace";
import WorkspaceView from "@/pages/app/WorkspaceView";
import Discover from "@/pages/app/Discover";
import Meetings from "@/pages/app/Meetings";
import Calendar from "@/pages/app/Calendar";
import Settings from "@/pages/app/Settings";
import Profile from "@/pages/app/Profile";
import { useSession } from "@/lib/session";

function ProtectedRoute({ children, requireAdmin = false }: { children: React.ReactNode; requireAdmin?: boolean }) {
  const session = useSession();
  const location = useLocation();
  
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />;
  
  if (requireAdmin && session.role !== "admin") {
    return <Navigate to="/app" replace />;
  }
  
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<Home />} />
      <Route path="/product" element={<Product />} />
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/join" element={<Join />} />
      <Route path="/create" element={<Create />} />
      <Route path="/filebase" element={<FilebaseDemo />} />
      <Route path="/login" element={<Login />} />

      {/* Admin routes */}
      <Route path="/admin" element={<ProtectedRoute requireAdmin><AdminLayout /></ProtectedRoute>}>
        <Route index element={<ProtectedRoute requireAdmin><AdminOverview /></ProtectedRoute>} />
        <Route path="members" element={<ProtectedRoute requireAdmin><AdminMembers /></ProtectedRoute>} />
        <Route path="rooms" element={<ProtectedRoute requireAdmin><AdminRooms /></ProtectedRoute>} />
        <Route path="moderation" element={<ProtectedRoute requireAdmin><AdminModeration /></ProtectedRoute>} />
        <Route path="settings" element={<ProtectedRoute requireAdmin><AdminSettings /></ProtectedRoute>} />
      </Route>

      {/* App routes (protected) */}
      <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route path="/app" element={<DashboardHome />} />
        <Route path="/app/messages" element={<Messages />} />
        <Route path="/app/messages/:conversationId" element={<Messages />} />
        <Route path="/app/workspaces" element={<Workspaces />} />
        <Route path="/app/workspaces/create" element={<CreateWorkspace />} />
        <Route path="/app/workspaces/:workspaceId" element={<WorkspaceView />} />
        <Route path="/app/discover" element={<Discover />} />
        <Route path="/app/meetings" element={<Meetings />} />
        <Route path="/app/meetings/new" element={<div>New Meeting</div>} />
        <Route path="/app/meetings/instant" element={<div>Instant Meeting</div>} />
        <Route path="/app/meetings/:meetingId" element={<div>Meeting Details</div>} />
        <Route path="/app/calendar" element={<Calendar />} />
        <Route path="/app/settings" element={<Settings />} />
        <Route path="/app/settings/:section" element={<Settings />} />
        <Route path="/app/profile" element={<Profile />} />
      </Route>

      <Route path="*" element={<Home />} />
    </Routes>
  );
}