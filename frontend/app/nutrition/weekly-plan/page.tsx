"use client"

import * as React from "react"
import Link from "next/link"
import {
  nutritionApi,
  Food,
  WeeklyPlanResponse,
  WeeklyPlanDaySummary,
  WeeklyPlanDaySlot,
  WeeklyPlanOption,
  QuickMeal,
  SLOT_LABELS,
  RecipeMultiplierResponse,
} from "@/lib/api/nutrition"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Modal } from "@/components/ui/modal"
import { MealTemplateModal } from "@/components/nutrition/MealTemplateModal"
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
  Copy,
  Scale,
  Sparkles,
  Info,
  ChevronRight,
  RefreshCcw,
  BookOpen,
  Layers,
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
  B: "bg-blue-600 hover:bg-blue-500 text-white",
  C: "bg-violet-600 hover:bg-violet-500 text-white",
}

type OptKey = "A" | "B" | "C"

export default function WeeklyPlanPage() {
  const [plan, setPlan] = React.useState<WeeklyPlanResponse | null>(null)
  const [quickMeals, setQuickMeals] = React.useState<QuickMeal[]>([])
  const [foods, setFoods] = React.useState<Food[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null)

  // Selected day for detailed view (default: today's weekday 0..6)
  const [activeWeekday, setActiveWeekday] = React.useState<number>(TODAY_IDX)

  // Session-based temporary option selection per slot for active day
  const [tempSelection, setTempSelection] = React.useState<Record<string, OptKey>>({})

  // Edit Option Modal
  const [editModal, setEditModal] = React.useState<{
    weekday: number
    slot_key: string
    option_key: OptKey
    currentId: number | null
  } | null>(null)
  const [selectedQmId, setSelectedQmId] = React.useState<number | "">("")

  // Meal Template Builder Modal State
  const [templateModalOpen, setTemplateModalOpen] = React.useState(false)
  const [editingQuickMeal, setEditingQuickMeal] = React.useState<QuickMeal | null>(null)

  // Meal Preview & Recipe Multiplier Modal
  const [previewQm, setPreviewQm] = React.useState<QuickMeal | null>(null)
  const [multiplier, setMultiplier] = React.useState<number>(1.0)
  const [servings, setServings] = React.useState<number>(1)
  const [scaledResult, setScaledResult] = React.useState<RecipeMultiplierResponse | null>(null)
  const [previewLoading, setPreviewLoading] = React.useState<boolean>(false)

  // Copy Day Modal
  const [copySourceDay, setCopySourceDay] = React.useState<number | null>(null)
  const [copyTargetDay, setCopyTargetDay] = React.useState<number>(0)

  const loadData = React.useCallback(async () => {
    try {
      const [p, qm, fList] = await Promise.all([
        nutritionApi.getWeeklyPlan(),
        nutritionApi.getQuickMeals(),
        nutritionApi.getFoods(),
      ])
      setPlan(p)
      setQuickMeals(qm)
      setFoods(fList)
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

  // Upsert option in weekly plan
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
      setSuccessMsg("Weekly plan option assigned successfully!")
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save option.")
    } finally {
      setSubmitting(false)
    }
  }

  // Delete option from weekly plan
  const handleDeleteOption = async (optionId: number) => {
    setSubmitting(true)
    setError(null)
    try {
      await nutritionApi.deleteWeeklyPlanOption(optionId)
      await loadData()
      setSuccessMsg("Option assignment removed.")
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to remove option.")
    } finally {
      setSubmitting(false)
    }
  }

  // Preview & Scale Quick Meal
  const handleOpenPreview = async (qm: QuickMeal) => {
    setPreviewQm(qm)
    setMultiplier(1.0)
    setServings(1)
    setScaledResult(null)
    setPreviewLoading(true)
    try {
      const res = await nutritionApi.getRecipeMultiplier({
        quick_meal_id: qm.id,
        multiplier: 1.0,
        target_servings: 1,
      })
      setScaledResult(res)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to calculate recipe scaling.")
    } finally {
      setPreviewLoading(false)
    }
  }

  // Recalculate Recipe Multiplier when slider/inputs change
  const handleScaleRecipe = async (newMult: number, newServ: number) => {
    if (!previewQm) return
    setMultiplier(newMult)
    setServings(newServ)
    setPreviewLoading(true)
    try {
      const res = await nutritionApi.getRecipeMultiplier({
        quick_meal_id: previewQm.id,
        multiplier: newMult,
        target_servings: newServ,
      })
      setScaledResult(res)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to scale recipe.")
    } finally {
      setPreviewLoading(false)
    }
  }

  // Log today's selection via atomic POST /api/nutrition/log-daily-plan
  const handleLogTodayFast = async () => {
    if (!plan || submitting) return
    const activeDay = plan.days.find((d) => d.weekday === activeWeekday)
    if (!activeDay) return

    setSubmitting(true)
    setError(null)

    // Build selections map: slot_key -> option_key
    const selections: Record<string, string> = {}
    activeDay.slots.forEach((s) => {
      const selectedKey = tempSelection[s.slot_key] || "A"
      selections[s.slot_key] = selectedKey
    })

    try {
      const res = await nutritionApi.logDailyPlan({
        date: TODAY_DATE,
        selections,
      })
      setSuccessMsg(`Logged ${res.logged_meals_count} meal(s) to today's dashboard!`)
      setTimeout(() => setSuccessMsg(null), 4000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log daily plan.")
    } finally {
      setSubmitting(false)
    }
  }

  // Copy Day Plan to Target Day
  const handleCopyDayPlan = async () => {
    if (!plan || copySourceDay === null || submitting) return
    const srcDay = plan.days.find((d) => d.weekday === copySourceDay)
    if (!srcDay) return

    setSubmitting(true)
    setError(null)

    try {
      for (const slot of srcDay.slots) {
        for (const optKey of ["A", "B", "C"] as OptKey[]) {
          const opt = slot.options[optKey]
          if (opt?.quick_meal_id) {
            await nutritionApi.upsertWeeklyPlanOption({
              weekday: copyTargetDay,
              slot_key: slot.slot_key,
              option_key: optKey,
              quick_meal_id: opt.quick_meal_id,
            })
          }
        }
      }
      await loadData()
      setCopySourceDay(null)
      setSuccessMsg(`Copied ${srcDay.weekday_name}'s plan to ${plan.days.find((d) => d.weekday === copyTargetDay)?.weekday_name}!`)
      setTimeout(() => setSuccessMsg(null), 4000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to copy day plan.")
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    )
  }

  const activeDay = plan?.days.find((d) => d.weekday === activeWeekday)
  const activeSelectedTemplateObj = quickMeals.find((qm) => qm.id === Number(selectedQmId))

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      {/* HEADER & TOP NAV */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/nutrition">
            <Button variant="ghost" size="icon" className="h-9 w-9 text-neutral-400 hover:text-white">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <CalendarDays className="h-6 w-6 text-emerald-400" /> Weekly Meal Planner
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              Structured 7-day schedule with A/B/C options and recipe scaling
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingQuickMeal(null)
              setTemplateModalOpen(true)
            }}
            className="text-xs border-emerald-700/80 text-emerald-400 hover:bg-emerald-950/60 font-semibold"
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> Create Template
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setActiveWeekday(TODAY_IDX)}
            className="text-xs border-neutral-700 hover:bg-neutral-800"
          >
            Jump to Today
          </Button>

          <Button
            onClick={handleLogTodayFast}
            disabled={submitting}
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
          >
            <Sparkles className="h-4 w-4 mr-1.5 text-amber-300" /> Log Today&apos;s Selection
          </Button>
        </div>
      </div>

      {/* NOTIFICATIONS */}
      {error && (
        <div className="p-4 bg-red-950/40 border border-red-800 text-red-200 text-sm rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-xs text-neutral-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-emerald-950/60 border border-emerald-700 text-emerald-300 text-xs rounded-xl flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* PHASE 5: CONTEXTUAL WORKFLOW GUIDANCE BANNER */}
      <Card className="border-neutral-800 bg-neutral-950/80 rounded-2xl">
        <CardContent className="p-4 sm:p-5">
          <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Info className="h-4 w-4 text-emerald-400" /> How Weekly Meal Planning Works
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl space-y-1">
              <div className="font-bold text-white flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800 flex items-center justify-center text-[10px]">1</span>
                <span>Create Templates</span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Combine foods (e.g. &quot;Rice, Dal &amp; Eggs&quot;) into reusable meal templates.
              </p>
            </div>

            <div className="p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl space-y-1">
              <div className="font-bold text-white flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-blue-950 text-blue-400 border border-blue-800 flex items-center justify-center text-[10px]">2</span>
                <span>Assign to A/B/C</span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Assign meal templates to Options A, B, or C for each meal slot across 7 days.
              </p>
            </div>

            <div className="p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl space-y-1">
              <div className="font-bold text-white flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-violet-950 text-violet-400 border border-violet-800 flex items-center justify-center text-[10px]">3</span>
                <span>Select for Day</span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Select Option A, B, or C for today or any day without altering saved defaults.
              </p>
            </div>

            <div className="p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl space-y-1">
              <div className="font-bold text-white flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-amber-950 text-amber-400 border border-amber-800 flex items-center justify-center text-[10px]">4</span>
                <span>Log When Eaten</span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Click &quot;Log Today&apos;s Selection&quot; to convert planned meals into real intake.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* DAY SELECTOR TABS */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2 p-1.5 bg-neutral-950 border border-neutral-800 rounded-2xl">
        {plan?.days.map((d) => {
          const isSelected = d.weekday === activeWeekday
          const isToday = d.weekday === TODAY_IDX

          return (
            <button
              key={d.weekday}
              onClick={() => setActiveWeekday(d.weekday)}
              className={`p-2.5 sm:p-3 rounded-xl transition-all flex flex-col items-center justify-center text-center ${
                isSelected
                  ? "bg-emerald-600 text-white shadow-lg font-bold"
                  : "hover:bg-neutral-900 text-neutral-400 hover:text-white"
              }`}
            >
              <span className="text-[10px] sm:text-xs uppercase font-semibold">
                {d.weekday_name.slice(0, 3)}
              </span>
              {isToday && (
                <span
                  className={`text-[9px] uppercase font-bold mt-1 px-1 rounded ${
                    isSelected ? "bg-white/20 text-white" : "bg-emerald-950 text-emerald-400 border border-emerald-800"
                  }`}
                >
                  Today
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* ACTIVE DAY PLAN HEADER */}
      {activeDay && (
        <div className="space-y-6">
          <div className="flex items-center justify-between bg-neutral-900/60 border border-neutral-800 p-4 px-6 rounded-2xl">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <span>{activeDay.weekday_name}&apos;s Meal Plan</span>
                {activeWeekday === TODAY_IDX && (
                  <span className="text-xs text-emerald-400 bg-emerald-950 border border-emerald-800 px-2 py-0.5 rounded font-mono">
                    Today
                  </span>
                )}
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Configure options A/B/C for Main Meal, Short Meal, and Dinner.
              </p>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCopySourceDay(activeWeekday)
                setCopyTargetDay((activeWeekday + 1) % 7)
              }}
              className="text-xs border-neutral-700 hover:bg-neutral-800 gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Day Plan
            </Button>
          </div>

          {/* 3 MEAL SLOTS FOR ACTIVE DAY */}
          <div className="space-y-6">
            {activeDay.slots.map((slot) => {
              const selectedOptKey = tempSelection[slot.slot_key] || "A"
              const activeOpt = slot.options[selectedOptKey as OptKey]

              return (
                <Card key={slot.slot_key} className="border-neutral-800 bg-neutral-900/60 rounded-2xl shadow-md overflow-hidden">
                  <CardHeader className="py-4 px-6 border-b border-neutral-800/80 flex flex-row items-center justify-between space-y-0">
                    <div>
                      <div className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider">
                        {SLOT_LABELS[slot.slot_key] || slot.slot_key}
                      </div>
                      <div className="text-xs text-neutral-400 mt-0.5">
                        Selected: <span className="text-white font-bold font-mono">Option {selectedOptKey}</span>
                        {activeOpt?.quick_meal && (
                          <span className="text-neutral-300 font-semibold ml-2">
                            — {activeOpt.quick_meal.name}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* A/B/C SWITCHER BUTTONS */}
                    <div className="flex items-center gap-1.5 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                      {(["A", "B", "C"] as OptKey[]).map((k) => {
                        const hasAssignment = !!slot.options[k]?.quick_meal
                        const isCurrentSelected = selectedOptKey === k

                        return (
                          <button
                            key={k}
                            onClick={() =>
                              setTempSelection((prev) => ({ ...prev, [slot.slot_key]: k }))
                            }
                            className={`px-3 py-1 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1 ${
                              isCurrentSelected
                                ? OPTION_SELECT_COLORS[k]
                                : hasAssignment
                                ? "text-neutral-300 hover:bg-neutral-800"
                                : "text-neutral-600 hover:bg-neutral-900"
                            }`}
                          >
                            <span>Option {k}</span>
                            {!hasAssignment && <span className="text-[10px] opacity-60">(empty)</span>}
                          </button>
                        )
                      })}
                    </div>
                  </CardHeader>

                  <CardContent className="p-6 space-y-4">
                    {/* OPTIONS A/B/C GRID */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {(["A", "B", "C"] as OptKey[]).map((k) => {
                        const opt = slot.options[k]
                        const isSelectedInSlot = selectedOptKey === k

                        return (
                          <div
                            key={k}
                            className={`p-4 rounded-xl border transition-all relative flex flex-col justify-between space-y-3 ${
                              opt?.quick_meal
                                ? OPTION_COLORS[k]
                                : "bg-neutral-950/60 border-neutral-800/80 text-neutral-500"
                            } ${isSelectedInSlot ? "ring-2 ring-emerald-500/80" : ""}`}
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-black/40">
                                  Option {k}
                                </span>

                                {opt?.quick_meal && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleDeleteOption(opt.id)}
                                    className="h-6 w-6 text-neutral-400 hover:text-red-400"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                )}
                              </div>

                              {opt?.quick_meal ? (
                                <div>
                                  <div className="font-bold text-sm text-white">{opt.quick_meal.name}</div>
                                  <div className="text-xs font-mono text-orange-400 mt-1">
                                    {opt.quick_meal.totals?.calories
                                      ? Math.round(Number(opt.quick_meal.totals.calories))
                                      : 0}{" "}
                                    kcal •{" "}
                                    {opt.quick_meal.totals?.protein_g
                                      ? Math.round(Number(opt.quick_meal.totals.protein_g))
                                      : 0}
                                    g P
                                  </div>

                                  {/* INGREDIENTS SUMMARY */}
                                  <div className="text-[11px] text-neutral-400 mt-2 line-clamp-2">
                                    {opt.quick_meal.items?.map((i) => `${i.food_name || "Food"} (${Math.round(i.quantity_g)}g)`).join(", ")}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-xs italic text-neutral-500 py-3">
                                  No meal template assigned to Option {k}.
                                </div>
                              )}
                            </div>

                            <div className="pt-2 flex items-center justify-between gap-2 border-t border-white/10">
                              {opt?.quick_meal ? (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => opt.quick_meal && handleOpenPreview(opt.quick_meal)}
                                    className="h-7 text-xs text-neutral-300 hover:text-white hover:bg-black/30 p-0 px-2"
                                  >
                                    <Scale className="h-3 w-3 mr-1" /> Recipe &amp; Scale
                                  </Button>

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedQmId(opt.quick_meal_id || "")
                                      setEditModal({
                                        weekday: activeWeekday,
                                        slot_key: slot.slot_key,
                                        option_key: k,
                                        currentId: opt.id,
                                      })
                                    }}
                                    className="h-7 text-xs text-neutral-400 hover:text-white"
                                  >
                                    Change
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedQmId("")
                                    setEditModal({
                                      weekday: activeWeekday,
                                      slot_key: slot.slot_key,
                                      option_key: k,
                                      currentId: null,
                                    })
                                  }}
                                  className="w-full h-8 text-xs border-neutral-700 hover:bg-neutral-800 text-white font-semibold"
                                >
                                  <Plus className="h-3.5 w-3.5 mr-1" /> Assign Template
                                </Button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* MEAL TEMPLATE BUILDER MODAL */}
      <MealTemplateModal
        isOpen={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        foods={foods}
        editingQuickMeal={editingQuickMeal}
        onFoodCreated={(newFood) => setFoods((prev) => [newFood, ...prev])}
        onTemplateSaved={(savedQm) => {
          loadData()
          setSuccessMsg(`Meal template "${savedQm.name}" saved!`)
          // If option assignment modal was open, auto select the newly saved template!
          if (editModal) {
            setSelectedQmId(savedQm.id)
          }
          setTimeout(() => setSuccessMsg(null), 3000)
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL 1: ASSIGN/EDIT QUICK MEAL OPTION MODAL                             */}
      {/* ========================================================================= */}
      <Modal
        isOpen={editModal !== null}
        onClose={() => setEditModal(null)}
        title={`ASSIGN OPTION ${editModal?.option_key} (${SLOT_LABELS[editModal?.slot_key || ""] || editModal?.slot_key})`}
      >
        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between">
            <p className="text-xs text-neutral-400">
              Select a saved Quick Meal template for Option {editModal?.option_key} ({plan?.days.find((d) => d.weekday === editModal?.weekday)?.weekday_name}):
            </p>

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingQuickMeal(null)
                setTemplateModalOpen(true)
              }}
              className="h-7 text-xs border-emerald-700 text-emerald-400 hover:bg-emerald-950 font-bold"
            >
              <Plus className="h-3 w-3 mr-1" /> Create New Template
            </Button>
          </div>

          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Quick Meal Template</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              value={selectedQmId}
              onChange={(e) => setSelectedQmId(e.target.value === "" ? "" : Number(e.target.value))}
            >
              <option value="">Select a template...</option>
              {quickMeals.map((qm) => (
                <option key={qm.id} value={qm.id}>
                  {qm.name} ({qm.meal_type}) — {qm.totals?.calories ? Math.round(qm.totals.calories) : 0} kcal
                </option>
              ))}
            </select>
          </div>

          {/* TEMPLATE INGREDIENTS PREVIEW */}
          {activeSelectedTemplateObj && (
            <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-xl space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between text-white font-bold">
                <span>{activeSelectedTemplateObj.name}</span>
                <span className="text-orange-400">
                  {activeSelectedTemplateObj.totals?.calories ? Math.round(activeSelectedTemplateObj.totals.calories) : 0} kcal
                </span>
              </div>
              <div className="text-[11px] text-neutral-400">
                Ingredients:{" "}
                {activeSelectedTemplateObj.items?.map((i) => `${i.food_name || "Food"} (${Math.round(i.quantity_g)}g)`).join(", ") || "None"}
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditModal(null)} className="text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleUpsertOption}
              disabled={submitting || !selectedQmId}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              {submitting ? "Saving..." : "SAVE ASSIGNMENT"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 2: MEAL PREVIEW & RECIPE MULTIPLIER MODAL                           */}
      {/* ========================================================================= */}
      <Modal
        isOpen={previewQm !== null}
        onClose={() => setPreviewQm(null)}
        title={`RECIPE PREVIEW & SCALING: ${previewQm?.name || ""}`}
      >
        <div className="space-y-5 py-2">
          {previewLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : scaledResult ? (
            <div className="space-y-5 text-xs">
              {/* SCALING CONTROLS */}
              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-4">
                <div className="text-xs font-bold text-white flex items-center justify-between">
                  <span>Batch Portion Scaling</span>
                  <span className="font-mono text-emerald-400">{multiplier}x Multiplier</span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-1">Batch Multiplier</label>
                    <div className="flex items-center gap-2">
                      {[1.0, 1.5, 2.0, 3.0].map((m) => (
                        <button
                          key={m}
                          onClick={() => handleScaleRecipe(m, servings)}
                          className={`px-2.5 py-1 rounded text-xs font-mono font-bold border ${
                            multiplier === m
                              ? "bg-emerald-600 text-white border-emerald-500"
                              : "bg-neutral-900 border-neutral-700 text-neutral-400 hover:text-white"
                          }`}
                        >
                          {m}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-1">Target Servings</label>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={servings}
                      onChange={(e) =>
                        handleScaleRecipe(multiplier, e.target.value === "" ? 1 : Number(e.target.value))
                      }
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* TOTALS COMPARISON */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-lg space-y-1">
                  <div className="text-neutral-400 font-semibold">Total Batch Nutrition</div>
                  <div className="text-base font-mono font-bold text-orange-400">
                    {Math.round(Number(scaledResult.scaled_totals.calories))} kcal
                  </div>
                  <div className="text-[11px] font-mono text-neutral-300">
                    {Math.round(Number(scaledResult.scaled_totals.protein_g))}g P •{" "}
                    {Math.round(Number(scaledResult.scaled_totals.carbs_g))}g C •{" "}
                    {Math.round(Number(scaledResult.scaled_totals.fat_g))}g F
                  </div>
                </div>

                <div className="p-3 bg-emerald-950/40 border border-emerald-800/80 rounded-lg space-y-1">
                  <div className="text-emerald-400 font-semibold">Per Serving Breakdowns</div>
                  <div className="text-base font-mono font-bold text-emerald-300">
                    {Math.round(Number(scaledResult.per_serving_totals.calories))} kcal
                  </div>
                  <div className="text-[11px] font-mono text-emerald-200">
                    {Math.round(Number(scaledResult.per_serving_totals.protein_g))}g P •{" "}
                    {Math.round(Number(scaledResult.per_serving_totals.carbs_g))}g C •{" "}
                    {Math.round(Number(scaledResult.per_serving_totals.fat_g))}g F
                  </div>
                </div>
              </div>

              {/* INGREDIENT LIST */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-white">Scaled Ingredient Quantities</div>
                <div className="divide-y divide-neutral-800 border border-neutral-800 rounded-xl overflow-hidden bg-neutral-950">
                  {scaledResult.scaled_items.map((item) => (
                    <div key={item.food_id} className="p-2.5 px-3 flex items-center justify-between text-xs font-mono">
                      <div>
                        <div className="font-semibold text-white">{item.food_name}</div>
                        <div className="text-[11px] text-neutral-400">
                          {Math.round(Number(item.original_quantity_g))}g →{" "}
                          <span className="text-emerald-400 font-bold">{Math.round(Number(item.scaled_quantity_g))}g</span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-orange-400 font-bold">{Math.round(Number(item.scaled_calories))} kcal</div>
                        <div className="text-[11px] text-neutral-400">{Math.round(Number(item.scaled_protein_g))}g P</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setPreviewQm(null)} className="text-xs">
              Close
            </Button>
            {previewQm && (
              <Button
                onClick={async () => {
                  try {
                    await nutritionApi.logQuickMeal(previewQm.id, { date: TODAY_DATE })
                    setPreviewQm(null)
                    setSuccessMsg(`Logged ${previewQm.name} to today's dashboard!`)
                    setTimeout(() => setSuccessMsg(null), 4000)
                  } catch (err: unknown) {
                    setError(err instanceof Error ? err.message : "Failed to log meal.")
                  }
                }}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                Log Meal to Today
              </Button>
            )}
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 3: COPY DAY PLAN MODAL                                              */}
      {/* ========================================================================= */}
      <Modal
        isOpen={copySourceDay !== null}
        onClose={() => setCopySourceDay(null)}
        title="COPY DAY PLAN"
      >
        <div className="space-y-4 py-2 text-xs">
          <p className="text-neutral-300">
            Copy all assigned meal options from{" "}
            <span className="font-bold text-white">
              {plan?.days.find((d) => d.weekday === copySourceDay)?.weekday_name}
            </span>{" "}
            to another day:
          </p>

          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Target Day</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              value={copyTargetDay}
              onChange={(e) => setCopyTargetDay(Number(e.target.value))}
            >
              {plan?.days
                .filter((d) => d.weekday !== copySourceDay)
                .map((d) => (
                  <option key={d.weekday} value={d.weekday}>
                    {d.weekday_name}
                  </option>
                ))}
            </select>
          </div>

          <div className="p-3 bg-amber-950/40 border border-amber-800 text-amber-200 rounded-lg flex items-center gap-2 text-[11px]">
            <Info className="h-4 w-4 shrink-0 text-amber-400" />
            <span>This will overwrite any existing option assignments on the target day.</span>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setCopySourceDay(null)} className="text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleCopyDayPlan}
              disabled={submitting}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              {submitting ? "Copying..." : "CONFIRM COPY"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
