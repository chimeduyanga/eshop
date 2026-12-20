"use client";

import { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatDate, formatMnt } from "@/lib/utils";

// One series (net revenue per Ulaanbaatar day): no legend, crosshair tooltip on hover.
const config = { revenue: { label: "Орлого", color: "var(--chart-1)" } } satisfies ChartConfig;
const short = (d: string) => d.slice(5).replace("-", "/");
const compact = (v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1)}сая` : v >= 1000 ? `${Math.round(v / 1000)}мян` : String(v));

export function RevenueChart({ series }: { series: { date: string; revenue: number }[] }) {
  const [range, setRange] = useState("30");
  const data = series.slice(-Number(range));
  const total = data.reduce((s, d) => s + d.revenue, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Орлого</CardTitle>
        <CardDescription>
          Сүүлийн {range} хоногт {formatMnt(total)} (буцаалтыг хассан)
        </CardDescription>
        <CardAction>
          <ToggleGroup variant="outline" size="sm" value={[range]} onValueChange={(v) => v[0] && setRange(v[0])} aria-label="Хугацаа">
            <ToggleGroupItem value="30">30 хоног</ToggleGroupItem>
            <ToggleGroupItem value="90">90 хоног</ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          <AreaChart data={data} margin={{ left: 4, right: 8 }} accessibilityLayer>
            <defs>
              <linearGradient id="fillRevenue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-revenue)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="var(--color-revenue)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={short} />
            <YAxis width={52} tickLine={false} axisLine={false} tickFormatter={compact} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  indicator="dot"
                  labelFormatter={(_, p) => formatDate(p[0].payload.date)}
                  formatter={(v) => (
                    <span className="flex w-full justify-between gap-4">
                      <span className="text-muted-foreground">Орлого</span>
                      <span className="font-medium tabular-nums">{formatMnt(Number(v))}</span>
                    </span>
                  )}
                />
              }
            />
            <Area dataKey="revenue" type="monotone" fill="url(#fillRevenue)" stroke="var(--color-revenue)" strokeWidth={2} />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
