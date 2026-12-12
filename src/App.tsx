import { Route, Routes } from "react-router-dom";
import Home from "@/pages/Home";
import Join from "@/pages/Join";
import Create from "@/pages/Create";
import Product from "@/pages/Product";
import Pricing from "@/pages/Pricing";
import About from "@/pages/About";
import Contact from "@/pages/Contact";
import FilebaseDemo from "@/pages/FilebaseDemo";
import AdminLayout from "@/pages/admin/AdminLayout";
import AdminOverview from "@/pages/admin/AdminOverview";
import AdminMembers from "@/pages/admin/AdminMembers";
import AdminRooms from "@/pages/admin/AdminRooms";
import AdminModeration from "@/pages/admin/AdminModeration";
import AdminSettings from "@/pages/admin/AdminSettings";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/product" element={<Product />} />
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/join" element={<Join />} />
      <Route path="/create" element={<Create />} />
      <Route path="/filebase" element={<FilebaseDemo />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminOverview />} />
        <Route path="members" element={<AdminMembers />} />
        <Route path="rooms" element={<AdminRooms />} />
        <Route path="moderation" element={<AdminModeration />} />
        <Route path="settings" element={<AdminSettings />} />
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
