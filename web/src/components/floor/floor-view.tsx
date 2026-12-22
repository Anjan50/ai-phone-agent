"use client";

import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { Component, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { SpotView } from "@/lib/floor";
import { mapColors } from "@/lib/tokens";
import type { FloorPlan } from "@/lib/types";
import { FloorMap2D } from "./floor-map-2d";

// Three.js is only downloaded when this component is first shown.
const FloorMap3D = dynamic(() => import("./floor-map-3d"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-xl" />,
});

class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export interface FloorViewProps {
  plan: FloorPlan;
  views: SpotView[];
  selectedId?: string | null;
  poppedId?: string | null;
  onSelect?: (spotId: string) => void;
  /** "3d" is only honoured on larger screens without a reduced-motion preference. */
  mode: "3d" | "2d";
}

/** Shows the 3D map when it can, and the flat map otherwise. */
export function FloorView({ mode, ...props }: FloorViewProps) {
  const { resolvedTheme } = useTheme();
  const flat = (
    <div className="flex h-full items-center justify-center p-3 sm:p-6">
      <FloorMap2D {...props} className="w-full max-w-3xl" />
    </div>
  );
  if (mode === "2d") return flat;
  return (
    <Fallback fallback={flat}>
      <FloorMap3D {...props} palette={mapColors[resolvedTheme === "dark" ? "dark" : "light"]} />
    </Fallback>
  );
}
