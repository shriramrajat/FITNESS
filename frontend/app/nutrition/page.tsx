"use client"

import * as React from "react"
import Link from "next/link"
import {
  nutritionApi,
  Food,
  Meal,
  MealItem,
  QuickMeal,
  WeeklyPlanResponse,
  WeeklyAnalyticsResponse,
  SLOT_LABELS,
} from "@/lib/api/nutrition"
import { DailyNutritionResponse } from "@/lib/types"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Modal } from "@/components/ui/modal"
import { ProgressBar } from "@/components/ui/progress"
import { MealTemplateModal } from "@/components/nutrition/MealTemplateModal"
import { FoodManagerModal } from "@/components/nutrition/FoodManagerModal"
import {
  Utensils,
  Plus,
  Trash2,
  PieChart,
  BookOpen,
  Zap,
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  TrendingUp,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  Edit2,
  Layers,
} from "lucide-react"

type ModalMode = "CHOICE" | "LOG_FOOD" | "LOG_MACROS" | "QUICK_MEAL" | null

const MEAL_TYPES = [
  { id: "breakfast", label: "Breakfast", icon: "🍳" },
  { id: "lunch", label: "Lunch / Main Meal 1", icon: "🥗" },
  { id: "snack", label: "Snack / Short Meal", icon: "🍎" },
  { id: "dinner", label: "Dinner", icon: "🍲" },
  { id: "pre_workout", label: "Pre-Workout", icon: "⚡" },
  { id: "post_workout", label: "Post-Workout", icon: "💪" },
]

const SLOT_MAP: Record<string, string> = {
  main_meal_1: "lunch",
  short_meal: "snack",
  dinner: "dinner",
}

export default function NutritionPage() {
  const [selectedDate, setSelectedDate] = React.useState<string>(getLocalDateString())
  const [summary, setSummary] = React.useState<DailyNutritionResponse | null>(null)
  const [meals, setMeals] = React.useState<Meal[]>([])
  const [foods, setFoods] = React.useState<Food[]>([])
  const [quickMeals, setQuickMeals] = React.useState<QuickMeal[]>([])
  const [weeklyPlan, setWeeklyPlan] = React.useState<WeeklyPlanResponse | null>(null)
  const [weeklyAnalytics, setWeeklyAnalytics] = React.useState<WeeklyAnalyticsResponse | null>(null)

  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  // Modal State
  const [modalMode, setModalMode] = React.useState<ModalMode>(null)
  const [deletingItemId, setDeletingItemId] = React.useState<number | null>(null)
  const [deletingQmId, setDeletingQmId] = React.useState<number | null>(null)

  // Meal Template Builder Modal State
  const [templateModalOpen, setTemplateModalOpen] = React.useState(false)
  const [editingQuickMeal, setEditingQuickMeal] = React.useState<QuickMeal | null>(null)

  // Food Manager modal state
  const [isFoodManagerOpen, setIsFoodManagerOpen] = React.useState(false)

  // Log Form State
  const [selectedMealType, setSelectedMealType] = React.useState<string>("breakfast")

  // Log Food fields
  const [foodSearch, setFoodSearch] = React.useState<string>("")
  const [selectedFoodId, setSelectedFoodId] = React.useState<number | "">("")
  const [quantityG, setQuantityG] = React.useState<number | "">("")

  // Direct Macro fields
  const [directCalories, setDirectCalories] = React.useState<number | "">("")
  const [directProtein, setDirectProtein] = React.useState<number | "">("")
  const [directCarbs, setDirectCarbs] = React.useState<number | "">("")
  const [directFat, setDirectFat] = React.useState<number | "">("")
  const [directFiber, setDirectFiber] = React.useState<number | "">("")

  // Quick Meal selection
  const [selectedQuickMealId, setSelectedQuickMealId] = React.useState<number | "">("")

  // Load Date Data
  const loadData = React.useCallback(async () => {
    setLoading(true)
    try {
      const endD = new Date(selectedDate)
      const startD = new Date(endD)
      startD.setDate(startD.getDate() - 6)

      const startDateStr = getLocalDateString(startD)
      const endDateStr = selectedDate

      const [sum, mList, fList, qmList, planRes, analyticsRes] = await Promise.all([
        nutritionApi.getDailySummary(selectedDate),
        nutritionApi.getMeals(selectedDate),
        nutritionApi.getFoods(),
        nutritionApi.getQuickMeals(),
        nutritionApi.getWeeklyPlan().catch(() => null),
        nutritionApi.getWeeklyAnalytics(startDateStr, endDateStr).catch(() => null),
      ])

      setSummary(sum)
      setMeals(mList)
      setFoods(fList)
      setQuickMeals(qmList)
      setWeeklyPlan(planRes)
      setWeeklyAnalytics(analyticsRes)
      setError(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load nutrition data.")
    } finally {
      setLoading(false)
    }
  }, [selectedDate])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  // Date controls
  const handlePrevDay = () => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() - 1)
    setSelectedDate(getLocalDateString(d))
  }

  const handleNextDay = () => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() + 1)
    setSelectedDate(getLocalDateString(d))
  }

  const handleToday = () => {
    setSelectedDate(getLocalDateString())
  }

  const openLogModal = (presetMealType: string = "breakfast") => {
    setError(null)
    setModalMode("CHOICE")
    setSelectedMealType(presetMealType)
    setFoodSearch("")
    setSelectedFoodId("")
    setQuantityG("")
    setDirectCalories("")
    setDirectProtein("")
    setDirectCarbs("")
    setDirectFat("")
    setDirectFiber("")
    setSelectedQuickMealId("")
  }

  const closeModal = () => {
    setModalMode(null)
    setDeletingItemId(null)
    setDeletingQmId(null)
  }

  const getOrCreateMeal = async (mealType: string): Promise<Meal> => {
    const existing = meals.find((m) => m.meal_type === mealType)
    if (existing) return existing
    return await nutritionApi.createMeal({ date: selectedDate, meal_type: mealType })
  }

  // Submit Food Logging
  const handleLogFood = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFoodId || quantityG === "" || Number(quantityG) <= 0 || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const meal = await getOrCreateMeal(selectedMealType)
      await nutritionApi.addMealItemFood(meal.id, {
        food_id: Number(selectedFoodId),
        quantity_g: Number(quantityG),
      })
      await loadData()
      closeModal()
      setSuccessMsg("Food logged successfully!")
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log food item.")
    } finally {
      setSubmitting(false)
    }
  }

  // Submit Direct Macro Logging
  const handleLogDirectMacros = async (e: React.FormEvent) => {
    e.preventDefault()
    if (
      directCalories === "" ||
      directProtein === "" ||
      directCarbs === "" ||
      directFat === "" ||
      submitting
    ) {
      setError("Please fill in all required macro fields (Calories, Protein, Carbs, Fat).")
      return
    }

    const cal = Number(directCalories)
    const prot = Number(directProtein)
    const carbs = Number(directCarbs)
    const fat = Number(directFat)
    const fib = directFiber !== "" ? Number(directFiber) : undefined

    if (cal < 0 || prot < 0 || carbs < 0 || fat < 0 || (fib !== undefined && fib < 0)) {
      setError("Macro values cannot be negative.")
      return
    }

    setError(null)
    setSubmitting(true)

    try {
      const meal = await getOrCreateMeal(selectedMealType)
      await nutritionApi.addMealItemDirectMacros(meal.id, {
        calories: cal,
        protein_g: prot,
        carbs_g: carbs,
        fat_g: fat,
        fiber_g: fib,
      })
      await loadData()
      closeModal()
      setSuccessMsg("Direct macros logged successfully!")
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log direct macros.")
    } finally {
      setSubmitting(false)
    }
  }

  // Submit Quick Meal Logging
  const handleLogQuickMeal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedQuickMealId || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      await nutritionApi.logQuickMeal(Number(selectedQuickMealId), { date: selectedDate })
      await loadData()
      closeModal()
      setSuccessMsg("Quick meal logged successfully!")
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log quick meal.")
    } finally {
      setSubmitting(false)
    }
  }

  // Fast Log Daily Plan
  const handleFastLogDailyPlan = async () => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await nutritionApi.logDailyPlan({
        date: selectedDate,
        selections: {
          main_meal_1: "A",
          short_meal: "A",
          dinner: "A",
        },
      })
      await loadData()
      setSuccessMsg(`Logged ${res.logged_meals_count} meals from your weekly plan!`)
      setTimeout(() => setSuccessMsg(null), 4000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log daily plan.")
    } finally {
      setSubmitting(false)
    }
  }

  // Delete Meal Item
  const handleDeleteItem = async (itemId: number) => {
    setError(null)
    setSubmitting(true)
    try {
      await nutritionApi.deleteMealItem(itemId)
      await loadData()
      setDeletingItemId(null)
      setSuccessMsg("Item deleted.")
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete item.")
    } finally {
      setSubmitting(false)
    }
  }

  // Delete Quick Meal Template
  const handleDeleteQuickMeal = async (qmId: number) => {
    setError(null)
    setSubmitting(true)
    try {
      await nutritionApi.deleteQuickMeal(qmId)
      await loadData()
      setDeletingQmId(null)
      setSuccessMsg("Template deleted successfully.")
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete meal template.")
    } finally {
      setSubmitting(false)
    }
  }

  // Selected Food preview calculation
  const activeSelectedFood = foods.find((f) => f.id === Number(selectedFoodId))

  const calculatedFoodPreview = React.useMemo(() => {
    if (!activeSelectedFood || quantityG === "" || Number(quantityG) <= 0) return null
    const q = Number(quantityG)
    const factor = q / 100
    return {
      calories: Math.round(activeSelectedFood.calories_per_100g * factor),
      protein: Math.round(activeSelectedFood.protein_per_100g * factor * 10) / 10,
      carbs: Math.round(activeSelectedFood.carbs_per_100g * factor * 10) / 10,
      fat: Math.round(activeSelectedFood.fat_per_100g * factor * 10) / 10,
    }
  }, [activeSelectedFood, quantityG])

  // Filter foods based on search
  const filteredFoods = React.useMemo(() => {
    if (!foodSearch.trim()) return foods
    const term = foodSearch.toLowerCase()
    return foods.filter(
      (f) => f.name.toLowerCase().includes(term) || (f.brand && f.brand.toLowerCase().includes(term))
    )
  }, [foods, foodSearch])

  // Determine weekday index for selected date (Mon=0 ... Sun=6)
  const selectedWeekdayIdx = React.useMemo(() => {
    const day = new Date(selectedDate).getDay()
    return day === 0 ? 6 : day - 1
  }, [selectedDate])

  // Get planned quick meals for selected date from weekly plan
  const todayPlannedSlots = React.useMemo(() => {
    if (!weeklyPlan) return {}
    const dayData = weeklyPlan.days.find((d) => d.weekday === selectedWeekdayIdx)
    if (!dayData) return {}

    const plannedMap: Record<string, { qmName: string; qmId: number; calories: number | null }> = {}
    dayData.slots.forEach((s) => {
      const optA = s.options.A
      if (optA?.quick_meal) {
        plannedMap[s.slot_key] = {
          qmName: optA.quick_meal.name,
          qmId: optA.quick_meal.id,
          calories: optA.quick_meal.totals?.calories
            ? Math.round(Number(optA.quick_meal.totals.calories))
            : null,
        }
      }
    })
    return plannedMap
  }, [weeklyPlan, selectedWeekdayIdx])

  const totalItemsCount = React.useMemo(() => {
    return meals.reduce((count, m) => count + (m.items ? m.items.length : 0), 0)
  }, [meals])

  const isToday = selectedDate === getLocalDateString()

  // Targets from profile or defaults (1800 kcal, 90g P)
  const calTarget = summary?.calorie_target ?? 1800
  const protTarget = summary?.protein_target_g ?? 90
  const calConsumed = summary ? Math.round(Number(summary.calories)) : 0
  const protConsumed = summary ? Math.round(Number(summary.protein_g)) : 0
  const calRemaining = summary?.remaining_calories !== undefined && summary.remaining_calories !== null
    ? Math.round(Number(summary.remaining_calories))
    : Math.max(0, calTarget - calConsumed)
  const protRemaining = summary?.remaining_protein_g !== undefined && summary.remaining_protein_g !== null
    ? Math.round(Number(summary.remaining_protein_g))
    : Math.max(0, protTarget - protConsumed)

  if (loading || !summary) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      {/* HEADER & DATE CONTROLS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Utensils className="h-6 w-6 text-emerald-400" /> Nutrition Dashboard
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Daily intake vs targets (1,800 kcal / 90 g protein)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* DATE PICKER NAV */}
          <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-lg p-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={handlePrevDay}
              className="h-7 w-7 text-neutral-400 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="px-2 text-xs font-mono font-semibold text-white">
              {selectedDate} {isToday && <span className="text-[10px] text-emerald-400 font-bold ml-1">(Today)</span>}
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleNextDay}
              className="h-7 w-7 text-neutral-400 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            {!isToday && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleToday}
                className="h-7 text-[11px] text-emerald-400 font-bold hover:bg-emerald-950/40 ml-1"
              >
                Today
              </Button>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsFoodManagerOpen(true)}
            className="text-xs border-neutral-700 text-neutral-300 hover:bg-neutral-800 font-semibold"
          >
            <BookOpen className="h-3.5 w-3.5 mr-1 text-emerald-400" /> Food Library
          </Button>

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
            onClick={() => openLogModal("breakfast")}
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4"
          >
            <Plus className="h-4 w-4 mr-1.5" /> LOG FOOD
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

      {/* PHASE 1: WEEKLY MEAL PLAN INTEGRATION CARD */}
      <Card className="border-emerald-800/60 bg-gradient-to-r from-emerald-950/40 via-neutral-900/80 to-blue-950/30 rounded-2xl shadow-lg relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
        <CardContent className="p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0 mt-0.5">
              <CalendarDays className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Weekly Meal Plan (A/B/C)</h2>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-900/80 text-emerald-300 border border-emerald-700">
                  Nutrition 2.0
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-1 max-w-xl">
                Structured 7-day meal schedule with A/B/C rotation options, recipe batch multiplier, and one-click daily logging.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={handleFastLogDailyPlan}
              disabled={submitting}
              className="text-xs border-emerald-700/80 text-emerald-400 hover:bg-emerald-950/60 font-medium"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5 text-amber-400" />
              Log Today&apos;s Plan
            </Button>

            <Link href="/nutrition/weekly-plan">
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs gap-1.5">
                Open Weekly Planner <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* PHASE 2A: DAILY SUMMARY DASHBOARD */}
      <Card className="border-neutral-800 bg-neutral-900/60 rounded-2xl shadow-lg">
        <CardContent className="p-6 sm:p-7">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {/* Calories */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider flex items-center justify-between">
                <span>Calories</span>
                <span className="text-[11px] font-normal text-emerald-400 font-mono">
                  {calRemaining} left
                </span>
              </div>
              <div className="text-2xl font-mono font-bold text-orange-400">
                {calConsumed}{" "}
                <span className="text-xs text-neutral-400 font-normal">
                  / {calTarget} kcal
                </span>
              </div>
              <ProgressBar
                value={calConsumed}
                max={calTarget}
                indicatorColor="bg-orange-500"
                className="h-2 rounded-full"
              />
            </div>

            {/* Protein */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider flex items-center justify-between">
                <span>Protein</span>
                <span className="text-[11px] font-normal text-emerald-400 font-mono">
                  {protRemaining}g left
                </span>
              </div>
              <div className="text-2xl font-mono font-bold text-red-400">
                {protConsumed}{" "}
                <span className="text-xs text-neutral-400 font-normal">
                  / {protTarget} g
                </span>
              </div>
              <ProgressBar
                value={protConsumed}
                max={protTarget}
                indicatorColor="bg-red-500"
                className="h-2 rounded-full"
              />
            </div>

            {/* Carbs */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                Carbohydrates
              </div>
              <div className="text-2xl font-mono font-bold text-amber-300">
                {Math.round(Number(summary.carbs_g))}{" "}
                <span className="text-xs text-neutral-400 font-normal">g</span>
              </div>
              <div className="text-[11px] text-neutral-500 font-mono">
                {Math.round(Number(summary.carbs_g) * 4)} kcal
              </div>
            </div>

            {/* Fat */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                Fats
              </div>
              <div className="text-2xl font-mono font-bold text-blue-400">
                {Math.round(Number(summary.fat_g))}{" "}
                <span className="text-xs text-neutral-400 font-normal">g</span>
              </div>
              <div className="text-[11px] text-neutral-500 font-mono">
                {Math.round(Number(summary.fat_g) * 9)} kcal
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SAVED MEAL TEMPLATES MANAGER SECTION */}
      <Card className="border-neutral-800 bg-neutral-900/60 rounded-2xl shadow-lg">
        <CardHeader className="py-4 px-6 border-b border-neutral-800/80 flex flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-bold text-white">Saved Meal Templates</h2>
            <span className="text-xs text-neutral-400 font-mono">({quickMeals.length})</span>
          </div>

          <Button
            size="sm"
            onClick={() => {
              setEditingQuickMeal(null)
              setTemplateModalOpen(true)
            }}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> Build New Template
          </Button>
        </CardHeader>

        <CardContent className="p-6">
          {quickMeals.length === 0 ? (
            <div className="p-8 border border-dashed border-neutral-800 rounded-xl text-center space-y-3">
              <p className="text-xs text-neutral-400">
                No saved meal templates found. Build a reusable meal template (e.g. &quot;Rice, Dal &amp; Eggs&quot;) to assign to your weekly A/B/C plan.
              </p>
              <Button
                size="sm"
                onClick={() => {
                  setEditingQuickMeal(null)
                  setTemplateModalOpen(true)
                }}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Create Template
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {quickMeals.map((qm) => {
                const cals = qm.totals?.calories ? Math.round(Number(qm.totals.calories)) : 0
                const prot = qm.totals?.protein_g ? Math.round(Number(qm.totals.protein_g)) : 0
                const carbs = qm.totals?.carbs_g ? Math.round(Number(qm.totals.carbs_g)) : 0
                const fat = qm.totals?.fat_g ? Math.round(Number(qm.totals.fat_g)) : 0

                return (
                  <div
                    key={qm.id}
                    className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl flex flex-col justify-between space-y-3 hover:border-neutral-700 transition-all"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-neutral-900 text-neutral-300 border border-neutral-800">
                          {qm.meal_type}
                        </span>

                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingQuickMeal(qm)
                              setTemplateModalOpen(true)
                            }}
                            className="h-6 w-6 text-neutral-400 hover:text-white"
                          >
                            <Edit2 className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingQmId(qm.id)}
                            className="h-6 w-6 text-neutral-400 hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>

                      <div>
                        <div className="font-bold text-sm text-white">{qm.name}</div>
                        <div className="text-xs font-mono text-orange-400 mt-1">
                          {cals} kcal • {prot}g P • {carbs}g C • {fat}g F
                        </div>
                      </div>

                      <div className="text-[11px] text-neutral-400 line-clamp-2">
                        {qm.items && qm.items.length > 0
                          ? qm.items.map((i) => `${i.food_name || "Food"} (${Math.round(i.quantity_g)}g)`).join(", ")
                          : "No ingredients added yet."}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-neutral-900 flex items-center justify-between">
                      <span className="text-[11px] text-neutral-500 font-mono">
                        {qm.items ? qm.items.length : 0} ingredient(s)
                      </span>

                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          try {
                            await nutritionApi.logQuickMeal(qm.id, { date: selectedDate })
                            await loadData()
                            setSuccessMsg(`Logged template "${qm.name}" to today's intake!`)
                            setTimeout(() => setSuccessMsg(null), 3000)
                          } catch (err: unknown) {
                            setError(err instanceof Error ? err.message : "Failed to log template.")
                          }
                        }}
                        className="h-7 text-[11px] bg-amber-950/80 border border-amber-800 text-amber-300 hover:bg-amber-900 font-bold"
                      >
                        <Zap className="h-3 w-3 mr-1" /> Log to Today
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* PHASE 2B: STRUCTURED MEAL TIMELINE */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <span>Daily Meal Timeline</span>
            <span className="text-xs text-neutral-400 font-mono font-normal">
              ({totalItemsCount} logged item{totalItemsCount === 1 ? "" : "s"})
            </span>
          </h2>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => loadData()}
            className="text-xs text-neutral-400 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
          </Button>
        </div>

        <div className="space-y-4">
          {MEAL_TYPES.map((mType) => {
            const mealGroup = meals.find((m) => m.meal_type === mType.id)
            const hasLoggedItems = mealGroup && mealGroup.items && mealGroup.items.length > 0

            const slotKey = Object.keys(SLOT_MAP).find((k) => SLOT_MAP[k] === mType.id)
            const plannedInfo = slotKey ? todayPlannedSlots[slotKey] : null

            const mealCal = hasLoggedItems
              ? Math.round(mealGroup.items.reduce((sum, i) => sum + Number(i.snapshot_calories), 0))
              : 0
            const mealProt = hasLoggedItems
              ? Math.round(mealGroup.items.reduce((sum, i) => sum + Number(i.snapshot_protein_g), 0))
              : 0

            return (
              <Card
                key={mType.id}
                className={`border-neutral-800 transition-all rounded-2xl overflow-hidden ${
                  hasLoggedItems
                    ? "bg-neutral-900/70"
                    : plannedInfo
                    ? "bg-neutral-900/40 border-dashed border-emerald-900/60"
                    : "bg-neutral-950/50"
                }`}
              >
                <CardHeader className="py-3.5 px-5 border-b border-neutral-800/60 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">{mType.icon}</span>
                    <span className="font-semibold text-sm text-white capitalize">{mType.label}</span>

                    {hasLoggedItems ? (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-emerald-950 text-emerald-400 border border-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Logged
                      </span>
                    ) : plannedInfo ? (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-amber-950/80 text-amber-400 border border-amber-800">
                        Planned: {plannedInfo.qmName}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10px] text-neutral-500 uppercase font-mono">
                        Not Logged
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {hasLoggedItems && (
                      <div className="text-xs font-mono text-neutral-300">
                        <span className="text-orange-400 font-bold mr-2">{mealCal} kcal</span>
                        <span className="text-red-400 font-bold">{mealProt}g P</span>
                      </div>
                    )}

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openLogModal(mType.id)}
                      className="h-7 text-xs border-neutral-700 hover:bg-neutral-800"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="p-0">
                  {hasLoggedItems ? (
                    <div className="divide-y divide-neutral-800/60">
                      {mealGroup.items.map((item: MealItem) => {
                        const isDirectMacro = item.food_id === null
                        const itemName = isDirectMacro ? "Manual macros" : item.food_name || "Food Item"

                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between p-3 px-5 hover:bg-neutral-800/30 transition-colors text-xs"
                          >
                            <div className="flex items-center gap-3">
                              <div className="p-1.5 rounded bg-neutral-950 border border-neutral-800 text-neutral-400">
                                {isDirectMacro ? (
                                  <PieChart className="h-3.5 w-3.5 text-blue-400" />
                                ) : (
                                  <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                                )}
                              </div>

                              <div>
                                <div className="font-semibold text-white flex items-center gap-2">
                                  <span>{itemName}</span>
                                  {isDirectMacro && (
                                    <span className="px-1.5 py-0.2 text-[9px] uppercase font-bold bg-blue-950 text-blue-400 border border-blue-800 rounded">
                                      Direct
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-neutral-400 font-mono mt-0.5">
                                  {!isDirectMacro && <span>{Math.round(item.quantity_g)}g • </span>}
                                  <span>{Math.round(item.snapshot_protein_g)}P • </span>
                                  <span>{Math.round(item.snapshot_carbs_g)}C • </span>
                                  <span>{Math.round(item.snapshot_fat_g)}F</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="font-mono font-bold text-orange-400">
                                {Math.round(item.snapshot_calories)} kcal
                              </span>

                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeletingItemId(item.id)}
                                className="h-7 w-7 text-neutral-500 hover:text-red-400 hover:bg-red-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : plannedInfo ? (
                    <div className="p-4 px-5 flex items-center justify-between text-xs bg-amber-950/10">
                      <div className="text-neutral-300">
                        <span className="font-medium text-amber-300">Weekly Plan Assigned:</span>{" "}
                        {plannedInfo.qmName}{" "}
                        {plannedInfo.calories && (
                          <span className="font-mono text-neutral-400">({plannedInfo.calories} kcal)</span>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          try {
                            await nutritionApi.logQuickMeal(plannedInfo.qmId, { date: selectedDate })
                            await loadData()
                            setSuccessMsg(`Logged ${plannedInfo.qmName}!`)
                            setTimeout(() => setSuccessMsg(null), 3000)
                          } catch (err: unknown) {
                            setError(err instanceof Error ? err.message : "Failed to log planned meal")
                          }
                        }}
                        className="h-7 text-[11px] bg-amber-600 hover:bg-amber-500 text-white font-bold"
                      >
                        Log Planned Meal
                      </Button>
                    </div>
                  ) : (
                    <div className="p-3.5 px-5 text-xs text-neutral-500 italic flex items-center justify-between">
                      <span>No foods logged for {mType.label.toLowerCase()}.</span>
                      <button
                        onClick={() => openLogModal(mType.id)}
                        className="text-emerald-400 hover:underline text-[11px] not-italic font-medium"
                      >
                        + Log item
                      </button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>

      {/* PHASE 5: NUTRITION COMPLIANCE ANALYTICS SECTION */}
      {weeklyAnalytics && (
        <Card className="border-neutral-800 bg-neutral-900/60 rounded-2xl shadow-lg space-y-4">
          <CardHeader className="py-4 px-6 border-b border-neutral-800/80 flex flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-400" />
              <h2 className="text-base font-bold text-white">7-Day Compliance & Trends</h2>
            </div>
            <span className="text-xs font-mono text-neutral-400">
              {weeklyAnalytics.start_date} → {weeklyAnalytics.end_date}
            </span>
          </CardHeader>

          <CardContent className="p-6 space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-1">
                <div className="text-neutral-400 font-medium">Avg Daily Calories</div>
                <div className="text-xl font-mono font-bold text-orange-400">
                  {weeklyAnalytics.avg_calories ? Math.round(weeklyAnalytics.avg_calories) : "—"}{" "}
                  <span className="text-xs font-normal text-neutral-500">kcal</span>
                </div>
              </div>

              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-1">
                <div className="text-neutral-400 font-medium">Avg Daily Protein</div>
                <div className="text-xl font-mono font-bold text-red-400">
                  {weeklyAnalytics.avg_protein_g ? Math.round(weeklyAnalytics.avg_protein_g) : "—"}{" "}
                  <span className="text-xs font-normal text-neutral-500">g</span>
                </div>
              </div>

              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-1">
                <div className="text-neutral-400 font-medium">Calorie Adherence</div>
                <div className="text-xl font-mono font-bold text-emerald-400">
                  {weeklyAnalytics.days_meeting_calorie_target ?? 0} / {weeklyAnalytics.days_with_data} days
                </div>
              </div>

              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-1">
                <div className="text-neutral-400 font-medium">Protein Adherence</div>
                <div className="text-xl font-mono font-bold text-blue-400">
                  {weeklyAnalytics.days_meeting_protein_target ?? 0} / {weeklyAnalytics.days_with_data} days
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                Daily Intake Breakdown
              </div>

              <div className="grid grid-cols-7 gap-2 pt-2">
                {weeklyAnalytics.daily_breakdown.map((d) => {
                  const dayName = new Date(d.date).toLocaleDateString("en-US", { weekday: "short" })
                  const calPct = Math.min(100, Math.round((d.calories / calTarget) * 100))

                  return (
                    <div key={d.date} className="flex flex-col items-center space-y-2">
                      <div className="w-full bg-neutral-950 border border-neutral-800 h-28 rounded-lg p-1 flex flex-col justify-end relative overflow-hidden">
                        {d.has_data ? (
                          <div
                            style={{ height: `${calPct}%` }}
                            className={`w-full rounded transition-all ${
                              d.calories >= calTarget ? "bg-emerald-500/80" : "bg-orange-500/80"
                            }`}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-neutral-600 font-mono">
                            No log
                          </div>
                        )}
                      </div>
                      <div className="text-[11px] font-semibold text-neutral-300">{dayName}</div>
                      <div className="text-[10px] font-mono text-neutral-400">
                        {d.has_data ? `${Math.round(d.calories)}k` : "—"}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </CardContent>
        </Card>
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
          setSuccessMsg(`Meal template "${savedQm.name}" saved successfully!`)
          setTimeout(() => setSuccessMsg(null), 3000)
        }}
      />

      {/* MODAL 1: LOG CHOICE */}
      <Modal isOpen={modalMode === "CHOICE"} onClose={closeModal} title="LOG NUTRITION">
        <div className="space-y-4 py-2">
          <p className="text-xs text-neutral-400">Choose how you want to log your nutrition:</p>

          <div className="space-y-3">
            <button
              onClick={() => setModalMode("LOG_FOOD")}
              className="w-full p-4 bg-neutral-900 border border-neutral-700 hover:border-emerald-500 rounded-xl text-left transition-all group flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-400">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-white text-sm group-hover:text-emerald-400">LOG FOOD</div>
                  <div className="text-xs text-neutral-400 mt-0.5">
                    Select single food item with automated macro calculation.
                  </div>
                </div>
              </div>
            </button>

            <button
              onClick={() => setModalMode("LOG_MACROS")}
              className="w-full p-4 bg-neutral-900 border border-neutral-700 hover:border-blue-500 rounded-xl text-left transition-all group flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-blue-950 border border-blue-800 text-blue-400">
                  <PieChart className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-white text-sm group-hover:text-blue-400">LOG MACROS DIRECTLY</div>
                  <div className="text-xs text-neutral-400 mt-0.5">
                    Enter custom calories and macros directly without selecting library items.
                  </div>
                </div>
              </div>
            </button>

            {quickMeals.length > 0 && (
              <button
                onClick={() => setModalMode("QUICK_MEAL")}
                className="w-full p-4 bg-neutral-900 border border-neutral-700 hover:border-amber-500 rounded-xl text-left transition-all group flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-lg bg-amber-950 border border-amber-800 text-amber-400">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-bold text-white text-sm group-hover:text-amber-400">LOG MEAL TEMPLATE</div>
                    <div className="text-xs text-neutral-400 mt-0.5">
                      Log saved multi-food meal templates directly into real meal items.
                    </div>
                  </div>
                </div>
              </button>
            )}

            <button
              onClick={() => {
                closeModal()
                setEditingQuickMeal(null)
                setTemplateModalOpen(true)
              }}
              className="w-full p-4 bg-neutral-950 border border-dashed border-emerald-800 hover:border-emerald-500 rounded-xl text-left transition-all group flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-400">
                  <Plus className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-white text-sm group-hover:text-emerald-400">BUILD NEW TEMPLATE</div>
                  <div className="text-xs text-neutral-400 mt-0.5">
                    Combine multiple foods (e.g. Rice, Dal &amp; Eggs) into a reusable template.
                  </div>
                </div>
              </div>
            </button>
          </div>

          <div className="pt-2">
            <Button variant="ghost" onClick={closeModal} className="w-full text-xs text-neutral-400">
              Cancel
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL 2: LOG FOOD FORM */}
      <Modal isOpen={modalMode === "LOG_FOOD"} onClose={closeModal} title="Log Food Item">
        <form onSubmit={handleLogFood} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Select Meal Slot</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              value={selectedMealType}
              onChange={(e) => setSelectedMealType(e.target.value)}
            >
              {MEAL_TYPES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Search &amp; Select Food</label>
            <Input
              placeholder="Type to filter foods..."
              value={foodSearch}
              onChange={(e) => setFoodSearch(e.target.value)}
              className="h-8 text-xs mb-2"
            />
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none max-h-40"
              value={selectedFoodId}
              onChange={(e) => setSelectedFoodId(e.target.value === "" ? "" : Number(e.target.value))}
              required
            >
              <option value="">Select a food...</option>
              {filteredFoods.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.brand ? `(${f.brand})` : ""} — {f.calories_per_100g} kcal / 100g
                </option>
              ))}
            </select>
          </div>

          {activeSelectedFood && (
            <div className="space-y-3 pt-1">
              <div>
                <label className="text-xs font-medium text-neutral-300 mb-1 block">
                  Quantity (grams)
                </label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  placeholder={`Default serving: ${activeSelectedFood.serving_size_g}g`}
                  value={quantityG}
                  onChange={(e) => setQuantityG(e.target.value === "" ? "" : Number(e.target.value))}
                  required
                />
              </div>

              {calculatedFoodPreview && (
                <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg text-xs space-y-1.5 font-mono">
                  <div className="flex justify-between text-orange-400 font-bold">
                    <span>Calculated Calories:</span>
                    <span>{calculatedFoodPreview.calories} kcal</span>
                  </div>
                  <div className="flex justify-between text-neutral-400 text-[11px]">
                    <span>Macros:</span>
                    <span>
                      {calculatedFoodPreview.protein}g P • {calculatedFoodPreview.carbs}g C •{" "}
                      {calculatedFoodPreview.fat}g F
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModalMode("CHOICE")} className="text-xs">
              Back
            </Button>
            <Button
              type="submit"
              disabled={submitting || !selectedFoodId || !quantityG}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              {submitting ? "Adding..." : "ADD FOOD"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: LOG MACROS DIRECTLY FORM */}
      <Modal isOpen={modalMode === "LOG_MACROS"} onClose={closeModal} title="Log Direct Macros">
        <form onSubmit={handleLogDirectMacros} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Meal Slot</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
              value={selectedMealType}
              onChange={(e) => setSelectedMealType(e.target.value)}
            >
              {MEAL_TYPES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-neutral-300 mb-1 block">Calories (kcal)</label>
              <Input
                type="number"
                step="1"
                min="0"
                placeholder="450"
                value={directCalories}
                onChange={(e) => setDirectCalories(e.target.value === "" ? "" : Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-neutral-300 mb-1 block">Protein (g)</label>
              <Input
                type="number"
                step="0.1"
                min="0"
                placeholder="30"
                value={directProtein}
                onChange={(e) => setDirectProtein(e.target.value === "" ? "" : Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-neutral-300 mb-1 block">Carbs (g)</label>
              <Input
                type="number"
                step="0.1"
                min="0"
                placeholder="50"
                value={directCarbs}
                onChange={(e) => setDirectCarbs(e.target.value === "" ? "" : Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-neutral-300 mb-1 block">Fat (g)</label>
              <Input
                type="number"
                step="0.1"
                min="0"
                placeholder="15"
                value={directFat}
                onChange={(e) => setDirectFat(e.target.value === "" ? "" : Number(e.target.value))}
                required
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-neutral-400 mb-1 block">Fiber (g, optional)</label>
            <Input
              type="number"
              step="0.1"
              min="0"
              placeholder="5"
              value={directFiber}
              onChange={(e) => setDirectFiber(e.target.value === "" ? "" : Number(e.target.value))}
              className="h-8 text-xs"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModalMode("CHOICE")} className="text-xs">
              Back
            </Button>
            <Button
              type="submit"
              disabled={
                submitting ||
                directCalories === "" ||
                directProtein === "" ||
                directCarbs === "" ||
                directFat === ""
              }
              className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
            >
              {submitting ? "Adding..." : "ADD MACROS"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 4: QUICK MEAL SELECTION MODAL */}
      <Modal isOpen={modalMode === "QUICK_MEAL"} onClose={closeModal} title="Log Meal Template">
        <form onSubmit={handleLogQuickMeal} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Select Meal Template</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-amber-500 focus:outline-none"
              value={selectedQuickMealId}
              onChange={(e) => setSelectedQuickMealId(e.target.value === "" ? "" : Number(e.target.value))}
              required
            >
              <option value="">Select template...</option>
              {quickMeals.map((qm) => (
                <option key={qm.id} value={qm.id}>
                  {qm.name} ({qm.meal_type}) — {qm.totals?.calories ? Math.round(qm.totals.calories) : 0} kcal
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={closeModal} className="text-xs">
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || !selectedQuickMealId}
              className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
            >
              {submitting ? "Logging..." : "LOG TEMPLATE"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* DELETE ITEM CONFIRMATION MODAL */}
      <Modal
        isOpen={deletingItemId !== null}
        onClose={() => setDeletingItemId(null)}
        title="Delete Nutrition Entry?"
      >
        <div className="space-y-4 py-2 text-xs">
          <p className="text-neutral-300">
            Are you sure you want to delete this nutrition entry? Your daily totals will be updated automatically.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeletingItemId(null)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => deletingItemId && handleDeleteItem(deletingItemId)}
              disabled={submitting}
              className="bg-red-700 hover:bg-red-800 text-white text-xs font-bold"
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* DELETE TEMPLATE CONFIRMATION MODAL */}
      <Modal
        isOpen={deletingQmId !== null}
        onClose={() => setDeletingQmId(null)}
        title="Delete Meal Template?"
      >
        <div className="space-y-4 py-2 text-xs">
          <p className="text-neutral-300">
            Are you sure you want to delete this meal template? This action will remove the template definition, but will NOT delete any previously logged meals or historical snapshots.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeletingQmId(null)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => deletingQmId && handleDeleteQuickMeal(deletingQmId)}
              disabled={submitting}
              className="bg-red-700 hover:bg-red-800 text-white text-xs font-bold"
            >
              Confirm Delete Template
            </Button>
          </div>
        </div>
      </Modal>

      {/* FOOD MANAGER MODAL */}
      <FoodManagerModal
        isOpen={isFoodManagerOpen}
        onClose={() => setIsFoodManagerOpen(false)}
        foods={foods}
        onFoodsUpdated={loadData}
      />
    </div>
  )
}
