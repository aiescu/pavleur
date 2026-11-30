import { ChevronDown, Power } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui";
import { useMenuItems, useVersion } from "@/hooks";
import appIcon from "../../src-tauri/icons/128x128.png";
import { ScreenShareVisibility } from "./ScreenShareVisibility";

export function WorkspaceNav() {
  const { menu } = useMenuItems();
  const { version } = useVersion();
  return (
    <header className="workspace-header">
      <div className="workspace-topbar" data-tauri-drag-region>
        <Link to="/dashboard" className="workspace-brand" aria-label="Pavleur home">
          <img src={appIcon} alt="" />Pavleur
        </Link>
        <div className="workspace-tools">
          <ScreenShareVisibility />
          {version && <span className="workspace-version" title={version}>Version {version.replace(/\.0\.0$/, "")}</span>}
          <DropdownMenu>
            <DropdownMenuTrigger className="workspace-menu" aria-label="Application menu"><ChevronDown size={18} /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void invoke("exit_app")}><Power /> Quit Pavleur</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <nav aria-label="Workspace" className="workspace-tabs">
        {menu.map(({ href, label, icon: Icon }) => (
          <NavLink key={href} to={href}><Icon aria-hidden="true" />{label}</NavLink>
        ))}
      </nav>
    </header>
  );
}
