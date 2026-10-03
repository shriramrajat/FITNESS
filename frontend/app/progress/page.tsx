"use client"

import * as React from "react"
import Link from "next/link"
import { progressApi, WeightTrendDay, StrengthProgressRecord, GoalProgressResponse, WeightChangeResponse } from "@/lib/api/progress"
import { weightApi, DailyWeightHistoryResponse } from "@/lib/api/weight"
import { workoutApi, Exercise } from "@/lib/api/workout"
import { getLocalDateString } from "@/lib/date"
import { profileApi } from "@/lib/api/profile"
import { getErrorMessage } from "@/lib/api/client"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"

type PeriodDays = 7 | 14 | 30 | 90

const PERIODS: { label: string; days: PeriodDays }[] = [
  { label: "7D", days: 7 },
  { label: "14D", days: 14 },
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
]

function formatWeight(val: number | null | undefined, unit: string = "metric"): string {
  if (val == null) return "—"
  const isImperial = unit === "imperial"
  const numericVal = isImperial ? Number(val) * 2.20462 : Number(val)
  const unitLabel = isImperial ? "lbs" : "kg"
  return `${numericVal.toFixed(1)} ${unitLabel}`
}

function formatWeightChange(val: number | null | undefined, unit: string = "metric"): string {
  if (val == null) return "—"
  const isImperial = unit === "imperial"
  const n = isImperial ? Number(val) * 2.20462 : Number(val)
  const sign = n > 0 ? "+" : ""
  const unitLabel = isImperial ? "lbs" : "kg"
  return `${sign}${n.toFixed(1)} ${unitLabel}`
}

function formatPercent(val: number | null | undefined): string {
  if (val == null) return "—"
  const n = Number(val)
  const sign = n > 0 ? "↑ " : n < 0 ? "↓ " : ""
  return `${sign}${Math.abs(n).toFixed(1)}%`
}

function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "—"
  const parts = dateStr.split("-")
  if (parts.length !== 3) return dateStr
  const year = parseInt(parts[0], 10)
  const month = parseInt(parts[1], 10) - 1
  const day = parseInt(parts[2], 10)
  const d = new Date(year, month, day)
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
}

function StatCard({ label, value, sub, subColor }: { label: string; value: string; sub?: string; subColor?: string }) {
  return (
    <div className="flex flex-col gap-1.5 p-5 sm:p-6 rounded-2xl bg-neutral-900/90 border border-neutral-800/90 shadow-md">
      <span className="text-xs text-neutral-400 font-semibold uppercase tracking-wider">{label}</span>
      <span className="text-2xl sm:text-3xl font-bold tracking-tight text-white">{value}</span>
      {sub && <span className={`text-xs font-semibold ${subColor || "text-neutral-400"}`}>{sub}</span>}
    </div>
  )
}

export default function ProgressPage() {
  const [days, setDays] = React.useState<PeriodDays>(30)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [displayUnit, setDisplayUnit] = React.useState<string>("metric")

  // Data states
  const [goal, setGoal] = React.useState<GoalProgressResponse | null>(null)
  const [change, setChange] = React.useState<WeightChangeResponse | null>(null)
  const [trend, setTrend] = React.useState<WeightTrendDay[]>([])
  const [history, setHistory] = React.useState<DailyWeightHistoryResponse[]>([])
  const [prs, setPrs] = React.useState<StrengthProgressRecord[]>([])
  const [exercises, setExercises] = React.useState<Exercise[]>([])
  const [selectedExerciseId, setSelectedExerciseId] = React.useState<string>("all")

  const loadData = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const todayStr = getLocalDateString()
      const startDate = new Date()
      startDate.setDate(startDate.getDate() - days)
      const startDateStr = getLocalDateString(startDate)

      const [goalRes, changeRes, trendRes, historyRes, strengthRes, exercisesRes, profRes] = await Promise.all([
        progressApi.getGoalProgress(),
        progressApi.getWeightChange(startDateStr, todayStr),
        progressApi.getWeightTrend(),
        weightApi.getWeightHistory(startDateStr, todayStr).then(res => (res ? [...res].reverse() : [])),
        progressApi.getStrengthProgress(undefined, startDateStr, todayStr),
        workoutApi.getExercises(),
        profileApi.getProfile().catch(() => null),
      ])

      setGoal(goalRes)
      setChange(changeRes)
      setTrend(trendRes.trend || [])
      setHistory(historyRes || [])
      setPrs(strengthRes.records || [])
      setExercises(exercisesRes || [])
      if (profRes && profRes.display_unit) {
        setDisplayUnit(profRes.display_unit)
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Couldn't connect to Fitness OS."))
    } finally {
      setLoading(false)
    }
  }, [days])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Derive exercise-specific PR records cleanly using useMemo
  const exercisePrs = React.useMemo(() => {
    if (selectedExerciseId === "all") return prs
    const selectedEx = exercises.find(e => String(e.id) === selectedExerciseId)
    if (!selectedEx) return prs
    return prs.filter(p => p.exercise_name.toLowerCase() === selectedEx.name.toLowerCase())
  }, [selectedExerciseId, prs, exercises])


  // Calculate filtered trend data based on selected days range
  const filteredTrend = React.useMemo(() => {
    if (!trend || trend.length === 0) return []
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)
    const startDateStr = getLocalDateString(startDate)
    return trend.filter(item => item.date >= startDateStr)
  }, [trend, days])

  const latestTrendDay = React.useMemo(() => {
    if (!trend || trend.length === 0) return null
    return trend[trend.length - 1]
  }, [trend])

  const weightValues = React.useMemo(() => {
    return filteredTrend.map(t => t.daily_weight).filter((v): v is number => v != null)
  }, [filteredTrend])

  const yDomain = React.useMemo(() => {
    if (weightValues.length === 0) return [0, 100]
    const min = Math.floor(Math.min(...weightValues) - 2)
    const max = Math.ceil(Math.max(...weightValues) + 2)
    return [min, max]
  }, [weightValues])

  // Loading skeleton
  if (loading) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <div className="flex items-center justify-between">
          <Skeleton className="h-9 w-48" />
          <div className="flex gap-2">
            {PERIODS.map(p => <Skeleton key={p.days} className="h-9 w-12" />)}
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
        <Skeleton className="h-72 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(2)].map((_, i) => <Skeleton key={i} className="h-48 w-full" />)}
        </div>
      </div>
    )
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[350px] gap-4 text-center px-4">
        <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center text-red-400 font-bold text-xl">
          !
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-white">Unable to load progress</h2>
          <p className="text-sm text-neutral-400">{error}</p>
        </div>
        <button
          onClick={() => void loadData()}
          className="mt-2 px-5 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-sm font-medium text-neutral-200 transition-colors border border-neutral-700"
        >
          Retry
        </button>
      </div>
    )
  }

  const currentWeight = goal?.current_weight_kg ?? change?.ending_weight_kg ?? null
  const startingWeight = change?.starting_weight_kg ?? null
  const targetWeight = goal?.target_weight_kg ?? null
  const changeKg = change?.change_kg ?? null
  const changePct = change?.change_percent ?? null
  const remainingKg = goal?.remaining_to_goal_kg ?? null

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16">
      {/* 1. HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800/80 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">PROGRESS</h1>
          <p className="text-sm text-neutral-400 mt-0.5">Track your body, weight trend, and training progress.</p>
        </div>
        <div className="flex gap-1.5 bg-neutral-900/80 p-1.5 rounded-xl border border-neutral-800 self-start sm:self-auto">
          {PERIODS.map(p => (
            <button
              key={p.days}
              id={`period-${p.days}d`}
              onClick={() => setDays(p.days)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                days === p.days
                  ? "bg-yellow-500 text-black shadow-sm"
                  : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/60"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. BODY PROGRESS SUMMARY */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
        <StatCard
          label="CURRENT"
          value={formatWeight(currentWeight, displayUnit)}
        />
        <StatCard
          label="START"
          value={formatWeight(startingWeight, displayUnit)}
        />
        <StatCard
          label="CHANGE"
          value={formatWeightChange(changeKg, displayUnit)}
          sub={changePct != null ? formatPercent(changePct) : undefined}
          subColor={changePct != null && changePct < 0 ? "text-emerald-400" : changePct != null && changePct > 0 ? "text-rose-400" : "text-neutral-400"}
        />
        <StatCard
          label="TARGET"
          value={targetWeight != null ? formatWeight(targetWeight, displayUnit) : "Not set"}
          sub={targetWeight == null ? "Set in Settings" : undefined}
        />
      </div>

      {/* 3. WEIGHT TREND CHART */}
      <Card className="border-neutral-800/90 bg-neutral-900/90 rounded-2xl shadow-lg">
        <CardHeader className="pb-4 border-b border-neutral-800/80 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold text-white">WEIGHT TREND ({days} DAYS)</CardTitle>
            {latestTrendDay && (
              <div className="flex items-center gap-3 text-xs text-neutral-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-500 inline-block" /> Daily Weight
                </span>
                {latestTrendDay.rolling_average_7d != null && (
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block" /> 7D Avg
                  </span>
                )}
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {filteredTrend.length > 0 && weightValues.length > 0 ? (
            <div className="h-64 sm:h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={filteredTrend} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#525252"
                    fontSize={11}
                    tickMargin={8}
                    tickFormatter={(val: string) => {
                      const p = val.split("-")
                      return p.length === 3 ? `${p[1]}/${p[2]}` : val
                    }}
                  />
                  <YAxis domain={yDomain} stroke="#525252" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#171717', border: '1px solid #262626', borderRadius: '8px', fontSize: '12px' }}
                    formatter={(val: unknown) => [val != null ? `${Number(val).toFixed(1)} kg` : "—", ""]}
                    labelFormatter={(label: unknown) => formatDisplayDate(String(label))}
                  />
                  <Line
                    type="monotone"
                    dataKey="daily_weight"
                    name="Daily Weight"
                    stroke="#eab308"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#eab308' }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="rolling_average_7d"
                    name="7D Rolling Avg"
                    stroke="#60a5fa"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-sm font-medium text-neutral-300">No weight data yet.</p>
              <p className="text-xs text-neutral-500 mt-1">Log your first weight to start tracking progress.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. ROLLING AVERAGES */}
      {latestTrendDay && (latestTrendDay.rolling_average_7d != null || latestTrendDay.rolling_average_14d != null || latestTrendDay.rolling_average_30d != null) && (
        <Card className="border-neutral-800 bg-neutral-950">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-neutral-400">ROLLING AVERAGES</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-lg bg-neutral-900/40 border border-neutral-800">
                <span className="text-[11px] text-neutral-500 uppercase font-medium block">7-Day Avg</span>
                <span className="text-base sm:text-lg font-bold text-white mt-0.5 block">{formatWeight(latestTrendDay.rolling_average_7d, displayUnit)}</span>
              </div>
              <div className="p-3 rounded-lg bg-neutral-900/40 border border-neutral-800">
                <span className="text-[11px] text-neutral-500 uppercase font-medium block">14-Day Avg</span>
                <span className="text-base sm:text-lg font-bold text-white mt-0.5 block">{formatWeight(latestTrendDay.rolling_average_14d, displayUnit)}</span>
              </div>
              <div className="p-3 rounded-lg bg-neutral-900/40 border border-neutral-800">
                <span className="text-[11px] text-neutral-500 uppercase font-medium block">30-Day Avg</span>
                <span className="text-base sm:text-lg font-bold text-white mt-0.5 block">{formatWeight(latestTrendDay.rolling_average_30d, displayUnit)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 6. TARGET PROGRESS */}
      <Card className="border-neutral-800/90 bg-neutral-900/90 rounded-2xl shadow-lg">
        <CardHeader className="pb-4 border-b border-neutral-800/80 mb-6">
          <CardTitle className="text-base font-semibold text-white">TARGET PROGRESS</CardTitle>
        </CardHeader>
        <CardContent className="p-5 sm:p-7 pt-0">
          {targetWeight != null ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-neutral-400 font-medium">Starting: {formatWeight(startingWeight, displayUnit)}</span>
                <span className="text-yellow-400 font-semibold">Current: {formatWeight(currentWeight, displayUnit)}</span>
                <span className="text-neutral-400 font-medium">Target: {formatWeight(targetWeight, displayUnit)}</span>
              </div>
              
              {/* Progress visual bar */}
              <div className="relative h-3 w-full bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
                <div
                  className="h-full bg-yellow-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, goal?.progress_percent != null ? Number(goal.progress_percent) : 0))}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-neutral-400">
                  {changeKg != null ? `${Math.abs(Number(changeKg)).toFixed(1)} kg ${Number(changeKg) < 0 ? "lost" : "gained"}` : "—"}
                </span>
                <span className="text-neutral-200 font-semibold">
                  {remainingKg != null ? (
                    Number(remainingKg) > 0
                      ? `${Number(remainingKg).toFixed(1)} kg to lose`
                      : Number(remainingKg) < 0
                      ? `${Math.abs(Number(remainingKg)).toFixed(1)} kg to gain`
                      : "Target weight reached!"
                  ) : "—"}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-xl bg-neutral-950/60 border border-neutral-800">
              <div className="space-y-1 text-center sm:text-left">
                <p className="text-sm font-semibold text-white">Set a target weight in Settings.</p>
                <p className="text-xs text-neutral-400">Establish a target to track your remaining journey progress.</p>
              </div>
              <Link
                href="/settings"
                className="px-4 py-2 rounded-lg bg-yellow-500 hover:bg-yellow-400 text-black font-semibold text-xs transition-colors shrink-0 shadow-sm"
              >
                Go to Settings
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 7. WEIGHT HISTORY */}
      <Card className="border-neutral-800/90 bg-neutral-900/90 rounded-2xl shadow-lg">
        <CardHeader className="pb-4 border-b border-neutral-800/80 mb-6">
          <CardTitle className="text-base font-semibold text-white">WEIGHT HISTORY</CardTitle>
        </CardHeader>
        <CardContent className="p-5 sm:p-7 pt-0">
          {history.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-800 text-xs uppercase tracking-wider text-neutral-400">
                    <th className="py-3 px-4 font-semibold">Date</th>
                    <th className="py-3 px-4 font-semibold text-right">Canonical Weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/60">
                  {history.slice(0, 15).map((row) => (
                    <tr key={row.date} className="hover:bg-neutral-800/30 transition-colors">
                      <td className="py-3 px-4 text-neutral-300 font-medium">{formatDisplayDate(row.date)}</td>
                      <td className="py-3 px-4 text-right font-bold text-white">{formatWeight(row.weight_kg, displayUnit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {history.length > 15 && (
                <p className="text-xs text-neutral-500 text-center mt-4">Showing 15 most recent entries.</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-neutral-500 py-6 text-center">No weight entries logged yet.</p>
          )}
        </CardContent>
      </Card>

      {/* 8 & 9. TRAINING PROGRESS & PERSONAL RECORDS */}
      <Card className="border-neutral-800/90 bg-neutral-900/90 rounded-2xl shadow-lg">
        <CardHeader className="pb-4 border-b border-neutral-800/80 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold text-white">PERSONAL RECORDS & PROGRESS</CardTitle>
            {exercises.length > 0 && (
              <select
                value={selectedExerciseId}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
                className="bg-neutral-950 text-xs font-semibold text-neutral-200 border border-neutral-700/80 rounded-lg px-3.5 py-2 focus:outline-none focus:border-yellow-500"
              >
                <option value="all">All Exercises</option>
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-6 sm:p-7 pt-0">
          {exercisePrs.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {exercisePrs.map((pr, i) => (
                <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-neutral-950/60 border border-neutral-800">
                  <div className="space-y-1">
                    <span className="text-sm font-bold text-white block">{pr.exercise_name}</span>
                    <span className="text-[11px] text-neutral-400 block">{formatDisplayDate(pr.achieved_on)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-yellow-400 block">
                      {pr.pr_type === "max_weight_kg" || pr.pr_type === "weight" ? `${pr.value} kg` : pr.pr_type === "max_reps" ? `${pr.value} reps` : `${pr.value}`}
                    </span>
                    <span className="text-[10px] text-neutral-500 uppercase tracking-wide block font-semibold">{pr.pr_type}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-sm font-medium text-neutral-300">Complete your first workout to see training progress.</p>
              <p className="text-xs text-neutral-500 mt-1">PR records automatically update when workouts are completed.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

