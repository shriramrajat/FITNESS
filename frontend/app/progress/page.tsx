"use client"

import * as React from "react"
import { progressApi, ProgressSummaryResponse, WeightTrendResponse, WeightTrendDay } from "@/lib/api/progress"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

export default function ProgressPage() {
  const [summary, setSummary] = React.useState<ProgressSummaryResponse | null>(null)
  const [trend, setTrend] = React.useState<WeightTrendResponse | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const loadData = React.useCallback(async () => {
    try {
      const date = getLocalDateString()
      const [sumData, trendData] = await Promise.all([
        progressApi.getSummary(date),
        progressApi.getWeightTrend(30),
      ])
      setSummary(sumData)
      setTrend(trendData)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load progress data.")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])

  if (loading || !summary || !trend) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/4" />
        <Skeleton className="h-64 w-full" />
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <p className="text-red-400">{error}</p>
      </div>
    )
  }

  // Format trend data for recharts — reversed so oldest is leftmost
  const chartData = [...trend.trend].reverse().map((d: WeightTrendDay) => ({
    date: new Date(d.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    weight: d.daily_weight ? Number(d.daily_weight) : null,
    avg: d.rolling_average_7d ? Number(d.rolling_average_7d) : null,
  }))

  const validWeights = chartData.map(d => d.weight).filter((w): w is number => w !== null)
  const minWeight = validWeights.length > 0 ? Math.floor(Math.min(...validWeights) - 2) : 0
  const maxWeight = validWeights.length > 0 ? Math.ceil(Math.max(...validWeights) + 2) : 100

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <h1 className="text-2xl font-bold tracking-tight">Progress Analytics</h1>

      {/* CHART */}
      <Card>
        <CardHeader>
          <CardTitle>30-Day Weight Trend</CardTitle>
        </CardHeader>
        <CardContent>
          {validWeights.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-neutral-500">
              No weight data logged in the last 30 days.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                  <XAxis dataKey="date" stroke="#525252" fontSize={12} tickMargin={10} minTickGap={20} />
                  <YAxis domain={[minWeight, maxWeight]} stroke="#525252" fontSize={12} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#171717', border: '1px solid #262626', borderRadius: '8px' }}
                    itemStyle={{ color: '#e5e5e5' }}
                  />
                  <Line type="monotone" dataKey="avg" name="7d Avg" stroke="#3b82f6" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="weight" name="Daily" stroke="#525252" strokeWidth={1} strokeDasharray="4 4" dot={{ r: 3, fill: '#737373' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* GOAL */}
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-medium text-neutral-400 mb-4">Goal Progress</h3>
            <div className="space-y-4">
              <div className="flex justify-between items-baseline">
                <span className="text-sm">Current</span>
                <span className="text-xl font-bold">{summary.current_weight_kg ?? '-'} kg</span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-sm">Target</span>
                <span className="text-xl font-bold">{summary.target_weight_kg ?? '-'} kg</span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-sm">30d Change</span>
                <span className={`text-xl font-bold ${Number(summary.weight_change_30d_kg) > 0 ? 'text-red-400' : 'text-green-400'}`}>
                  {summary.weight_change_30d_kg != null
                    ? `${Number(summary.weight_change_30d_kg) > 0 ? '+' : ''}${summary.weight_change_30d_kg} kg`
                    : '-'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ADHERENCE */}
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-medium text-neutral-400 mb-4">30-Day Adherence</h3>
            {summary.adherence_30d ? (
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Workout</span>
                    <span>{summary.adherence_30d.workout_adherence_percent}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-neutral-800 rounded-full overflow-hidden">
                    <div className="h-full bg-yellow-500" style={{ width: `${summary.adherence_30d.workout_adherence_percent}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Nutrition</span>
                    <span>{summary.adherence_30d.nutrition_adherence_percent}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-neutral-800 rounded-full overflow-hidden">
                    <div className="h-full bg-orange-500" style={{ width: `${summary.adherence_30d.nutrition_adherence_percent}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Recovery</span>
                    <span>{summary.adherence_30d.recovery_adherence_percent}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-neutral-800 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500" style={{ width: `${summary.adherence_30d.recovery_adherence_percent}%` }} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-sm text-neutral-500">Not enough data to calculate adherence.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
