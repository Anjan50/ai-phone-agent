"use client";

import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { liveSource } from "@/lib/live/store";
import { mockControls } from "@/lib/mock/db";
import { useBusiness } from "./business-context";

/**
 * Sample-data switches for showing the app to someone. Not part of the product:
 * delete this file and its one use in shell.tsx when real data is connected.
 */
export function DemoControls() {
  const client = useQueryClient();
  const { business } = useBusiness();
  const [failing, setFailing] = useState(mockControls.failLoads);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <FlaskConical aria-hidden /> Demo
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Sample data controls</DropdownMenuLabel>
        <DropdownMenuItem disabled={business.isNew} onSelect={() => liveSource.playSample?.(business.id)}>
          Play a sample call now
        </DropdownMenuItem>
        <DropdownMenuCheckboxItem
          checked={failing}
          onCheckedChange={(on) => {
            mockControls.failLoads = on;
            setFailing(on);
            void client.invalidateQueries();
          }}
        >
          Make loading fail
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => window.location.reload()}>Reset sample data</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
