"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { minutesOf, plural } from "@/lib/format";
import type { Call } from "@/lib/types";

const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

/** Calls answered per hour today. One series, so no legend; the table below it serves screen readers. */
export function CallsByHour({ calls }: { calls: Call[] }) {
  const hours = calls.map((c) => Math.floor(minutesOf(c.startedAt) / 60));
  const [fromHour, toHour] = [Math.min(10, ...hours), Math.max(19, ...hours)];
  const data = Array.from({ length: toHour - fromHour + 1 }, (_, i) => {
    const hour = fromHour + i;
    return { hour, label: hourLabel(hour), calls: hours.filter((h) => h === hour).length };
  });
  return (
    <div>
      <div className="h-36" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 0, bottom: 0, left: -28 }} barCategoryGap={3}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={2} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-lift">
                    <p className="font-semibold">{payload[0].payload.label}</p>
                    <p className="text-muted-foreground">{plural(Number(payload[0].value), "call")}</p>
                  </div>
                ) : null
              }
            />
            <Bar dataKey="calls" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only"><table>{/* a table ignores the clipped height on its own */}
        <caption>Calls answered per hour today</caption>
        <thead><tr><th>Hour</th><th>Calls</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.hour}><td>{d.label}</td><td>{d.calls}</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}
