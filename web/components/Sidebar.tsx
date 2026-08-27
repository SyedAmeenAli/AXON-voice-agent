"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./Sidebar.module.css";
import { IconBot, IconChevronLeft, IconDashboard, IconFlask, IconPhone, IconSettings } from "./Icons";
import { useMobileNav } from "./MobileNavContext";

const NAV = [
  { href: "/", label: "Dashboard", icon: IconDashboard },
  { href: "/voice-lab", label: "Voice Test Lab", icon: IconFlask },
  { href: "/calls", label: "Calls", icon: IconPhone },
  { href: "/agents", label: "Agents", icon: IconBot },
  { href: "/settings", label: "Settings", icon: IconSettings },
];

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const { open: mobileOpen, close: closeMobile } = useMobileNav();

  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const [indicatorStyle, setIndicatorStyle] = useState<{ top: number; height: number } | null>(null);

  const activeHref = NAV.find(({ href }) => (href === "/" ? pathname === "/" : pathname?.startsWith(href)))?.href ?? "/";

  useLayoutEffect(() => {
    const el = itemRefs.current[activeHref];
    const list = listRef.current;
    if (!el || !list) return;
    const listRect = list.getBoundingClientRect();
    const itemRect = el.getBoundingClientRect();
    setIndicatorStyle({ top: itemRect.top - listRect.top, height: itemRect.height });
  }, [activeHref, collapsed]);

  // Re-measure on viewport resize (e.g. rotating device, collapse animation settling).
  useEffect(() => {
    const onResize = () => {
      const el = itemRefs.current[activeHref];
      const list = listRef.current;
      if (!el || !list) return;
      const listRect = list.getBoundingClientRect();
      const itemRect = el.getBoundingClientRect();
      setIndicatorStyle({ top: itemRect.top - listRect.top, height: itemRect.height });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeHref]);

  return (
    <>
      {mobileOpen && <div className={styles.scrim} onClick={closeMobile} aria-hidden />}
      <nav
        className={[styles.sidebar, collapsed ? styles.collapsed : "", mobileOpen ? styles.mobileOpen : ""].join(" ")}
        aria-label="Primary"
      >
        <div className={styles.brand}>
          <span className={styles.brandMark}>AX</span>
          <span className={styles.brandName}>AlterX</span>
        </div>

        <ul className={styles.list} ref={listRef}>
          {indicatorStyle && (
            <span
              className={styles.slidingIndicator}
              style={{ top: indicatorStyle.top, height: indicatorStyle.height }}
              aria-hidden
            />
          )}
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === activeHref;
            return (
              <li key={href} ref={(el) => { itemRefs.current[href] = el; }}>
                <Link
                  href={href}
                  className={[styles.link, active ? styles.active : ""].join(" ")}
                  onClick={closeMobile}
                  data-tooltip={label}
                >
                  <Icon width={18} height={18} className={styles.icon} />
                  <span className={styles.label}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <button
          className={styles.collapseBtn}
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <IconChevronLeft width={16} height={16} className={styles.collapseIcon} />
          <span className={styles.label}>Collapse</span>
        </button>
      </nav>
    </>
  );
}
