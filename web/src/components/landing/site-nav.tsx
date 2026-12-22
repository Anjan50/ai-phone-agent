"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandLockup } from "@/components/app/brand-mark";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Slim sticky bar that tightens up once you start scrolling. */
export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className={cn("sticky top-0 z-40 transition-[background-color,border-color,box-shadow] duration-200", scrolled ? "border-b bg-background/90 shadow-soft backdrop-blur" : "border-b border-transparent")}>
      <div className={cn("mx-auto flex max-w-6xl items-center gap-6 px-5 transition-[height] duration-200", scrolled ? "h-14" : "h-20")}>
        <Link href="/" className="rounded-lg" aria-label="Home"><BrandLockup /></Link>
        <nav className="ml-auto hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex" aria-label="Sections">
          <a href="#how" className="hover:text-foreground">How it works</a>
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#pricing" className="hover:text-foreground">Pricing</a>
          <a href="#faq" className="hover:text-foreground">Questions</a>
        </nav>
        <div className="ml-auto flex items-center gap-1.5 md:ml-0">
          <ThemeToggle />
          <Button asChild variant="ghost" className="max-sm:hidden"><Link href="/login">Sign in</Link></Button>
          <Button asChild size="lg" className="px-4"><Link href="/signup">Get started</Link></Button>
        </div>
      </div>
    </header>
  );
}
