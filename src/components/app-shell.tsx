"use client";

import Link from "next/link";
import { BrandMark } from "./career-visuals";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type PointerEvent, type ReactNode } from "react";
import { features, featureGroups, type FeatureIcon } from "@/lib/features";
import { AppIcon, InlineIcon, type IconName } from "./app-icons";
import { CommandPalette, type PaletteItem } from "./command-palette";
import { Guide, openGuide, useGuideHidden } from "./guide";
import { forgetRobotChat } from "./robot-chat-store";
import { canLeavePage } from "./unsaved-profile-guard";
import { ThemeToggle } from "./theme-toggle";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { toggleTheme } from "@/lib/theme";

/** The admin pages, shown in the menu only to admins (the pages themselves check the role on the server). */
const ADMIN_LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: "Dashboard", icon: "overview" },
  { href: "/admin/claims", label: "Review proof", icon: "checks" },
  { href: "/admin/skill-checks", label: "Skill checks studio", icon: "spark" },
  { href: "/admin/interviews", label: "Project interviews", icon: "projects" },
  { href: "/admin/workshops", label: "Workshops & certificates", icon: "workshops" },
  { href: "/admin/jobs", label: "Jobs", icon: "jobs" },
  { href: "/admin/sources", label: "Job sources", icon: "share" },
  { href: "/admin/careers", label: "Careers & skills", icon: "compass" },
  { href: "/admin/statistics", label: "Statistics", icon: "outcomes" },
  { href: "/admin/log", label: "Action log", icon: "clock" }
];
// Whether the signed-in person is an admin. Remembered for this tab (so the admin menu shows at once on the next
// page) and confirmed by the server on every page (sign-in cookies are HttpOnly, so the server answers; admin
// pages also check the role again themselves).
const ADMIN_KEY = "careerforge-admin";
const ADMIN_EVENT = "careerforge-admin";
const readAdmin = () => { try { return sessionStorage.getItem(ADMIN_KEY) === "1"; } catch { return false; } };
const subscribeAdmin = (callback: () => void) => { window.addEventListener(ADMIN_EVENT, callback); return () => window.removeEventListener(ADMIN_EVENT, callback); };
function rememberAdmin(value: boolean | null) {
  try { if (value === null) sessionStorage.removeItem(ADMIN_KEY); else sessionStorage.setItem(ADMIN_KEY, value ? "1" : "0"); } catch { /* no storage */ }
  window.dispatchEvent(new Event(ADMIN_EVENT));
}
function useIsAdmin(signedIn: boolean) {
  const admin = useSyncExternalStore(subscribeAdmin, readAdmin, () => false);
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    fetch("/api/v1/admin/me", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(body => {
      if (!cancelled && body) rememberAdmin(body.admin === true);
    }, () => {});
    return () => { cancelled = true; };
  }, [signedIn]);
  return signedIn && admin;
}
async function signOut() {
  if (!canLeavePage()) return;
  rememberAdmin(null);
  forgetRobotChat();
  await fetch("/api/v1/auth/logout", { method: "POST" }).catch(() => null);
  // A full page load, so nothing from this session stays in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}

// The icon set lives in app-icons.tsx; re-exported so existing imports from "./app-shell" keep working.
export { AppIcon, type IconName } from "./app-icons";

const preferenceKey = "careerforge-sidebar-collapsed";
const motionKey = "careerforge-motion";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("careerforge-sidebar", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("careerforge-sidebar", callback); };
}
function snapshot() { try { return localStorage.getItem(preferenceKey) === "true"; } catch { return false; } }
const subscribeNever = () => () => {};
const readMac = () => /Mac|iPhone|iPad/i.test(navigator.platform);

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}
function toggleMotion() {
  try { localStorage.setItem(motionKey, localStorage.getItem(motionKey) === "off" ? "on" : "off"); window.dispatchEvent(new Event(motionKey)); } catch { /* storage unavailable: nothing to toggle */ }
}

function NavIcon({ name }: { name: IconName }) {
  return <span className="app-nav-icon" aria-hidden="true"><AppIcon name={name} /></span>;
}

/** Who is signed in, and what belongs to the account: the only place in the shell that says it. */
function AccountMenu({ privateAccount, displayName, initials, admin, onNavigate, tipProps }: { privateAccount: boolean; displayName: string; initials: string; admin: boolean; onNavigate: () => void; tipProps: object }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const guideHidden = useGuideHidden();
  // In the phone drawer (a dialog) the menu has to open inside it: everything else is behind it.
  const [drawer, setDrawer] = useState<Element | null>(null);
  if (!privateAccount) return <Link className="app-sidebar-account" href="/login" onClick={onNavigate} {...tipProps}><span className="avatar"><AppIcon name="account" /></span><span className="app-account-label"><strong>Sign in</strong><small>Save jobs and your profile</small></span><AppIcon name="arrow" /></Link>;
  return <DropdownMenu onOpenChange={open => { if (open) setDrawer(trigger.current?.closest("dialog") ?? null); }}>
    <DropdownMenuTrigger ref={trigger} className="app-sidebar-account" aria-label={`Account menu, ${displayName}`} {...tipProps}><span className="avatar" aria-hidden="true">{initials || <AppIcon name="account" />}</span><span className="app-account-label"><strong>{displayName}</strong></span><AppIcon name="chevron" /></DropdownMenuTrigger>
    <DropdownMenuContent side="top" align="start" container={drawer ?? undefined}>
      {!admin && <><DropdownMenuItem asChild><Link href="/account" onClick={onNavigate}><AppIcon name="profile" />My profile</Link></DropdownMenuItem>
      <DropdownMenuItem asChild><Link href="/account/verification" onClick={onNavigate}><AppIcon name="shield" />Verify my profile</Link></DropdownMenuItem>
      <DropdownMenuItem onSelect={() => { onNavigate(); openGuide(); }}><AppIcon name="compass" />{guideHidden ? "Show the guide" : "Open the guide"}</DropdownMenuItem></>}
      <DropdownMenuItem onSelect={toggleTheme}><AppIcon name="spark" />Switch dark and light</DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => void signOut()}><AppIcon name="return" />Sign out</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

type NavItem = { id: string; href: string; label: string; icon: FeatureIcon; group: string; status?: string; keywords?: string };
const isPlanned = (item: NavItem) => item.status === "Planned" || item.status === "Stretch";
type Tip = { label: string; y: number };

function isActivePath(pathname: string, href: string) {
  // Proof has its own line in the menu, although its pages belong to the profile.
  const proof = pathname === "/account/verification" || pathname === "/account/projects";
  if (href === "/account/verification" || (href === "/account" && proof)) return proof && href !== "/account";
  return pathname === href
    || (["/account", "/applications"].includes(href) && pathname.startsWith(`${href}/`))
    // Project ideas is its own tab inside the learning area.
    || (href === "/learning-roadmap" && pathname.startsWith("/learning-roadmap/") && pathname !== "/learning-roadmap/projects")
    || (href === "/documents" && (pathname.startsWith("/documents/") || pathname.startsWith("/cv/") || pathname.startsWith("/portfolio/")));
}

/**
 * The sidebar contents. One instance renders in the desktop sidebar and one in the mobile drawer.
 * A glowing indicator (.nav-lens) glides to whichever tab is current when the route changes.
 */
function SidebarNav({ mobile, pathname, items, privateAccount, applicationCount, displayName, initials, collapsed, onNavigate, onTip, admin = false, unknown = false }: {
  mobile: boolean; pathname: string; items: NavItem[]; privateAccount: boolean; applicationCount: number; displayName: string; initials: string; admin?: boolean; /** Not known yet whether somebody is signed in. */ unknown?: boolean;
  collapsed: boolean; onNavigate: () => void; onTip?: (tip: Tip | null) => void;
}) {
  const nav = useRef<HTMLElement>(null);
  const showTips = !mobile && collapsed && !!onTip;
  const soon = items.filter(isPlanned);
  const soonActive = soon.some(item => isActivePath(pathname, item.href));
  // The fold starts open only when one of its pages is the current page.
  const [soonOpen, setSoonOpen] = useState(soonActive);
  const soonList = useRef<HTMLDivElement>(null);
  // When someone opens "Coming soon", glide the list into view inside the sidebar.
  const toggleSoon = () => setSoonOpen(open => {
    if (!open) requestAnimationFrame(() => soonList.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
    return !open;
  });

  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const place = () => {
      const node = el.querySelector<HTMLElement>(".app-nav-item.selected");
      if (!node || node.offsetParent === null) { el.style.setProperty("--lens-o", "0"); return; }
      el.style.setProperty("--lens-y", `${node.offsetTop}px`);
      el.style.setProperty("--lens-h", `${node.offsetHeight}px`);
      el.style.setProperty("--lens-o", "1");
    };
    place();
    const current = el.querySelector<HTMLElement>(".app-nav-item.selected");
    if (current && (current.offsetTop < el.scrollTop || current.offsetTop + current.offsetHeight > el.scrollTop + el.clientHeight - 40)) el.scrollTop = current.offsetTop - el.clientHeight / 2;
    // Enable the glide only after the first placement, so the indicator doesn't fly in on page load.
    const frame = requestAnimationFrame(() => { el.dataset.ready = "true"; });
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [pathname, collapsed]);

  const tipProps = (label: string) => showTips ? {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse") return;
      const box = event.currentTarget.getBoundingClientRect();
      onTip?.({ label, y: box.top + box.height / 2 });
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.matches(":focus-visible")) return;
      const box = event.currentTarget.getBoundingClientRect();
      onTip?.({ label, y: box.top + box.height / 2 });
    },
    onPointerLeave: () => onTip?.(null),
    onBlur: () => onTip?.(null)
  } : {};
  const nativeTitle = (text: string) => (showTips ? undefined : text);

  return <>
    <div className="app-sidebar-brand"><Link href="/" className="brand" aria-label="CareerForge home" onClick={onNavigate}><BrandMark /><span className="app-brand-name">CareerForge<span>.</span></span></Link>{mobile && <button className="shell-icon-button" aria-label="Close navigation" onClick={onNavigate}><AppIcon name="close" /></button>}</div>
    <nav aria-label="Main navigation" id={mobile ? "mobile-navigation" : "desktop-navigation"} ref={nav}>
      <span className="nav-lens" aria-hidden="true" />
      {!admin && <Link href="/features" aria-label="All features" title={nativeTitle("All features")} aria-current={pathname === "/features" ? "page" : undefined} className={`app-nav-item feature-directory-link ${pathname === "/features" ? "selected" : ""}`} onClick={onNavigate} {...tipProps("All features")}><NavIcon name="features" /><span className="app-nav-label">All features</span><span className="app-nav-label feature-directory-arrow" aria-hidden="true"><InlineIcon name="upRight" /></span></Link>}
      {!admin && featureGroups.map(group => {
        // Unfinished tools live in the "Coming soon" fold below, so every group shows only what works today.
        const ready = items.filter(item => item.group === group && !isPlanned(item));
        if (!ready.length) return null;
        return <div className="app-nav-group" key={group}><p className="app-nav-heading">{group}</p>{ready.map(item => <Link key={item.href} href={item.href} aria-label={item.label} aria-current={isActivePath(pathname, item.href) ? "page" : undefined} title={nativeTitle(item.label)} className={`app-nav-item ${isActivePath(pathname, item.href) ? "selected" : ""}`} onClick={onNavigate} {...tipProps(item.label)}><NavIcon name={item.icon} /><span className="app-nav-label">{item.label}</span>{item.href === "/applications" && applicationCount > 0 && <span className="app-nav-count">{applicationCount}</span>}</Link>)}</div>;
      })}
      {admin && <div className="app-nav-group app-nav-admin"><p className="app-nav-heading">Admin</p>{ADMIN_LINKS.map(item => <Link key={item.href} href={item.href} aria-label={item.label}
        aria-current={(pathname === item.href || item.href !== "/admin" && pathname.startsWith(`${item.href}/`)) ? "page" : undefined} title={nativeTitle(item.label)} className={`app-nav-item ${(pathname === item.href || item.href !== "/admin" && pathname.startsWith(`${item.href}/`)) ? "selected" : ""}`} onClick={onNavigate}>
        <NavIcon name={item.icon} /><span className="app-nav-label">{item.label}</span></Link>)}
        <button type="button" className="app-nav-item app-nav-signout" onClick={() => void signOut()} aria-label="Sign out" title={nativeTitle("Sign out")}><NavIcon name="return" /><span className="app-nav-label">Sign out</span></button></div>}
      {!admin && soon.length > 0 && <div className={`app-nav-soon ${soonOpen ? "is-open" : ""}`}>
        <button type="button" className={`app-nav-item app-nav-soon-toggle ${soonActive ? "selected" : ""}`} aria-expanded={soonOpen} aria-controls={`${mobile ? "m" : "d"}-coming-soon`} onClick={toggleSoon} title={nativeTitle(`Coming soon (${soon.length})`)} {...tipProps(`Coming soon · ${soon.length}`)}>
          <NavIcon name="grid" /><span className="app-nav-label">Coming soon</span><span className="app-nav-soon-count" aria-hidden="true">{soon.length}</span><span className="app-nav-soon-chevron" aria-hidden="true"><AppIcon name="chevron" /></span>
        </button>
        <div id={`${mobile ? "m" : "d"}-coming-soon`} ref={soonList} className="app-nav-soon-list" hidden={!soonOpen}>
          {soon.map(item => <Link key={item.href} href={item.href} prefetch={false} aria-label={`${item.label} (${item.status?.toLowerCase()})`} aria-current={isActivePath(pathname, item.href) ? "page" : undefined} title={nativeTitle(`${item.label} (${item.status?.toLowerCase()})`)} className={`app-nav-item ${isActivePath(pathname, item.href) ? "selected" : ""}`} onClick={onNavigate} {...tipProps(`${item.label} · ${item.status?.toLowerCase()}`)}><NavIcon name={item.icon} /><span className="app-nav-label">{item.label}</span><span className="app-nav-planned" role="img" aria-label={item.status} /></Link>)}
        </div>
      </div>}
    </nav>
    {unknown ? <span className="app-sidebar-account" aria-hidden="true" /> : <AccountMenu privateAccount={privateAccount} displayName={displayName} initials={initials} admin={admin} onNavigate={onNavigate} tipProps={tipProps(privateAccount ? displayName : "Sign in")} />}
  </>;
}

// What the last page said about the person, kept in this browser tab only, so a loading page does not forget the name.
let known: { privateAccount: boolean; displayName: string } | null = null;

export function AppShell({ children, pageTitle: title, displayName: givenName, applicationCount = 0, privateAccount: givenPrivate = false, loading = false, accountActions, contentClassName = "" }: {
  children: ReactNode; pageTitle: string; displayName?: string; applicationCount?: number; privateAccount?: boolean; /** The page's content is still on its way. */ loading?: boolean; accountActions?: ReactNode; contentClassName?: string;
}) {
  const pathname = usePathname();
  const [remembered] = useState(() => known);
  const privateAccount = loading ? remembered?.privateAccount ?? false : givenPrivate;
  const displayName = (loading ? remembered?.displayName : givenName) ?? "Your workspace";
  const unknown = loading && !remembered;
  const pageTitle = title || (features.find(item => isActivePath(pathname, item.href))?.label ?? "");
  useEffect(() => { if (!loading) known = { privateAccount, displayName }; }, [loading, privateAccount, displayName]);
  const router = useRouter();
  const storedPreference = useSyncExternalStore(subscribe, snapshot, () => false);
  const mac = useSyncExternalStore(subscribeNever, readMac, () => false);
  const [temporaryPreference, setTemporaryPreference] = useState<boolean | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  const collapsed = temporaryPreference ?? storedPreference;
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  // Initials come only from a real name; until one is saved the badge shows a person icon, never letters from a placeholder.
  const named = displayName.trim() !== "" && !["Your workspace", "Your account"].includes(displayName.trim());
  const initials = named ? displayName.split(" ").filter(Boolean).map(word => word[0]).slice(0, 2).join("").toUpperCase() : "";
  const toggleSidebar = useCallback(() => {
    setTip(null);
    try { localStorage.setItem(preferenceKey, String(!collapsed)); setTemporaryPreference(null); window.dispatchEvent(new Event("careerforge-sidebar")); } catch { setTemporaryPreference(!collapsed); }
  }, [collapsed]);

  // Keyboard: "[" collapses or expands the sidebar; Ctrl/Cmd+K (or "/") opens the command palette.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") { event.preventDefault(); setPaletteOpen(open => !open); return; }
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || isTyping(event.target)) return;
      if (event.key === "[") toggleSidebar();
      else if (event.key === "/") { event.preventDefault(); setPaletteOpen(true); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);

  // Admin pages check the role on the server, so on them the admin menu shows at once.
  const admin = useIsAdmin(privateAccount) || (privateAccount && pathname.startsWith("/admin"));
  useEffect(() => { if (admin && !pathname.startsWith("/admin")) router.replace("/admin"); }, [admin, pathname, router]);
  const navigationItems: NavItem[] = features.filter(item => privateAccount || item.id !== "verification").map(item => item.id === "profile" && !privateAccount ? { ...item, href: "/profile" } : item);
  const handleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const closeDrawer = () => drawer.current?.close();

  const paletteItems: PaletteItem[] = [
    { id: "page-features", label: "All features", group: "Workspace", icon: "features", href: "/features", keywords: "directory everything index", current: pathname === "/features" },
    ...navigationItems.map(item => {
      const planned = item.status === "Planned" || item.status === "Stretch";
      return { id: `page-${item.id}`, label: item.label, group: item.group, icon: item.icon, href: item.href, keywords: `${item.id} ${item.href.replace("/", "")} ${item.keywords ?? ""}`, badge: planned ? item.status : undefined, current: isActivePath(pathname, item.href) };
    }),
    ...(privateAccount ? [] : [{ id: "page-account", label: "My account", group: "Account", icon: "account" as IconName, href: "/account", keywords: "private profile settings", current: isActivePath(pathname, "/account") }]),
    { id: "act-sidebar", label: handleLabel, group: "Actions", icon: "panel", shortcut: "[", keywords: "navigation menu toggle collapse expand" },
    ...(privateAccount && !admin && pathname !== "/career-assistant" ? [{ id: "act-guide", label: "Open the guide", group: "Actions", icon: "compass" as IconName, keywords: "robot tour help show me around explain this page" }] : []),
    { id: "act-motion", label: "Pause or resume background motion", group: "Actions", icon: "spark", keywords: "animation background reduce calm" },
    { id: "act-theme", label: "Switch between dark and light", group: "Actions", icon: "spark", keywords: "theme light dark mode color appearance" }
  ];
  function pick(item: PaletteItem) {
    setPaletteOpen(false);
    if (item.href) router.push(item.href);
    else if (item.id === "act-sidebar") toggleSidebar();
    else if (item.id === "act-guide") openGuide();
    else if (item.id === "act-motion") toggleMotion();
    else if (item.id === "act-theme") toggleTheme();
  }

  return <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <button type="button" className="sidebar-handle" aria-label={handleLabel} aria-expanded={!collapsed} aria-controls="desktop-navigation" aria-keyshortcuts="[" data-tip={`${handleLabel} · press [`} onClick={toggleSidebar}><AppIcon name="chevron" /></button>
    <div className="sidebar-rail" aria-hidden="true" onClick={toggleSidebar} />
    <aside
      className="app-sidebar" aria-label="Workspace sidebar" ref={sidebar}
      onPointerMove={event => {
        if (event.pointerType === "touch") return;
        const box = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty("--sx", `${event.clientX - box.left}px`);
        event.currentTarget.style.setProperty("--sy", `${event.clientY - box.top}px`);
      }}
    ><span className="sidebar-glow" aria-hidden="true" /><SidebarNav admin={admin} unknown={unknown} mobile={false} pathname={pathname} items={navigationItems} privateAccount={privateAccount} applicationCount={applicationCount} displayName={displayName} initials={initials} collapsed={collapsed} onNavigate={closeDrawer} onTip={setTip} /></aside>
    {collapsed && tip && <div className="nav-tip" role="presentation" style={{ top: tip.y }}>{tip.label}</div>}
    <dialog className="navigation-drawer" ref={drawer} aria-label="Navigation" onClose={() => menuButton.current?.focus()} onClick={event => {
      if (event.target === event.currentTarget) { const bounds = event.currentTarget.getBoundingClientRect(); if (event.clientX > bounds.right || event.clientY > bounds.bottom) drawer.current?.close(); }
    }}><SidebarNav admin={admin} unknown={unknown} mobile pathname={pathname} items={navigationItems} privateAccount={privateAccount} applicationCount={applicationCount} displayName={displayName} initials={initials} collapsed={false} onNavigate={closeDrawer} /></dialog>
    <div className="app-main"><header className="app-topbar"><button ref={menuButton} className="shell-icon-button mobile-menu-button" aria-label="Open navigation" aria-haspopup="dialog" onClick={() => { drawer.current?.showModal(); drawer.current?.querySelector<HTMLButtonElement>("button")?.focus(); }}><AppIcon name="menu" /></button><p className="app-breadcrumb">{pageTitle}</p><div className="app-topbar-actions"><button type="button" className="cmdk-trigger" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" aria-label="Search pages and actions" onClick={() => setPaletteOpen(true)}><AppIcon name="search" /><span className="cmdk-trigger-text">Search or jump to…</span><kbd>{mac ? "⌘" : "Ctrl"} K</kbd></button><ThemeToggle />{accountActions}{!privateAccount && !unknown && <Link className="button primary app-topbar-join" href="/register">Create account</Link>}</div></header><main id="main-content" tabIndex={-1} className={`app-content ${contentClassName}`}>{children}</main></div>
    {/* On the assistant page the robot would sit on the message box, and that page is already the place to ask. */}
    {privateAccount && !admin && !loading && <Guide />}
    <CommandPalette open={paletteOpen} items={paletteItems} onClose={() => setPaletteOpen(false)} onPick={pick} />
  </div>;
}
