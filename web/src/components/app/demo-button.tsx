"use client";

import { Button } from "@/components/ui/button";
import { openDemo } from "@/hooks/use-session";

/** Opens the app on made-up businesses. No account needed. */
export function DemoButton(props: Omit<React.ComponentProps<typeof Button>, "onClick" | "type">) {
  return <Button type="button" onClick={openDemo} {...props} />;
}
