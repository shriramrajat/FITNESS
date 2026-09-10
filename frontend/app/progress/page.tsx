"use client"

import * as React from "react"
import {
  analyticsApi,
  AnalyticsReport,
  AnalyticsPeriodDays,
  Observation,
  WeekSummary,
  PRRecord,
} from "@/lib/api/analytics"
import { getLocalDateString, parseLocalDateSafe } from "@/lib/date"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts"

// ─── Period selector ──────────────────────────────────────────────────────────

const PERIODS: { label: string; days: AnalyticsPeriodDays }[] = [
  { label: "7D", days: 7 },
  { label: "14D", days: 14 },
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(val: number | null | undefined, decimals = 1): string {
  if (val == null) return "—"
  return Number(val).toFixed(decimals)
}

function fmtKg(val: number | null | undefined): string {
  if (val == null) return "—"
  const n = Number(val)
  const sign = n > 0 ? "+" : ""
  return `${sign}${n.toFixed(2)} kg`
}

function fmtSleep(minutes: number | null | undefined): string {
  if (minutes == null) return "—"
  const h = Math.floor(Number(minutes) / 60)
  const m = Math.round(Number(minutes) % 60)
  return `${h}h ${m}m`
}

function fmtPct(val: number | null | undefined): string {
  if (val == null) return "—"
  return `${Number(val).toFixed(1)}%`
}

function trendColor(dir: string | null): string {
  if (dir === "down") return "text-green-400"
  if (dir === "up") return "text-red-400"
  return "text-neutral-400"
}

function trendArrow(dir: string | null): string {
  if (dir === "down") return "↓"
  if (dir === "up") return "↑"
  if (dir === "stable") return "→"
  return ""
}

function severityColor(severity: string): string {
  if (severity === "positive") return "border-green-500/40 bg-green-500/5"
  if (severity === "warning") return "border-yellow-500/40 bg-yellow-500/5"
  return "border-neutral-700 bg-neutral-800/50"
}

function severityBadge(severity: string): string {
  if (severity === "positive") return "text-green-400"
  if (severity === "warning") return "text-yellow-400"
  return "text-neutral-400"
}

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-neutral-500 uppercase tracking-wide">{label}</span>
      <span className="text-lg font-semibold text-neutral-100">{value}</span>
      {sub && <span className="text-xs text-neutral-500">{sub}</span>}
    </div>
  )
}

// ─── Adherence bar ────────────────────────────────────────────────────────────

function AdherenceBar({ label, pct, color }: { label: string; pct: number | null; color: string }) {
  const val = pct != null ? Number(pct) : 0
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-neutral-300">{label}</span>
        <span className="text-neutral-400">{pct != null ? `${Number(pct).toFixed(1)}%` : "—"}</span>
      </div>
      <div className="h-1.5 w-full bg-neutral-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(val, 100)}%` }} />
      </div>
    </div>
  )
}

// ─── ChatGPT report builder ───────────────────────────────────────────────────

function buildChatGPTReport(report: AnalyticsReport): string {
  const { period, body, nutrition, training, recovery, activity, hydration, adherence, strength, observations, data_limitations } = report
  const lines: string[] = []

  lines.push(`FITNESS OS — ${period.days} DAY ANALYSIS`)
  lines.push("")
  lines.push(`PERIOD`)
  lines.push(`${period.start_date} → ${period.end_date}`)
  lines.push("")

  lines.push(`BODY`)
  lines.push(`Starting weight: ${body.first_weight_kg != null ? `${body.first_weight_kg} kg` : "No data"}`)
  lines.push(`Latest weight: ${body.latest_weight_kg != null ? `${body.latest_weight_kg} kg` : "No data"}`)
  if (body.change_kg != null) lines.push(`Change: ${Number(body.change_kg) > 0 ? "+" : ""}${body.change_kg} kg (${body.change_percent != null ? `${body.change_percent}%` : "?"})`)
  if (body.average_weight_kg != null) lines.push(`Average weight: ${body.average_weight_kg} kg`)
  if (body.trend_direction) lines.push(`Trend: ${body.trend_direction}`)
  if (body.bmi != null) lines.push(`BMI: ${body.bmi}`)
  lines.push("")

  lines.push(`NUTRITION`)
  lines.push(`Days logged: ${nutrition.days_logged} of ${period.days}`)
  if (nutrition.avg_calories != null) lines.push(`Average calories: ${Number(nutrition.avg_calories).toFixed(0)} kcal`)
  if (nutrition.target_calories != null) lines.push(`Target calories: ${nutrition.target_calories} kcal`)
  if (nutrition.avg_protein_g != null) lines.push(`Average protein: ${Number(nutrition.avg_protein_g).toFixed(1)} g`)
  if (nutrition.target_protein_g != null) lines.push(`Target protein: ${nutrition.target_protein_g} g`)
  if (nutrition.protein_target_hit_days != null && nutrition.days_logged > 0)
    lines.push(`Protein target hit: ${nutrition.protein_target_hit_days}/${nutrition.days_logged} logged days`)
  if (nutrition.avg_carbs_g != null) lines.push(`Average carbs: ${Number(nutrition.avg_carbs_g).toFixed(1)} g`)
  if (nutrition.avg_fat_g != null) lines.push(`Average fat: ${Number(nutrition.avg_fat_g).toFixed(1)} g`)
  lines.push("")

  lines.push(`TRAINING`)
  lines.push(`Sessions: ${training.total_sessions}`)
  if (training.target_sessions_total != null) lines.push(`Target sessions: ${training.target_sessions_total} (${training.target_sessions_per_week}/week target)`)
  if (training.consistency_pct != null) lines.push(`Training consistency: ${training.consistency_pct}%`)
  if (training.avg_sessions_per_week != null) lines.push(`Average sessions/week: ${training.avg_sessions_per_week}`)
  lines.push(`Total sets: ${training.total_sets}`)
  lines.push(`Total reps: ${training.total_reps}`)
  if (training.total_volume_kg != null) lines.push(`Total volume: ${Number(training.total_volume_kg).toFixed(0)} kg`)
  if (training.total_duration_seconds > 0) lines.push(`Total timed duration: ${Math.round(training.total_duration_seconds / 60)} min`)
  lines.push(`Unique exercises: ${training.unique_exercises}`)
  if (training.sessions_by_plan && Object.keys(training.sessions_by_plan).length > 0) {
    lines.push("Sessions by plan:")
    Object.entries(training.sessions_by_plan).forEach(([plan, count]) => {
      lines.push(`  ${plan}: ${count} session(s)`)
    })
  }
  if (training.exercise_progressions && training.exercise_progressions.length > 0) {
    lines.push("Exercise progressions:")
    training.exercise_progressions.forEach(ep => {
      const firstStr = ep.first_top_weight_kg != null ? `${ep.first_top_weight_kg}kg x ${ep.first_top_reps}` : `${ep.first_top_reps ?? "?"} reps`
      const lastStr = ep.last_top_weight_kg != null ? `${ep.last_top_weight_kg}kg x ${ep.last_top_reps}` : `${ep.last_top_reps ?? "?"} reps`
      const chg = ep.weight_change_kg != null ? ` [${Number(ep.weight_change_kg) >= 0 ? "+" : ""}${ep.weight_change_kg}kg]` : ""
      lines.push(`  ${ep.exercise_name}: ${firstStr} (${ep.first_session_date}) → ${lastStr} (${ep.last_session_date})${chg}`)
    })
  }
  if (strength.prs_in_period.length > 0) {
    lines.push(`PRs achieved: ${strength.total_prs_in_period}`)
    strength.prs_in_period.slice(0, 5).forEach(pr => {
      lines.push(`  ${pr.exercise_name} — ${pr.pr_type}: ${pr.value} (${pr.achieved_on})`)
    })
  }
  lines.push("")

  lines.push(`RECOVERY`)
  lines.push(`Days logged: ${recovery.days_logged} of ${period.days}`)
  if (recovery.avg_sleep_minutes != null) lines.push(`Average sleep: ${fmtSleep(recovery.avg_sleep_minutes)}`)
  if (recovery.avg_sleep_quality != null) lines.push(`Average sleep quality: ${recovery.avg_sleep_quality}/5`)
  if (recovery.avg_energy != null) lines.push(`Average energy: ${recovery.avg_energy}/10`)
  if (recovery.avg_soreness != null) lines.push(`Average soreness: ${recovery.avg_soreness}/10`)
  if (recovery.avg_stress != null) lines.push(`Average stress: ${recovery.avg_stress}/10`)
  if (recovery.avg_mood != null) lines.push(`Average mood: ${recovery.avg_mood}/10`)
  lines.push("")

  lines.push(`ACTIVITY`)
  lines.push(`Days logged: ${activity.days_logged} of ${period.days}`)
  if (activity.avg_steps != null) lines.push(`Average daily steps: ${Number(activity.avg_steps).toFixed(0)}`)
  if (activity.total_steps > 0) lines.push(`Total steps: ${activity.total_steps.toLocaleString()}`)
  if (activity.avg_active_minutes != null) lines.push(`Average active minutes/day: ${Number(activity.avg_active_minutes).toFixed(0)}`)
  lines.push("")

  lines.push(`HYDRATION`)
  lines.push(`Days logged: ${hydration.days_with_logs} of ${period.days}`)
  if (hydration.avg_daily_water_ml != null) lines.push(`Average water/day: ${Number(hydration.avg_daily_water_ml).toFixed(0)} ml`)
  if (hydration.target_water_ml != null) lines.push(`Target: ${hydration.target_water_ml} ml`)
  if (hydration.target_hit_pct != null) lines.push(`Target hit: ${hydration.target_hit_days}/${hydration.days_with_logs} logged days (${hydration.target_hit_pct}%)`)
  lines.push("")

  lines.push(`ADHERENCE (${adherence.definition})`)
  lines.push(`Training: ${adherence.workout_days}/${adherence.total_days} days (${fmtPct(adherence.workout_pct)})`)
  lines.push(`Nutrition: ${adherence.nutrition_days}/${adherence.total_days} days (${fmtPct(adherence.nutrition_pct)})`)
  lines.push(`Recovery: ${adherence.recovery_days}/${adherence.total_days} days (${fmtPct(adherence.recovery_pct)})`)
  lines.push(`Activity: ${adherence.activity_days}/${adherence.total_days} days (${fmtPct(adherence.activity_pct)})`)
  lines.push(`Water: ${adherence.water_days}/${adherence.total_days} days (${fmtPct(adherence.water_pct)})`)
  lines.push(`Weight: ${adherence.weight_days}/${adherence.total_days} days (${fmtPct(adherence.weight_pct)})`)
  lines.push("")

  if (observations.length > 0) {
    lines.push(`OBSERVATIONS`)
    observations.forEach(o => lines.push(`- [${o.category.toUpperCase()}] ${o.description}`))
    lines.push("")
  }

  if (data_limitations.length > 0) {
    lines.push(`DATA LIMITATIONS`)
    data_limitations.forEach(lim => lines.push(`- ${lim}`))
    lines.push("")
  }

  lines.push(`CHATGPT REQUEST`)
  lines.push(`"Analyze this fitness data objectively. Evaluate my body recomposition progress, nutrition, training, recovery, and adherence. Identify the strongest positive signals, biggest bottlenecks, and what I should consider changing for the next 2–4 weeks. Distinguish facts from assumptions and do not invent missing data."`)

  return lines.join("\n")
}

// ─── Copy button ─────────────────────────────────────────────────────────────

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = React.useState(false)
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback for older browsers
      const ta = document.createElement("textarea")
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand("copy")
      document.body.removeChild(ta)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }
  return (
    <button
      onClick={handleCopy}
      className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-sm font-medium text-neutral-200 transition-colors border border-neutral-700"
    >
      {copied ? "✓ Copied!" : label}
    </button>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ProgressPage() {
  const [days, setDays] = React.useState<AnalyticsPeriodDays>(30)
  const [report, setReport] = React.useState<AnalyticsReport | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const loadData = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const endDate = getLocalDateString()
      const data = await analyticsApi.getReport(days, endDate)
      setReport(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load analytics.")
    } finally {
      setLoading(false)
    }
  }, [days])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // ── Skeleton ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-48" />
          <div className="flex gap-2">
            {PERIODS.map(p => <Skeleton key={p.days} className="h-9 w-12" />)}
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
        <Skeleton className="h-64 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-48 w-full" />)}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <p className="text-red-400">{error}</p>
        <button onClick={loadData} className="px-4 py-2 bg-neutral-800 rounded-lg text-sm text-neutral-300 hover:bg-neutral-700">
          Retry
        </button>
      </div>
    )
  }

  if (!report) return null

  const { period, body, nutrition, training, strength, recovery, activity, hydration, adherence, weekly, observations, data_limitations } = report

  // ── Weekly chart data ──────────────────────────────────────────────────────
  const weeklyChartData = weekly.map((w: WeekSummary) => ({
    week: parseLocalDateSafe(w.week_start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    weight: w.avg_weight_kg != null ? Number(w.avg_weight_kg) : null,
    calories: w.avg_calories != null ? Number(w.avg_calories) : null,
    protein: w.avg_protein_g != null ? Number(w.avg_protein_g) : null,
    sessions: w.workout_sessions,
  }))

  const weightValues = weeklyChartData.map(d => d.weight).filter((v): v is number => v != null)
  const weightMin = weightValues.length > 0 ? Math.floor(Math.min(...weightValues) - 2) : 0
  const weightMax = weightValues.length > 0 ? Math.ceil(Math.max(...weightValues) + 2) : 100

  const chatGPTReport = buildChatGPTReport(report)
  const rawJson = JSON.stringify(report, null, 2)

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header + Period Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Progress Analytics</h1>
          <p className="text-sm text-neutral-500 mt-0.5">{period.start_date} → {period.end_date}</p>
        </div>
        <div className="flex gap-2">
          {PERIODS.map(p => (
            <button
              key={p.days}
              id={`period-${p.days}d`}
              onClick={() => setDays(p.days)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                days === p.days
                  ? "bg-yellow-500 text-black"
                  : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700 hover:text-neutral-200"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── BODY SECTION ─────────────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Body</CardTitle>
            {body.trend_direction && (
              <span className={`text-sm font-medium ${trendColor(body.trend_direction)}`}>
                {trendArrow(body.trend_direction)} {body.trend_direction}
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
            <StatCard label="Start" value={body.first_weight_kg != null ? `${body.first_weight_kg} kg` : "—"} />
            <StatCard label="Latest" value={body.latest_weight_kg != null ? `${body.latest_weight_kg} kg` : "—"} />
            <StatCard
              label="Change"
              value={body.change_kg != null ? fmtKg(body.change_kg) : "—"}
              sub={body.change_percent != null ? `${body.change_percent}%` : undefined}
            />
            <StatCard label="BMI" value={body.bmi != null ? String(body.bmi) : "—"} sub={body.days_logged > 0 ? `${body.days_logged} entries` : "no data"} />
          </div>

          {/* Weight trend chart (weekly) */}
          {weeklyChartData.length > 0 && weightValues.length > 0 ? (
            <>
              <p className="text-xs text-neutral-500 uppercase tracking-wide mb-2">Weekly Avg Weight (kg)</p>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weeklyChartData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                    <XAxis dataKey="week" stroke="#525252" fontSize={11} tickMargin={8} minTickGap={20} />
                    <YAxis domain={[weightMin, weightMax]} stroke="#525252" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#171717', border: '1px solid #262626', borderRadius: '8px', fontSize: '12px' }}
                      itemStyle={{ color: '#e5e5e5' }}
                    />
                    <Line type="monotone" dataKey="weight" name="Weight (kg)" stroke="#eab308" strokeWidth={2} dot={{ r: 3, fill: '#eab308' }} connectNulls={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : (
            <p className="text-sm text-neutral-500 text-center py-6">No weight data in this period.</p>
          )}

          {/* Measurements */}
          {(body.waist_first_cm != null || body.chest_first_cm != null || body.left_arm_first_cm != null) && (
            <div className="mt-4 pt-4 border-t border-neutral-800">
              <p className="text-xs text-neutral-500 uppercase tracking-wide mb-3">Measurements</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: "Waist", first: body.waist_first_cm, latest: body.waist_latest_cm, change: body.waist_change_cm },
                  { label: "Chest", first: body.chest_first_cm, latest: body.chest_latest_cm, change: body.chest_change_cm },
                  { label: "Hips", first: body.hips_first_cm, latest: body.hips_latest_cm, change: body.hips_change_cm },
                  { label: "Arm (L)", first: body.left_arm_first_cm, latest: body.left_arm_latest_cm, change: body.left_arm_change_cm },
                  { label: "Neck", first: body.neck_first_cm, latest: body.neck_latest_cm, change: body.neck_change_cm },
                ].filter(m => m.first != null || m.latest != null).map(m => (
                  <div key={m.label} className="bg-neutral-800/50 rounded-lg p-3">
                    <p className="text-xs text-neutral-500 mb-1">{m.label}</p>
                    <p className="text-sm font-medium">{m.latest != null ? `${m.latest} cm` : "—"}</p>
                    {m.change != null && (
                      <p className={`text-xs mt-0.5 ${Number(m.change) < 0 ? 'text-green-400' : Number(m.change) > 0 ? 'text-red-400' : 'text-neutral-400'}`}>
                        {Number(m.change) > 0 ? "+" : ""}{Number(m.change).toFixed(1)} cm
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── NUTRITION + TRAINING GRID ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* NUTRITION */}
        <Card>
          <CardHeader><CardTitle>Nutrition</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <StatCard
                label="Avg Calories"
                value={nutrition.avg_calories != null ? `${Number(nutrition.avg_calories).toFixed(0)} kcal` : "—"}
                sub={nutrition.target_calories != null ? `Target: ${nutrition.target_calories}` : undefined}
              />
              <StatCard
                label="Avg Protein"
                value={nutrition.avg_protein_g != null ? `${fmt(nutrition.avg_protein_g)} g` : "—"}
                sub={nutrition.target_protein_g != null ? `Target: ${nutrition.target_protein_g}g` : undefined}
              />
              <StatCard
                label="Protein Hit Rate"
                value={nutrition.days_logged > 0
                  ? `${nutrition.protein_target_hit_days}/${nutrition.days_logged}`
                  : "—"}
                sub={nutrition.protein_target_hit_pct != null ? `${Number(nutrition.protein_target_hit_pct).toFixed(1)}% of logged days` : undefined}
              />
              <StatCard
                label="Days Logged"
                value={`${nutrition.days_logged}/${period.days}`}
              />
            </div>
            {nutrition.days_logged > 0 && (
              <div className="pt-3 border-t border-neutral-800 space-y-2">
                <p className="text-xs text-neutral-500 uppercase tracking-wide">Macros (avg/day)</p>
                <div className="grid grid-cols-3 gap-3">
                  <StatCard label="Carbs" value={nutrition.avg_carbs_g != null ? `${fmt(nutrition.avg_carbs_g)} g` : "—"} />
                  <StatCard label="Fat" value={nutrition.avg_fat_g != null ? `${fmt(nutrition.avg_fat_g)} g` : "—"} />
                  <StatCard label="Fiber" value={nutrition.avg_fiber_g != null ? `${fmt(nutrition.avg_fiber_g)} g` : "—"} />
                </div>
              </div>
            )}
            {/* Weekly protein chart */}
            {weeklyChartData.some(d => d.protein != null) && (
              <div className="mt-4 pt-3 border-t border-neutral-800">
                <p className="text-xs text-neutral-500 uppercase tracking-wide mb-2">Weekly Avg Protein (g)</p>
                <div className="h-32">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyChartData} margin={{ top: 3, right: 5, left: -20, bottom: 3 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                      <XAxis dataKey="week" stroke="#525252" fontSize={10} />
                      <YAxis stroke="#525252" fontSize={10} />
                      <Tooltip contentStyle={{ backgroundColor: '#171717', border: '1px solid #262626', borderRadius: '8px', fontSize: '11px' }} />
                      {nutrition.target_protein_g && (
                        <ReferenceLine y={nutrition.target_protein_g} stroke="#eab308" strokeDasharray="4 4" />
                      )}
                      <Bar dataKey="protein" name="Protein (g)" fill="#f97316" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* TRAINING */}
        <Card>
          <CardHeader><CardTitle>Training</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <StatCard
                label="Sessions"
                value={String(training.total_sessions)}
                sub={training.consistency_pct != null ? `Consistency: ${training.consistency_pct}% (${training.target_sessions_total || "?"} target)` : training.avg_sessions_per_week != null ? `${training.avg_sessions_per_week}/week` : undefined}
              />
              <StatCard label="Total Sets" value={String(training.total_sets)} sub={`${training.total_reps} reps`} />
              <StatCard label="Volume" value={training.total_volume_kg != null ? `${Number(training.total_volume_kg).toFixed(0)} kg` : "—"} />
              <StatCard label="Exercises" value={String(training.unique_exercises)} />
            </div>
            {training.total_duration_seconds > 0 && (
              <p className="text-sm text-neutral-500 mb-4">Timed: {Math.round(training.total_duration_seconds / 60)} min</p>
            )}

            {/* Sessions by Plan breakdown */}
            {training.sessions_by_plan && Object.keys(training.sessions_by_plan).length > 0 && (
              <div className="mb-4 pt-3 border-t border-neutral-800">
                <p className="text-xs text-neutral-500 uppercase tracking-wide mb-2">Sessions by Plan</p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(training.sessions_by_plan).map(([planName, count]) => (
                    <span key={planName} className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-neutral-800 text-neutral-300 border border-neutral-700">
                      {planName}: <strong className="ml-1 text-white">{count}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Sessions per week chart */}
            {weeklyChartData.some(d => d.sessions > 0) && (
              <div className="mt-2 pt-3 border-t border-neutral-800">
                <p className="text-xs text-neutral-500 uppercase tracking-wide mb-2">Sessions per Week</p>
                <div className="h-32">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyChartData} margin={{ top: 3, right: 5, left: -20, bottom: 3 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                      <XAxis dataKey="week" stroke="#525252" fontSize={10} />
                      <YAxis stroke="#525252" fontSize={10} allowDecimals={false} />
                      <Tooltip contentStyle={{ backgroundColor: '#171717', border: '1px solid #262626', borderRadius: '8px', fontSize: '11px' }} />
                      <Bar dataKey="sessions" name="Sessions" fill="#3b82f6" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Exercise Progressions */}
            {training.exercise_progressions && training.exercise_progressions.length > 0 && (
              <div className="mt-4 pt-3 border-t border-neutral-800">
                <p className="text-xs text-neutral-500 uppercase tracking-wide mb-2">Exercise Progression ({training.exercise_progressions.length})</p>
                <div className="space-y-2">
                  {training.exercise_progressions.slice(0, 6).map((ep) => (
                    <div key={ep.exercise_id} className="bg-neutral-800/40 rounded-lg p-2.5 text-xs flex justify-between items-center">
                      <div>
                        <p className="font-medium text-neutral-200">{ep.exercise_name}</p>
                        <p className="text-neutral-500 mt-0.5">
                          {ep.first_top_weight_kg != null ? `${ep.first_top_weight_kg}kg×${ep.first_top_reps}` : `${ep.first_top_reps ?? "—"} reps`}
                          {" → "}
                          <span className="text-neutral-300 font-medium">{ep.last_top_weight_kg != null ? `${ep.last_top_weight_kg}kg×${ep.last_top_reps}` : `${ep.last_top_reps ?? "—"} reps`}</span>
                        </p>
                      </div>
                      <div className="text-right">
                        {ep.weight_change_kg != null ? (
                          <span className={`font-semibold ${Number(ep.weight_change_kg) > 0 ? "text-green-400" : Number(ep.weight_change_kg) < 0 ? "text-red-400" : "text-neutral-400"}`}>
                            {Number(ep.weight_change_kg) > 0 ? "+" : ""}{ep.weight_change_kg} kg
                          </span>
                        ) : ep.reps_change != null ? (
                          <span className={`font-semibold ${ep.reps_change > 0 ? "text-green-400" : ep.reps_change < 0 ? "text-red-400" : "text-neutral-400"}`}>
                            {ep.reps_change > 0 ? "+" : ""}{ep.reps_change} reps
                          </span>
                        ) : (
                          <span className="text-neutral-500">{ep.sessions_count} logs</span>
                        )}
                        <p className="text-[10px] text-neutral-600 mt-0.5">{ep.sessions_count} session{ep.sessions_count !== 1 ? "s" : ""}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PRs */}
            {strength.prs_in_period.length > 0 && (
              <div className="mt-4 pt-3 border-t border-neutral-800">
                <p className="text-xs text-neutral-500 uppercase tracking-wide mb-2">PRs in period ({strength.total_prs_in_period})</p>
                <div className="space-y-1.5">
                  {strength.prs_in_period.slice(0, 5).map((pr: PRRecord, i: number) => (
                    <div key={i} className="flex justify-between text-sm">
                      <span className="text-neutral-300">{pr.exercise_name}</span>
                      <span className="text-neutral-500">{pr.pr_type === 'max_weight_kg' ? `${pr.value} kg` : pr.pr_type === 'max_reps' ? `${Number(pr.value).toFixed(0)} reps` : `${pr.value}`}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── RECOVERY + ACTIVITY + HYDRATION GRID ─────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* RECOVERY */}
        <Card>
          <CardHeader><CardTitle className="text-base">Recovery</CardTitle></CardHeader>
          <CardContent>
            {recovery.days_logged === 0 ? (
              <p className="text-sm text-neutral-500">No recovery data in this period.</p>
            ) : (
              <div className="space-y-3">
                <StatCard label="Sleep" value={fmtSleep(recovery.avg_sleep_minutes)} sub={recovery.avg_sleep_quality != null ? `Quality: ${recovery.avg_sleep_quality}/5` : undefined} />
                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Energy" value={recovery.avg_energy != null ? `${recovery.avg_energy}/10` : "—"} />
                  <StatCard label="Soreness" value={recovery.avg_soreness != null ? `${recovery.avg_soreness}/10` : "—"} />
                  <StatCard label="Stress" value={recovery.avg_stress != null ? `${recovery.avg_stress}/10` : "—"} />
                  <StatCard label="Mood" value={recovery.avg_mood != null ? `${recovery.avg_mood}/10` : "—"} />
                </div>
                <p className="text-xs text-neutral-600">{recovery.days_logged}/{period.days} days logged</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ACTIVITY */}
        <Card>
          <CardHeader><CardTitle className="text-base">Activity</CardTitle></CardHeader>
          <CardContent>
            {activity.days_logged === 0 ? (
              <p className="text-sm text-neutral-500">No activity data in this period.</p>
            ) : (
              <div className="space-y-3">
                <StatCard label="Avg Steps/Day" value={activity.avg_steps != null ? Number(activity.avg_steps).toFixed(0) : "—"} />
                <StatCard label="Total Steps" value={activity.total_steps.toLocaleString()} />
                <StatCard label="Avg Active Min" value={activity.avg_active_minutes != null ? `${Number(activity.avg_active_minutes).toFixed(0)} min` : "—"} />
                <p className="text-xs text-neutral-600">{activity.days_logged}/{period.days} days logged</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* HYDRATION */}
        <Card>
          <CardHeader><CardTitle className="text-base">Hydration</CardTitle></CardHeader>
          <CardContent>
            {hydration.days_with_logs === 0 ? (
              <p className="text-sm text-neutral-500">No water data in this period.</p>
            ) : (
              <div className="space-y-3">
                <StatCard
                  label="Avg Daily"
                  value={hydration.avg_daily_water_ml != null ? `${Number(hydration.avg_daily_water_ml).toFixed(0)} ml` : "—"}
                  sub={hydration.target_water_ml != null ? `Target: ${hydration.target_water_ml} ml` : undefined}
                />
                {hydration.target_hit_pct != null && (
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-neutral-400">Target hit rate</span>
                      <span>{hydration.target_hit_days}/{hydration.days_with_logs} days</span>
                    </div>
                    <div className="h-1.5 w-full bg-neutral-800 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-500 rounded-full" style={{ width: `${Math.min(Number(hydration.target_hit_pct), 100)}%` }} />
                    </div>
                  </div>
                )}
                {hydration.highest_day_ml != null && (
                  <p className="text-xs text-neutral-600">
                    Range: {hydration.lowest_day_ml} – {hydration.highest_day_ml} ml
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── ADHERENCE ─────────────────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Adherence</CardTitle>
            <p className="text-xs text-neutral-500 mt-1">{adherence.definition}</p>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <AdherenceBar label="Training" pct={adherence.workout_pct} color="bg-yellow-500" />
            <AdherenceBar label="Nutrition" pct={adherence.nutrition_pct} color="bg-orange-500" />
            <AdherenceBar label="Recovery" pct={adherence.recovery_pct} color="bg-indigo-500" />
            <AdherenceBar label="Activity" pct={adherence.activity_pct} color="bg-green-500" />
            <AdherenceBar label="Water" pct={adherence.water_pct} color="bg-blue-500" />
            <AdherenceBar label="Weight" pct={adherence.weight_pct} color="bg-purple-500" />
          </div>
        </CardContent>
      </Card>

      {/* ── OBSERVATIONS ──────────────────────────────────────────────────── */}
      {observations.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Observations</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {observations.map((obs: Observation, i: number) => (
                <div key={i} className={`rounded-lg border p-3 ${severityColor(obs.severity)}`}>
                  <div className="flex items-start gap-2">
                    <span className={`text-xs font-medium uppercase tracking-wide mt-0.5 ${severityBadge(obs.severity)}`}>
                      {obs.category}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-neutral-200">{obs.title}</p>
                      <p className="text-sm text-neutral-400 mt-0.5">{obs.description}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── DATA LIMITATIONS ──────────────────────────────────────────────── */}
      {data_limitations.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base text-neutral-400">Data Limitations</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1">
              {data_limitations.map((lim, i) => (
                <li key={i} className="text-sm text-neutral-500 flex gap-2">
                  <span className="text-neutral-600">•</span>
                  <span>{lim}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* ── EXPORT ────────────────────────────────────────────────────────── */}
      <Card>
        <CardHeader><CardTitle>Export</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-neutral-500 mb-4">
            Copy a formatted report to paste into ChatGPT, or copy the raw analytics JSON for further analysis.
          </p>
          <div className="flex flex-wrap gap-3">
            <CopyButton
              text={chatGPTReport}
              label="Copy ChatGPT Report"
            />
            <CopyButton
              text={rawJson}
              label="Copy Raw Analytics JSON"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
