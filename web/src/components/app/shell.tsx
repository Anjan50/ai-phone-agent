"use client";

import {
  CalendarDays, ChartColumn, Ellipsis, LayoutDashboard, ListChecks, ListTodo, LogOut, MessagesSquare, PanelLeftClose, PanelLeftOpen,
  Phone, PhoneCall, Radio, Settings, ShoppingBag, Tag, UsersRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useStored } from "@/hooks/use-browser";
import { useLiveCalls } from "@/hooks/use-live";
import { cn } from "@/lib/utils";
import { BrandLockup } from "./brand-mark";
import { BusinessProvider, useBusiness } from "./business-context";
import { BusinessSwitcher } from "./business-switcher";
import { DemoControls } from "./demo-controls";
import { LiveProvider } from "./live-provider";
import { ErrorState } from "./states";
import { ThemeToggle } from "./theme-toggle";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/live", label: "Live", icon: Radio },
  { href: "/calls", label: "Calls", icon: Phone },
  { href: "/reservations", label: "Reservations", icon: CalendarDays },
  { href: "/follow-ups", label: "Follow-ups", icon: ListTodo },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Designed but not built. Move an entry up into `nav` when its feature goes live.
const previewNav = [
  { href: "/insights", label: "Insights", icon: ChartColumn },
  { href: "/test-call", label: "Test your assistant", icon: PhoneCall },
  { href: "/guests", label: "Guests", icon: UsersRound },
  { href: "/messages", label: "Messages", icon: MessagesSquare },
  { href: "/orders", label: "Phone orders", icon: ShoppingBag, only: "restaurant" },
  { href: "/offers", label: "Offers", icon: Tag },
  { href: "/roadmap", label: "Planned features", icon: ListChecks },
];

function usePreviewNav() {
  const { business } = useBusiness();
  return previewNav.filter((n) => !n.only || n.only === business.type);
}

function LiveCount({ className }: { className?: string }) {
  const count = useLiveCalls().length;
  if (!count) return null;
  return (
    <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full bg-live px-1.5 text-[11px] font-semibold text-white", className)}>
      {count}
      <span className="sr-only"> in progress</span>
    </span>
  );
}

function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useStored<"yes" | "no">("hostline.sidebar", "no");
  const slim = collapsed === "yes";
  const previews = usePreviewNav();
  return (
    <aside
      className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 md:flex", slim ? "w-[68px]" : "w-60")}
      aria-label="Main"
    >
      <div className={cn("flex h-14 items-center px-4", slim && "justify-center px-0")}>
        <Link href="/dashboard" className="rounded-lg" aria-label="Go to the dashboard">
          <BrandLockup compact={slim} />
        </Link>
      </div>
      <div className={cn("px-3", slim && "flex justify-center px-0")}>
        <BusinessSwitcher compact={slim} />
      </div>
      <nav className="mt-4 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-1">
        {[...nav, null, ...previews].map((item) => {
          if (!item) return slim ? <hr key="previews" className="my-2" /> : <p key="previews" className="mt-5 mb-1 px-2.5 text-xs text-muted-foreground">Preview, not built yet</p>;
          const { href, label, icon: Icon } = item;
          const active = pathname.startsWith(href);
          const link = (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-9 shrink-0 items-center gap-3 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                active && "bg-brand-soft text-brand-ink hover:bg-brand-soft hover:text-brand-ink",
                slim && "justify-center px-0",
              )}
            >
              <Icon className="size-[18px] shrink-0" aria-hidden />
              {slim ? <span className="sr-only">{label}</span> : <span className="flex-1">{label}</span>}
              {href === "/live" && <LiveCount className={slim ? "absolute -top-1 -right-1" : undefined} />}
            </Link>
          );
          return slim ? (
            <Tooltip key={href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{label}</TooltipContent>
            </Tooltip>
          ) : link;
        })}
      </nav>
      <div className={cn("border-t p-3", slim && "flex justify-center")}>
        <Button
          variant="ghost" size={slim ? "icon" : "sm"} className={cn(!slim && "w-full justify-start gap-3 text-muted-foreground")}
          onClick={() => setCollapsed(slim ? "no" : "yes")} aria-expanded={!slim}
        >
          {slim ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
          {slim ? <span className="sr-only">Show menu labels</span> : "Collapse menu"}
        </Button>
      </div>
    </aside>
  );
}

function MobileNav() {
  const pathname = usePathname();
  const main = nav.slice(4);
  const more = [...main, ...usePreviewNav()];
  const inMore = more.some((n) => pathname.startsWith(n.href));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Main">
      {nav.slice(0, 4).map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href} href={href} aria-current={active ? "page" : undefined}
            className={cn("relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground", active && "text-primary")}
          >
            <span className="relative">
              <Icon className="size-5" aria-hidden />
              {href === "/live" && <LiveCount className="absolute -top-1.5 -right-3 h-4 min-w-4 px-1 text-[10px]" />}
            </span>
            {label === "Reservations" ? "Bookings" : label}
          </Link>
        );
      })}
      <DropdownMenu>
        <DropdownMenuTrigger className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset", inMore && "text-primary")}>
          <Ellipsis className="size-5" aria-hidden /> More
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" className="w-60">
          {more.map(({ href, label, icon: Icon }, i) => (
            <Fragment key={href}>
              {i === main.length && <><DropdownMenuSeparator /><DropdownMenuLabel>Preview, not built yet</DropdownMenuLabel></>}
              <DropdownMenuItem asChild className="h-10"><Link href={href}><Icon aria-hidden /> {label}</Link></DropdownMenuItem>
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

function TopBar() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur md:px-8">
      <div className="md:hidden">
        <BusinessSwitcher compact />
      </div>
      <MobileBusinessName />
      <div className="ml-auto flex items-center gap-1.5">
        <DemoControls />
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            aria-label="Your account"
          >
            RM
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <span className="block text-sm font-medium text-foreground">Rosa Méndez</span>
              <span className="block text-xs font-normal text-muted-foreground">Owner, sample account</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/login"><LogOut aria-hidden /> Sign out</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function MobileBusinessName() {
  const { business } = useBusiness();
  return <p className="truncate text-sm font-semibold md:hidden">{business.name}</p>;
}

function ShellSkeleton({ isError, retry }: { isError: boolean; retry: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      {isError ? (
        <ErrorState what="Your locations" onRetry={retry} className="w-full max-w-md" />
      ) : (
        <div role="status" className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <span className="sr-only">Loading your locations</span>
        </div>
      )}
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const { business } = useBusiness();
  return (
    <LiveProvider businessId={business.id}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground">
        Skip to content
      </a>
      <div className="flex min-h-dvh">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          {/* Keyed by location, so switching location starts every screen fresh. */}
          <main id="main" key={business.id} className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-6 pb-24 md:px-8 md:pb-12">
            {children}
          </main>
        </div>
      </div>
      <MobileNav />
    </LiveProvider>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <BusinessProvider fallback={(state) => <ShellSkeleton {...state} />}>
      <Frame>{children}</Frame>
    </BusinessProvider>
  );
}
