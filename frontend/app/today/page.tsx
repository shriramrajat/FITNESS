"use client"

import * as React from "react"
import Link from "next/link"
import {
  ChevronLeft,
  ChevronRight,
  Droplet,
  Plus,
  Moon,
  Dumbbell,
  Utensils,
  Scale,
  ArrowRight,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Settings,
} from "lucide-react"
import { getLocalDateString, addDays, formatDisplayDate } from "@/lib/date"
import { todayApi } from "@/lib/api/today"
import { TodayResponse } from "@/lib/types"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ProgressBar } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { CheckinModal } from "@/components/today/checkin-modal"

function formatGoal(goalStr?: string | null): string {
  if (!goalStr) return "Maintenance"
  switch (goalStr) {
    case "fat_loss":
      return "Fat Loss"
    case "muscle_gain":
      return "Muscle Gain"
    case "body_recomposition":
      return "Body Recomposition"
    case "maintenance":
      return "Maintenance"
    default:
      return goalStr.replace(/_/g, " ")
  }
}

export default function TodayPage() {
  const [date, setDate] = React.useState(getLocalDateString())
  const [data, setData] = React.useState<TodayResponse | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [isCheckinOpen, setIsCheckinOpen] = React.useState(false)
  const [waterSubmitting, setWaterSubmitting] = React.useState(false)

  const loadData = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await todayApi.getTodayDashboard(date)
      setData(result)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to connect to Fitness OS backend.")
    } finally {
      setLoading(false)
    }
  }, [date])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])

  const handlePrevDay = () => setDate(d => addDays(d, -1))
  const handleNextDay = () => setDate(d => addDays(d, 1))
  const handleToday = () => setDate(getLocalDateString())

  const isToday = date === getLocalDateString()

  // Quick Water Add (Persists explicit `date`)
  const handleAddWater = async (ml: number) => {
    if (waterSubmitting) return
    setWaterSubmitting(true)
    setError(null)
    try {
      await todayApi.checkIn(date, { water_amount_ml: ml })
      await loadData()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log water intake.")
    } finally {
      setWaterSubmitting(false)
    }
  }

  // Derive Deterministic "What To Do Next"
  const getNextAction = () => {
    if (!data) return null
    const { body, workout, recovery, water, nutrition, completion } = data

    if (body.canonical_weight_kg === null) {
      return {
        label: "Log today's body weight",
        actionText: "Log Weight",
        href: "/settings",
        openModal: true,
      }
    }
    if (!workout?.completed) {
      return {
        label: workout ? "Continue today's workout" : "Start today's workout",
        actionText: workout ? "Continue Workout" : "Start Workout",
        href: "/workout",
        openModal: false,
      }
    }
    if (!recovery) {
      return {
        label: "Log your recovery & sleep",
        actionText: "Log Recovery",
        href: "/recovery",
        openModal: false,
      }
    }
    if (water.target_ml && water.total_ml < water.target_ml) {
      const needed = water.target_ml - water.total_ml
      const quickMl = needed >= 500 ? 500 : 250
      return {
        label: `Hydrate: Log ${quickMl} ml water`,
        actionText: `+${quickMl} ml`,
        onQuickWater: () => handleAddWater(quickMl),
        openModal: false,
      }
    }
    if (!nutrition || nutrition.meal_count === 0) {
      return {
        label: "Log your meals for today",
        actionText: "Log Food",
        href: "/nutrition",
        openModal: false,
      }
    }
    if (completion.completed_count >= completion.total_count) {
      return {
        label: "All daily targets logged for today! Great job.",
        actionText: null,
      }
    }
    return null
  }

  const nextStep = getNextAction()

  if (loading && !data) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto animate-pulse">
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4 max-w-md mx-auto text-center">
        <AlertCircle className="h-10 w-10 text-red-400" />
        <p className="text-red-300 text-sm font-medium">{error}</p>
        <Button onClick={loadData} className="bg-neutral-800 hover:bg-neutral-700 text-white">
          <RotateCcw className="h-4 w-4 mr-2" /> Retry
        </Button>
      </div>
    )
  }

  // Domain targets / values
  const calConsumed = Math.round(data?.nutrition?.calories ?? data?.nutrition?.total_calories ?? 0)
  const calTarget = data?.nutrition?.calorie_target ?? data?.nutrition?.target_calories ?? data?.profile?.daily_calorie_target ?? null

  const protConsumed = Math.round(data?.nutrition?.protein_g ?? data?.nutrition?.total_protein_g ?? 0)
  const protTarget = data?.nutrition?.protein_target_g ?? data?.profile?.daily_protein_target_g ?? null

  const carbsConsumed = Math.round(data?.nutrition?.carbs_g ?? data?.nutrition?.total_carbs_g ?? 0)
  const fatConsumed = Math.round(data?.nutrition?.fat_g ?? data?.nutrition?.total_fat_g ?? 0)

  const waterTotal = data?.water?.total_ml ?? 0
  const waterTarget = data?.water?.target_ml ?? data?.profile?.daily_water_target_ml ?? null

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-24 px-4 sm:px-6 animate-in fade-in duration-300">
      
      {/* HEADER & DATE CONTROLS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-800/80">
        <div>
          <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest block">FITNESS OS</span>
          <h1 className="text-2xl font-bold tracking-tight text-white">TODAY</h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-lg p-1">
            <Button variant="ghost" size="icon" onClick={handlePrevDay} className="h-8 w-8 text-neutral-400 hover:text-white">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="text-xs font-semibold text-white px-3 min-w-[130px] text-center">
              {formatDisplayDate(date)}
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleNextDay}
              disabled={date >= getLocalDateString()}
              className="h-8 w-8 text-neutral-400 hover:text-white disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {!isToday && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleToday}
              className="h-10 text-xs border-neutral-800 text-indigo-400 hover:bg-neutral-900"
            >
              Today
            </Button>
          )}

          <Button
            onClick={() => setIsCheckinOpen(true)}
            size="sm"
            className="h-10 bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-4 shadow-md shadow-indigo-950/50"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Check In
          </Button>
        </div>
      </div>

      {/* ERROR ALERT (Non-blocking) */}
      {error && (
        <div className="flex items-center justify-between bg-red-950/50 border border-red-800 text-red-300 px-5 py-4 rounded-xl text-xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={loadData} className="h-7 text-xs text-red-300 hover:text-white">
            Retry
          </Button>
        </div>
      )}

      {/* DETERMINISTIC WHAT TO DO NEXT BANNER */}
      {nextStep && (
        <div className="bg-gradient-to-r from-indigo-950/60 via-neutral-900 to-neutral-900 border border-indigo-900/60 rounded-2xl p-5 flex items-center justify-between gap-4 shadow-md">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-indigo-900/40 text-indigo-400 shrink-0">
              <ArrowRight className="h-4 w-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider block">NEXT ACTION</span>
              <p className="text-xs font-semibold text-white mt-0.5">{nextStep.label}</p>
            </div>
          </div>

          {nextStep.actionText && (
            nextStep.onQuickWater ? (
              <Button
                size="sm"
                onClick={nextStep.onQuickWater}
                disabled={waterSubmitting}
                className="h-9 text-xs bg-indigo-600 hover:bg-indigo-500 text-white shrink-0 font-medium px-4"
              >
                {nextStep.actionText}
              </Button>
            ) : nextStep.openModal ? (
              <Button
                size="sm"
                onClick={() => setIsCheckinOpen(true)}
                className="h-9 text-xs bg-indigo-600 hover:bg-indigo-500 text-white shrink-0 font-medium px-4"
              >
                {nextStep.actionText}
              </Button>
            ) : (
              <Link href={nextStep.href || "#"}>
                <Button size="sm" className="h-9 text-xs bg-indigo-600 hover:bg-indigo-500 text-white shrink-0 font-medium px-4">
                  {nextStep.actionText}
                </Button>
              </Link>
            )
          )}
        </div>
      )}

      {/* MAIN COMMAND CENTER CARDS GRID */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* 1. BODY SNAPSHOT */}
          <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl">
            <CardContent className="p-5 sm:p-7 flex flex-col justify-between h-full space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3 mb-2">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                  <Scale className="h-4 w-4" />
                  <span>BODY SNAPSHOT</span>
                </div>
                {data.profile?.primary_goal && (
                  <span className="text-[10px] uppercase font-bold bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded">
                    {formatGoal(data.profile.primary_goal)}
                  </span>
                )}
              </div>

              {data.body.canonical_weight_kg ? (
                <div className="flex items-baseline justify-between pt-1">
                  <div>
                    <div className="text-3xl font-bold text-white tracking-tight">
                      {data.body.canonical_weight_kg}{" "}
                      <span className="text-sm font-normal text-neutral-400">kg</span>
                    </div>
                    {data.body.bmi && (
                      <div className="text-xs text-neutral-400 mt-1">
                        BMI: <strong className="text-neutral-200">{data.body.bmi}</strong>
                      </div>
                    )}
                  </div>
                  {data.body.target_weight_kg && (
                    <div className="text-right">
                      <span className="text-[11px] text-neutral-400 block">Target Weight</span>
                      <span className="text-sm font-semibold text-emerald-300">
                        {data.body.target_weight_kg} kg
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between py-2">
                  <div className="text-xs text-neutral-400 italic">No weight logged today</div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setIsCheckinOpen(true)}
                    className="h-8 text-xs border-emerald-800 text-emerald-300 hover:bg-emerald-950/40"
                  >
                    Log Weight
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. WORKOUT CARD */}
          <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl">
            <CardContent className="p-5 sm:p-7 flex flex-col justify-between h-full space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3 mb-2">
                <div className="flex items-center gap-2 text-yellow-400 font-semibold text-sm">
                  <Dumbbell className="h-4 w-4" />
                  <span>WORKOUT</span>
                </div>
                {data.workout?.completed ? (
                  <span className="text-[10px] uppercase font-bold bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Complete
                  </span>
                ) : data.workout && data.workout.completed === false ? (
                  <span className="text-[10px] uppercase font-bold bg-amber-950 text-amber-400 border border-amber-800 px-2 py-0.5 rounded">
                    In Progress
                  </span>
                ) : (
                  <span className="text-[10px] uppercase font-bold bg-neutral-800 text-neutral-400 px-2 py-0.5 rounded">
                    Today&apos;s Training
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  {data.workout?.completed ? (
                    <div>
                      <div className="text-base font-bold text-white flex items-center gap-1.5">
                        Workout Finished
                      </div>
                      {data.workout.duration_minutes && (
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Duration: <strong className="text-neutral-200">{data.workout.duration_minutes} min</strong>
                        </p>
                      )}
                    </div>
                  ) : data.workout && data.workout.completed === false ? (
                    <div>
                      <div className="text-base font-bold text-amber-300">Active Workout Session</div>
                      <p className="text-xs text-neutral-400 mt-0.5">Session started today</p>
                    </div>
                  ) : (
                    <div>
                      <div className="text-base font-bold text-white">Daily Workout Plan</div>
                      <p className="text-xs text-neutral-400 mt-0.5">Ready to start training</p>
                    </div>
                  )}
                </div>

                <Link href="/workout">
                  <Button
                    size="sm"
                    className={`h-9 text-xs font-bold px-4 ${
                      data.workout?.completed
                        ? "bg-neutral-800 hover:bg-neutral-700 text-white"
                        : data.workout && data.workout.completed === false
                        ? "bg-amber-600 hover:bg-amber-500 text-white shadow-md shadow-amber-950/50 animate-pulse"
                        : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-950/50"
                    }`}
                  >
                    {data.workout?.completed
                      ? "View Workout"
                      : data.workout && data.workout.completed === false
                      ? "CONTINUE WORKOUT"
                      : "START WORKOUT"}
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* 3. NUTRITION CARD */}
          <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl">
            <CardContent className="p-5 sm:p-7 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3 mb-2">
                <div className="flex items-center gap-2 text-orange-400 font-semibold text-sm">
                  <Utensils className="h-4 w-4" />
                  <span>NUTRITION</span>
                </div>
                <div className="flex items-center gap-2">
                  <Link href="/nutrition">
                    <Button variant="ghost" size="sm" className="h-7 text-xs text-orange-400 hover:text-orange-300 hover:bg-orange-950/40 px-2">
                      + LOG FOOD
                    </Button>
                  </Link>
                  <Link href="/nutrition?action=direct">
                    <Button variant="outline" size="sm" className="h-7 text-xs border-neutral-700 text-neutral-300 hover:bg-neutral-800 px-2">
                      LOG MACROS
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="space-y-3.5">
                {/* CALORIES */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-neutral-400 font-medium">Calories</span>
                    <span className="font-semibold text-white">
                      {calConsumed.toLocaleString()}{" "}
                      <span className="text-neutral-500 font-normal">/ {calTarget ? `${calTarget.toLocaleString()} kcal` : "No target"}</span>
                    </span>
                  </div>
                  {calTarget && calTarget > 0 && (
                    <ProgressBar
                      value={calConsumed}
                      max={calTarget}
                      indicatorColor="bg-orange-500"
                      className="h-2"
                    />
                  )}
                </div>

                {/* PROTEIN */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-neutral-400 font-medium">Protein</span>
                    <span className="font-semibold text-white">
                      {protConsumed}{" "}
                      <span className="text-neutral-500 font-normal">/ {protTarget ? `${protTarget} g` : "No target"}</span>
                    </span>
                  </div>
                  {protTarget && protTarget > 0 && (
                    <ProgressBar
                      value={protConsumed}
                      max={protTarget}
                      indicatorColor="bg-red-500"
                      className="h-2"
                    />
                  )}
                </div>

                {/* CARBS & FAT */}
                <div className="flex items-center justify-between text-xs text-neutral-400 pt-2 border-t border-neutral-800/60">
                  <span>Carbs: <strong className="text-neutral-200">{carbsConsumed} g</strong></span>
                  <span>Fat: <strong className="text-neutral-200">{fatConsumed} g</strong></span>
                  <span>Meals: <strong className="text-neutral-200">{data.nutrition?.meal_count ?? 0}</strong></span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 4. RECOVERY CARD */}
          <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl">
            <CardContent className="p-5 sm:p-7 flex flex-col justify-between h-full space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3 mb-2">
                <div className="flex items-center gap-2 text-indigo-400 font-semibold text-sm">
                  <Moon className="h-4 w-4" />
                  <span>RECOVERY</span>
                </div>
                <Link href="/recovery">
                  <Button variant="ghost" size="sm" className="h-7 text-xs text-indigo-400 hover:text-indigo-300 hover:bg-indigo-950/40 px-2">
                    {data.recovery ? "View Recovery →" : "LOG RECOVERY"}
                  </Button>
                </Link>
              </div>

              {data.recovery ? (
                <div className="grid grid-cols-4 gap-2.5 text-center pt-1">
                  <div className="bg-neutral-950/60 p-2.5 rounded-xl border border-neutral-800">
                    <span className="text-[10px] text-neutral-400 block font-medium">Sleep</span>
                    <span className="text-xs font-bold text-white mt-0.5 block">
                      {data.recovery.sleep_duration_minutes
                        ? `${Math.floor(data.recovery.sleep_duration_minutes / 60)}h ${data.recovery.sleep_duration_minutes % 60}m`
                        : "-"}
                    </span>
                  </div>
                  <div className="bg-neutral-950/60 p-2.5 rounded-xl border border-neutral-800">
                    <span className="text-[10px] text-neutral-400 block font-medium">Quality</span>
                    <span className="text-xs font-bold text-indigo-300 mt-0.5 block">
                      {data.recovery.sleep_quality ? `${data.recovery.sleep_quality}/5` : "-"}
                    </span>
                  </div>
                  <div className="bg-neutral-950/60 p-2.5 rounded-xl border border-neutral-800">
                    <span className="text-[10px] text-neutral-400 block font-medium">Energy</span>
                    <span className="text-xs font-bold text-emerald-300 mt-0.5 block">
                      {data.recovery.energy_score ? `${data.recovery.energy_score}/10` : "-"}
                    </span>
                  </div>
                  <div className="bg-neutral-950/60 p-2.5 rounded-xl border border-neutral-800">
                    <span className="text-[10px] text-neutral-400 block font-medium">Stress</span>
                    <span className="text-xs font-bold text-amber-300 mt-0.5 block">
                      {data.recovery.stress_score ? `${data.recovery.stress_score}/10` : "-"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between py-2">
                  <span className="text-xs text-neutral-400 italic">Recovery not logged</span>
                  <Link href="/recovery">
                    <Button size="sm" variant="outline" className="h-8 text-xs border-indigo-800 text-indigo-300 hover:bg-indigo-950/40">
                      Log Recovery
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 5. WATER CARD */}
          <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl md:col-span-2">
            <CardContent className="p-5 sm:p-7 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3 mb-2">
                <div className="flex items-center gap-2 text-blue-400 font-semibold text-sm">
                  <Droplet className="h-4 w-4" />
                  <span>WATER INTAKE</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={waterSubmitting}
                    onClick={() => handleAddWater(250)}
                    className="h-7 px-3 text-xs bg-blue-950 text-blue-200 border border-blue-800 hover:bg-blue-900"
                  >
                    +250 ml
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={waterSubmitting}
                    onClick={() => handleAddWater(500)}
                    className="h-7 px-3 text-xs bg-blue-900 text-white hover:bg-blue-800"
                  >
                    +500 ml
                  </Button>
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between text-xs mb-2">
                  <span className="text-neutral-400 font-medium">Total Logged</span>
                  <span className="text-lg font-bold text-blue-100">
                    {waterTotal >= 1000 ? `${(waterTotal / 1000).toFixed(1)} L` : `${waterTotal} ml`}{" "}
                    <span className="text-xs font-normal text-blue-400">
                      / {waterTarget ? (waterTarget >= 1000 ? `${(waterTarget / 1000).toFixed(1)} L` : `${waterTarget} ml`) : "No target"}
                    </span>
                  </span>
                </div>
                {waterTarget && waterTarget > 0 && (
                  <ProgressBar
                    value={waterTotal}
                    max={waterTarget}
                    indicatorColor="bg-blue-500"
                    className="h-2.5"
                  />
                )}
              </div>
            </CardContent>
          </Card>

          {/* 6. DAILY COMPLETION CHECKLIST (Compact Secondary) */}
          <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl md:col-span-2">
            <CardContent className="p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">DAILY CHECKLIST</h3>
                  <span className="text-xs font-bold text-emerald-400 bg-emerald-950 border border-emerald-800 px-2 py-0.5 rounded">
                    {Math.round(Number(data.completion.completion_percent))}%
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-1">
                  {data.completion.completed_count} of {data.completion.total_count} core domains logged for {formatDisplayDate(date)}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-mono flex items-center gap-1.5 ${data.completion.items.weight ? "bg-emerald-950/80 text-emerald-300 border border-emerald-800" : "bg-neutral-950 text-neutral-500 border border-neutral-800"}`}>
                  {data.completion.items.weight ? "✓" : "—"} Weight
                </span>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-mono flex items-center gap-1.5 ${data.completion.items.nutrition ? "bg-orange-950/80 text-orange-300 border border-orange-800" : "bg-neutral-950 text-neutral-500 border border-neutral-800"}`}>
                  {data.completion.items.nutrition ? "✓" : "—"} Nutrition
                </span>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-mono flex items-center gap-1.5 ${data.completion.items.recovery ? "bg-indigo-950/80 text-indigo-300 border border-indigo-800" : "bg-neutral-950 text-neutral-500 border border-neutral-800"}`}>
                  {data.completion.items.recovery ? "✓" : "—"} Recovery
                </span>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-mono flex items-center gap-1.5 ${data.completion.items.water ? "bg-blue-950/80 text-blue-300 border border-blue-800" : "bg-neutral-950 text-neutral-500 border border-neutral-800"}`}>
                  {data.completion.items.water ? "✓" : "—"} Water
                </span>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-mono flex items-center gap-1.5 ${data.completion.items.activity ? "bg-teal-950/80 text-teal-300 border border-teal-800" : "bg-neutral-950 text-neutral-500 border border-neutral-800"}`}>
                  {data.completion.items.activity ? "✓" : "—"} Activity
                </span>
              </div>
            </CardContent>
          </Card>

        </div>
      )}

      {/* QUICK ACTIONS BAR (Fixed Mobile & Desktop Friendly) */}
      <div className="fixed bottom-0 left-0 right-0 bg-neutral-950/90 backdrop-blur-md border-t border-neutral-800 py-2.5 px-4 z-40">
        <div className="max-w-4xl mx-auto flex items-center justify-around gap-2">
          <Link href="/workout" className="flex-1">
            <Button variant="ghost" size="sm" className="w-full h-10 flex flex-col items-center justify-center text-[10px] text-neutral-300 hover:text-white hover:bg-neutral-800">
              <Dumbbell className="h-4 w-4 text-yellow-400 mb-0.5" />
              <span>Workout</span>
            </Button>
          </Link>
          <Link href="/nutrition" className="flex-1">
            <Button variant="ghost" size="sm" className="w-full h-10 flex flex-col items-center justify-center text-[10px] text-neutral-300 hover:text-white hover:bg-neutral-800">
              <Utensils className="h-4 w-4 text-orange-400 mb-0.5" />
              <span>Food</span>
            </Button>
          </Link>
          <Link href="/recovery" className="flex-1">
            <Button variant="ghost" size="sm" className="w-full h-10 flex flex-col items-center justify-center text-[10px] text-neutral-300 hover:text-white hover:bg-neutral-800">
              <Moon className="h-4 w-4 text-indigo-400 mb-0.5" />
              <span>Recovery</span>
            </Button>
          </Link>
          <button
            onClick={() => handleAddWater(250)}
            disabled={waterSubmitting}
            className="flex-1 flex flex-col items-center justify-center text-[10px] text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-md py-1"
          >
            <Droplet className="h-4 w-4 text-blue-400 mb-0.5" />
            <span>+250ml Water</span>
          </button>
          <Link href="/settings" className="flex-1">
            <Button variant="ghost" size="sm" className="w-full h-10 flex flex-col items-center justify-center text-[10px] text-neutral-300 hover:text-white hover:bg-neutral-800">
              <Settings className="h-4 w-4 text-neutral-400 mb-0.5" />
              <span>Settings</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* CHECKIN MODAL */}
      <CheckinModal
        isOpen={isCheckinOpen}
        onClose={() => setIsCheckinOpen(false)}
        date={date}
        onSuccess={loadData}
      />
    </div>
  )
}
