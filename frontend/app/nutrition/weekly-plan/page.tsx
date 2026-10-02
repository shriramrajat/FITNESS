"use client"

import * as React from "react"
import Link from "next/link"
import {
  nutritionApi,
  WeeklyPlanResponse,
  WeeklyPlanDaySummary,
  WeeklyPlanDaySlot,
  WeeklyPlanOption,
  QuickMeal,
  SLOT_LABELS,
} from "@/lib/api/nutrition"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Modal } from "@/components/ui/modal"
import {
  CalendarDays,
  Utensils,
  Plus,
  Trash2,
  Zap,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Shuffle,
} from "lucide-react"

const TODAY_IDX = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1 // ISO mon=0
const TODAY_DATE = getLocalDateString()

const OPTION_COLORS: Record<string, string> = {
  A: "bg-emerald-950/80 border-emerald-700 text-emerald-400",
  B: "bg-blue-950/80 border-blue-700 text-blue-400",
  C: "bg-violet-950/80 border-violet-700 text-violet-400",
}

const OPTION_SELECT_COLORS: Record<string, string> = {
  A: "bg-emerald-600 hover:bg-emerald-500 text-white",
  B: "bg-blue-600 hover:bs-blue-500 text-white",
  C: "bg-violet-600 hover:bs-violet-500 text-white",
}

type OptKey = "A" | "B" | "C"

export default function WeeklyPlanPage() {
  const [plan, setPlan] = React.useState<WeeklyPlanResponse | null>(null)
  const [quickMeals, setQuickMeals] = React.useState<QuickMeal[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null)

  // Selected option per day for today's logging
  const [todaySelection, setTodaySelection] = React.useState<Record<string, OptKey>>({})

  // Edit modal state
  const [editModal, setEditModal] = React.useState<{
    weekday: number
    slot_key: string
    option_key: OptKey
    currentId: number | null
  } | null>(null)
  const [selectedQmId, setSelectedQmId] = React.useState<number | "">("")

  const loadData = React.useCallback(async () => {
    try {
      const [p, qm] = await Promise.all([
        nutritionApi.getWeeklyPlan(),
        nutritionApi.getQuickMeals(),
      ])
      setPlan(p)
      setQuickMeals(qm)
      setError(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load weekly plan.")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  const handleUpsertOption = async () => {
    if (!editModal || !selectedQmId || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await nutritionApi.upsertWeeklyPlanOption({
        weekday: editModal.weekday,
        slot_key: editModal.slot_key,
        option_key: editModal.option_key,
        quick_meal_id: Number(selectedQmId),
      })
      await loadData()
      setEditModal(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save option.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteOption = async (optionId: number) => {
    setSubmitting(true)
    setError(null)
    try {
      await nutritionApi.deleteWeeklyPlanOption(optionId)
      await loadData()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to remove option.")
    } finally {
      setSubmitting(false)
    }
  }

  // Log todays selected options as real meals
  const handleLogToday = async () => {
    if (!plan || submitting) return
    const todayDay = plan.days.find(d => d.weekday === TODAY_IDX)
    if (!todayDay) return

    setSubmitting(true)
    setError(null)
    let logged = 0

    try {
      for (const slot of todayDay.slots) {
        const optKey = todaySelection[slot.slot_key] || "A"
        const opt = slot.options[optKey as OptKey]
        if (opt?.quick_meal_id) {
          await nutritionApi.logQuickMeal(opt.quick_meal_id, { date: TODAY_DATE })
          logged++
        }
      }
      setSuccessMsg(`${logged} meal${logged === 1 ? "" : "s"} logged to today.`)
      setTodaySelection({})
      setTimeout(() => setSuccessMsg(null), 4000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log meals.")
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h -10 w-1/3" />
        <Skeleton className="h-56 w-full" />
      </div>
    )
  }

  const todayPlan = plan?.days.find(d => d.weekday === TODAY_IDX)
  const hasTodayPlan = todayPlan ? todayPlan.slots.some(s =>
    Object.values(s.options).some(o => o !== null)
  ) : false

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-12">

      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/nutrition" className="text-neutral-400 hover:text-white transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Weekly Meal Plan</h1>
            <p className="text-xs text-neutral-400">Schedule A/B/C options for each day and slot</p>
          </div>
        </div>

        {hasTodayPlan && (
          <Button
            onClick={handleLogToday}
            disabled={submitting}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
          >
            <Utensils className="h-3.5 w-3.5 mr-1.5" />
            {submitting ? "Logging..." : "LOG TODAY"}
          </Button>
        )}
      </div>

      {/* ERROR / SUCCESS */}
      {error && (
        <div className="p-4 bg-red-950/40 border border-red-800 text-red-200 text-sm rounded-lg flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-jwt-org-4 w-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-xs text-neutral-400 hover:text-white">Dismiss</button>
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-emerald-950/40 border border-emerald-700 text-emerald-300 text-sm rounded-lg flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TODAY's SLOTS WITH A/B/C SELECTOR */}
      {todayPlan && hasTodayPlan && (
        <Card className="border-emerald-900 bg-emerald-950/20 rounded-2xl">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-emerald-400">
                <Utensils className="inline h-4 w-4 mr-2" />
                Today's Plan
              </h2>
              <span className="text-xs text-neutral-400">todayPlan.weekday_name</span>
            </div>
            <div className="space-y-3">
              {todayPlan.slots.map((slot) => {
                const currentKey = todaySelection[slot.slot_key] || "A"
                const currentOpt = slot.options[currentKey as OptKey]
                if (!currentOpt?.quick_meal) return null
                const qm = currentOpt.quick_meal
                const totalCal = qm.totals?.calories ? Math.round(Number(qm.totals.calories)) : null

                return (
                  <div key={slot.slot_key} className="flex items-center justify-between p-3 bg-neutral-950 border border-neutral-800">
                    <div>
                      <div className="text-xs font-medium text-neutral-400">{SLOT_LABELS[slot.slot_key]}</div>
                      <div className="text-sm font-semibold text-white">{qm.name}</div>
                      {totalCal && <span className="text-xs text-orange-400 font-mono">{totalCal} kcal</span>}
                    </div>
                    <div className="flex items-center gap-1">
                      {("ABC").split("").map((k) => (
                        <button
                          key={k}
                          onClick={() => {
                            if (slot.options[k as OptKey]) {
                              setTodaySelection(prev => ({ ...prev, [slot.slot_key]: k as OptKey }))
                            }
                          }}
                          className={`w-7 h-7 rounded-full text-xs font-bold transition-all ${
                            currentKey === k
                              ? OPTION_SELECT_COLORS[k]
                              : slot.options[k as OptKey]
                              ? "bg-neutral-800 hover:bg-neutral-700 text-neutral-300"
                              : "bg-neutral-950 text-neutral-700 cursor-not-allowed"
                          }`}
                          disabled={!slot.options[k as OptKey]}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* WEEKLY GRID */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-white">Week Schedule</h2>
        {plan?.days.map((day) => {
          const isToday = day.weekday === TODAY_IDX
          const hasAnySlots = day.slots.some(s => Object.values(s.options).some(o => o !== null))

          return (
            <Card
              key={day.weekday}
              className={`border-neutral-800 ${isToday ? "bg-neutral-850/40 border-emerald-900" : "bg-neutral-900/40"} rounded-2xl`}
            >
              <CardContent className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <h3 className={`text-sm font-bold ${isToday ? "text-emerald-400" : "text-white"}`}>
                      {day.weekday_name}
                    </h3>
                    {isToday && <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-950 border border-emerald-800 text-emerald-400 rounded">TODAY6</span>}
                    {!hasAnySlots && <span className="text-[10px] text-neutral-500">Empty</span>}
                  </div>
                </div>

                <div className="space-y-2">
                  {day.slots.map((slot) => (
                    <div key={slot.slot_key} className="p-3 bg-neutral-950 border border-neutral-800 rounded-xl">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                          {SLOT_LABELS[slot.slot_key]}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {(["A", "B", "C"] as OptKey[]).map((optionKey) => {
                          const opt = slot.options[optionKey]
                          return (
                            <div key={optionKey} className="flex items-center justify-between">
                              <div className="flex items-center gap-2 flex-1">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${OPTION_COLORS[optionKey]}`}>
                                  {optionKey}
                                </span>
                                {opt?.quick_meal ? (
                                  <span className="text-xs text-white font-medium truncate">
                                    {opt.quick_meal.name}
                                  </span>
                                ) : (
                                  <span className="text-xs text-neutral-600 italic">unassigned</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                {opt?.quick_meal?.totals?.calories && (
                                  <span className="text-[11px] font-mono text-orange-400 mr-2">
                                    {Math.round(Number(opt.quick_meal.totals.calories))} kcal
                                  </span>
                                )}
                                <button
                                  onClick={() => {
                                    setSelectedQmId(opt?.quick_meal_id || "")
                                    setEditModal({
                                      weekday: day.weekday,
                                      slot_key: slot.slot_key,
                                      option_key: optionKey,
                                      currentId: opt?.id || null,
                                    })
                                  }}
                                  className="p-1.5 rounded hover:bg-neutral-800 text-neutral-500 hover:text-white transition-colors"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                                {opt?.id && (
                                  <button
                                    onClick={() => opt.id && handleDeleteOption(opt.id)}
                                    className="p-1.5 rounded hover:bg-red-950/40 text-neutral-500 hover:text-red-400 transition-colors"
                                    disabled={submitting}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* EDIT OPTION MODAL */}
      <Modal
        isOpen={editModal !== null}
        onClose={() => setEditModal(null)}
        title={editModal ? `Assign Option ${editModal.option_key} - ${SLOT_LABELS[editModal.slot_key]}` : ""}
      >
        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">
              Select Saved Meal Template
            </label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              value={selectedQmId}
              onChange={(e) => setSelectedQmId(e.target.value === "" ? "" : Number(e.target.value))}
            >
              <option value="">Select a saved meal...</option>
              {quickMeals.map((qm) => (
                <option key={qm.id} value={qm.id}>
                  {qm.name} ({qm.meal_type})
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditModal(null)} className="text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleUpsertOption}
              disabled={submitting || !selectedQmId}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              {submitting ? "Saving..." : "ASSIGN"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
