"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const tooltipStyle = {
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--text)",
};

export function ActivityChart({ data }: { data: { date: string; sent: number; replies: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
        <defs>
          <linearGradient id="g-sent" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#3b63f6" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#3b63f6" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="g-rep" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} interval={4} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={tooltipStyle} />
        <Area type="monotone" dataKey="sent" name="Emails sent" stroke="#3b63f6" strokeWidth={2} fill="url(#g-sent)" />
        <Area type="monotone" dataKey="replies" name="Replies" stroke="#10b981" strokeWidth={2} fill="url(#g-rep)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

const CAT_COLORS: Record<string, string> = {
  INTERESTED: "#10b981", INTERVIEW: "#059669", REFERRAL: "#14b8a6", NEEDS_INFO: "#f59e0b", REJECTED: "#ef4444", OUT_OF_OFFICE: "#94a3b8", UNSUBSCRIBE: "#dc2626", BOUNCE: "#b91c1c", OTHER: "#64748b",
};

export function CategoryChart({ data }: { data: { category: string; count: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} layout="vertical" margin={{ left: 20, right: 16 }}>
        <XAxis type="number" allowDecimals={false} hide />
        <YAxis type="category" dataKey="category" tick={{ fontSize: 11, fill: "var(--muted)" }} width={100} tickLine={false} axisLine={false}
          tickFormatter={(v: string) => v.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--panel-2)" }} />
        <Bar dataKey="count" name="Replies" radius={[0, 4, 4, 0]}>
          {data.map((d) => (
            <Cell key={d.category} fill={CAT_COLORS[d.category] ?? "#64748b"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
