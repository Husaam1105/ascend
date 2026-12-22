import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { HoursPoint } from '../../lib/analytics';
import { fmtShort } from '../../lib/dates';
import { Button } from '../ui';

const axis = { stroke: 'var(--line)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false } as const;
const tip = { contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--ink)', fontSize: 13 }, labelStyle: { color: 'var(--ink)', fontWeight: 600 }, itemStyle: { color: 'var(--ink)' } } as const;

function Legend({ items }: { items: [string, string][] }) {
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">{items.map(([name, color]) => <li key={name} className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: color }} />{name}</li>)}</ul>;
}
/** Every chart has a table view, so no value depends on hover or colour. */
function Frame({ title, legend, table, children, height = 220 }: { title: string; legend?: [string, string][]; table: { head: string[]; rows: (string | number)[][] }; children: ReactNode; height?: number }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <figure aria-label={title}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><figcaption className="text-sm font-medium">{title}</figcaption><Button variant="text" size="sm" onClick={() => setAsTable((v) => !v)}>{asTable ? 'Show chart' : 'Show table'}</Button></div>
      {legend && !asTable && <Legend items={legend} />}
      {asTable ? (
        <div className="max-h-72 overflow-auto"><table className="w-full text-left text-sm tabular-nums"><thead><tr>{table.head.map((h) => <th key={h} className="border-b border-line py-1.5 pr-4 font-medium">{h}</th>)}</tr></thead><tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-line py-1.5 pr-4">{c}</td>)}</tr>)}</tbody></table></div>
      ) : <div aria-hidden style={{ height }}>{children}</div>}
    </figure>
  );
}
const r1 = (n: number) => Math.round(n * 10) / 10;

export function StudyChart({ data, title }: { data: HoursPoint[]; title: string }) {
  return (
    <Frame title={title} legend={[['Technical', 'var(--chart-1)'], ['SAT', 'var(--chart-2)']]} table={{ head: ['Date', 'Technical (h)', 'SAT (h)'], rows: data.map((d) => [fmtShort(d.date), r1(d.technical), r1(d.sat)]) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="date" tickFormatter={fmtShort} minTickGap={18} {...axis} />
          <YAxis allowDecimals={false} unit=" h" width={58} {...axis} axisLine={false} />
          <Tooltip cursor={{ fill: 'var(--raised)' }} labelFormatter={(d) => fmtShort(String(d))} formatter={(v) => `${r1(Number(v))} h`} {...tip} />
          <Bar dataKey="technical" name="Technical" stackId="a" fill="var(--chart-1)" stroke="var(--surface)" strokeWidth={1} maxBarSize={24} isAnimationActive={false} />
          <Bar dataKey="sat" name="SAT" stackId="a" fill="var(--chart-2)" stroke="var(--surface)" strokeWidth={1} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </Frame>
  );
}
export function SatChart({ data }: { data: { id: string; date: string; math: number; readingWriting: number }[] }) {
  const dot = (c: string) => ({ r: 4, fill: c, stroke: 'var(--surface)', strokeWidth: 2 });
  return (
    <Frame title="Section scores by mock" legend={[['Math', 'var(--chart-1)'], ['Reading and Writing', 'var(--chart-2)']]} table={{ head: ['Date', 'Math', 'Reading and Writing', 'Total'], rows: data.map((d) => [fmtShort(d.date), d.math, d.readingWriting, d.math + d.readingWriting]) }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart accessibilityLayer={false} data={data} margin={{ top: 12, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="date" tickFormatter={fmtShort} minTickGap={18} padding={{ left: 12, right: 12 }} {...axis} />
          <YAxis domain={[200, 800]} ticks={[200, 400, 600, 800]} {...axis} axisLine={false} />
          <Tooltip labelFormatter={(d) => fmtShort(String(d))} {...tip} />
          <Line dataKey="math" name="Math" stroke="var(--chart-1)" strokeWidth={2} dot={dot('var(--chart-1)')} isAnimationActive={false} />
          <Line dataKey="readingWriting" name="Reading and Writing" stroke="var(--chart-2)" strokeWidth={2} dot={dot('var(--chart-2)')} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </Frame>
  );
}
export function ReviewChart({ data }: { data: { week: number; total: number }[] }) {
  return (
    <Frame title="Review totals by week" height={180} table={{ head: ['Week', 'Total'], rows: data.map((d) => [d.week, d.total]) }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart accessibilityLayer={false} data={data} margin={{ top: 12, right: 62, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="week" tickFormatter={(w) => `W${w}`} padding={{ left: 12, right: 12 }} {...axis} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} {...axis} axisLine={false} />
          <ReferenceLine y={80} stroke="var(--muted)" strokeDasharray="6 4" strokeWidth={1.5} label={{ value: 'Ready 80', position: 'right', fill: 'var(--muted)', fontSize: 12 }} />
          <Tooltip labelFormatter={(w) => `Week ${w}`} {...tip} />
          <Line dataKey="total" name="Total" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 4, fill: 'var(--chart-1)', stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </Frame>
  );
}
/** Plain HTML bars: one series, one colour, value at the tip. */
export function HBars({ items, unit }: { items: { name: string; value: number }[]; unit: string }) {
  const max = Math.max(...items.map((i) => i.value), 0.0001);
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.name} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-sm">
          <span className="truncate" title={i.name}>{i.name}</span>
          <span className="flex items-center gap-2"><span aria-hidden className="h-4 rounded-r-[4px] bg-[var(--chart-1)]" style={{ width: `${Math.max(1, (i.value / max) * 78)}%` }} /><span className="tabular-nums text-muted">{r1(i.value)} {unit}</span></span>
        </li>
      ))}
    </ul>
  );
}
