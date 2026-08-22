import { AdminShell } from "../_components/admin-shell";
import "./admin-shell.css";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
