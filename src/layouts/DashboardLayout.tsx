import { Outlet } from "react-router-dom";
import { ErrorBoundary } from "react-error-boundary";
import { WorkspaceNav } from "@/components/WorkspaceNav";
import { ErrorLayout } from "./ErrorLayout";

export const DashboardLayout = () => (
  <ErrorBoundary fallbackRender={() => <ErrorLayout />} resetKeys={["dashboard-error"]}>
    <div className="workspace-shell">
      <WorkspaceNav />
      <main className="workspace-main"><Outlet /></main>
    </div>
  </ErrorBoundary>
);
