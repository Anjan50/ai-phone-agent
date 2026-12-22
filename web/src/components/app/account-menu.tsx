"use client";

import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { leave, leaveDemo } from "@/hooks/use-session";
import { useBusiness } from "./business-context";

function useSignOut() {
  return async () => {
    const error = await leave();
    if (error) toast.error("You're still signed in", { description: error });
  };
}

export function SignOutButton() {
  const signOut = useSignOut();
  return <Button variant="outline" onClick={() => void signOut()}><LogOut aria-hidden /> Sign out</Button>;
}

export function AccountMenu() {
  const { person, business } = useBusiness();
  const signOut = useSignOut();
  const initials = (person.name || person.email).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        aria-label="Your account"
      >
        {initials}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>
          <span className="block truncate text-sm font-medium text-foreground">{person.name || person.email}</span>
          <span className="block truncate text-xs font-normal text-muted-foreground">{business.demo ? "Demo, made-up data" : person.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => (business.demo ? leaveDemo() : void signOut())}>
          <LogOut aria-hidden /> {business.demo ? "Leave the demo" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
