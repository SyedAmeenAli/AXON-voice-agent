import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { MobileNavProvider } from "./MobileNavContext";
import styles from "./AppShell.module.css";

export function AppShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <MobileNavProvider>
      <div className={styles.shell}>
        <Sidebar />
        <div className={styles.main}>
          <Topbar title={title} />
          <main className={styles.content}>{children}</main>
        </div>
      </div>
    </MobileNavProvider>
  );
}
