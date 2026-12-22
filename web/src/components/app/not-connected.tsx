import { Unplug } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { home } from "@/lib/screens";
import { DemoButton } from "./demo-button";
import { EmptyState } from "./states";

/** Shown to a signed-in owner instead of sample data, which could be mistaken for their own. */
export function NotConnected() {
  return (
    <EmptyState
      icon={Unplug} title="This screen isn't ready yet"
      body="You can see how this screen will look in the demo, which uses made-up data."
      action={<div className="flex flex-wrap justify-center gap-2"><Button asChild><Link href={home}>Open the dashboard</Link></Button><DemoButton variant="outline">See the demo</DemoButton></div>}
    />
  );
}
