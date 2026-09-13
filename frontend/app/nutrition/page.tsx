"use client"

import * as React from "react"
import { nutritionApi, Food, Meal, MealItem, QuickMeal } from "@/lib/api/nutrition"
import { DailyNutritionResponse } from "@/lib/types"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Modal } from "@/components/ui/modal"
import { ProgressBar } from "@/components/ui/progress"
import {
  Utensils,
  Plus,
  Trash2,
  PieChart,
  BookOpen,
  Zap,
  AlertCircle,
} from "lucide-react"

type ModalMode = "CHOICE" | "LOG_FOOD" | "LOG_MACROS" | "QUICK_MEAL" | null

const MEAL_TYPES = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "snack", label: "Snack" },
  { id: "pre_workout", label: "Pre-Workout" },
  { id: "post_workout", label: "Post-Workout" },
]

export default function NutritionPage() {
  const [date] = React.useState(getLocalDateString())
  const [summary, setSummary] = React.useState<DailyNutritionResponse | null>(null)
  const [meals, setMeals] = React.useState<Meal[]>([])
  const [foods, setFoods] = React.useState<Food[]>([])
  const [quickMeals, setQuickMeals] = React.useState<QuickMeal[]>([])
  
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  // Modal State
  const [modalMode, setModalMode] = React.useState<ModalMode>(null)
  const [deletingItemId, setDeletingItemId] = React.useState<number | null>(null)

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

  const loadData = React.useCallback(async () => {
    try {
      const [sum, mList, fList, qmList] = await Promise.all([
        nutritionApi.getDailySummary(date),
        nutritionApi.getMeals(date),
        nutritionApi.getFoods(),
        nutritionApi.getQuickMeals(),
      ])
      setSummary(sum)
      setMeals(mList)
      setFoods(fList)
      setQuickMeals(qmList)
      setError(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load nutrition data.")
    } finally {
      setLoading(false)
    }
  }, [date])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])

  const openLogModal = () => {
    setError(null)
    setModalMode("CHOICE")
    setSelectedMealType("breakfast")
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
  }

  // Get or Create Meal for selected meal type on current date
  const getOrCreateMeal = async (mealType: string): Promise<Meal> => {
    const existing = meals.find(m => m.meal_type === mealType)
    if (existing) return existing
    return await nutritionApi.createMeal({ date, meal_type: mealType })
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
      await nutritionApi.logQuickMeal(Number(selectedQuickMealId), { date })
      await loadData()
      closeModal()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log quick meal.")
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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete item.")
    } finally {
      setSubmitting(false)
    }
  }

  // Selected Food for calculation preview
  const activeSelectedFood = foods.find(f => f.id === Number(selectedFoodId))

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
    return foods.filter(f => f.name.toLowerCase().includes(term) || (f.brand && f.brand.toLowerCase().includes(term)))
  }, [foods, foodSearch])

  // Total items count across all meals today
  const totalItemsCount = React.useMemo(() => {
    return meals.reduce((count, m) => count + (m.items ? m.items.length : 0), 0)
  }, [meals])

  if (loading || !summary) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/4" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-12">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Nutrition</h1>
          <p className="text-xs text-neutral-400">Daily calorie and macro tracking</p>
        </div>

        <div className="flex items-center gap-2">
          {quickMeals.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setError(null)
                setModalMode("QUICK_MEAL")
              }}
              className="text-xs border-neutral-700 hover:bg-neutral-800"
            >
              <Zap className="h-3.5 w-3.5 mr-1 text-amber-400" /> + Quick Meal
            </Button>
          )}
          <Button
            onClick={openLogModal}
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
          >
            <Plus className="h-4 w-4 mr-1" /> + LOG
          </Button>
        </div>
      </div>

      {/* ERROR ALERT */}
      {error && (
        <div className="p-4 bg-red-950/40 border border-red-800 text-red-200 text-sm rounded-lg flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-xs text-neutral-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* TOP SECTION: TODAY'S NUTRITION SUMMARY */}
      <Card className="border-neutral-800 bg-neutral-900/60 rounded-2xl shadow-lg">
        <CardContent className="p-6 sm:p-7">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {/* Calories */}
            <div>
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-1.5">
                Calories
              </div>
              <div className="text-2xl font-mono font-bold text-orange-400">
                {Math.round(summary.calories)}{" "}
                <span className="text-xs text-neutral-400 font-normal">
                  / {summary.calorie_target ?? "?"} kcal
                </span>
              </div>
              {summary.calorie_target && (
                <ProgressBar
                  value={Number(summary.calories)}
                  max={summary.calorie_target}
                  indicatorColor="bg-orange-500"
                  className="mt-2.5 h-2"
                />
              )}
            </div>

            {/* Protein */}
            <div>
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-1.5">
                Protein
              </div>
              <div className="text-2xl font-mono font-bold text-red-400">
                {Math.round(summary.protein_g)}{" "}
                <span className="text-xs text-neutral-400 font-normal">
                  / {summary.protein_target_g ?? "?"} g
                </span>
              </div>
              {summary.protein_target_g && (
                <ProgressBar
                  value={Number(summary.protein_g)}
                  max={summary.protein_target_g}
                  indicatorColor="bg-red-500"
                  className="mt-2.5 h-2"
                />
              )}
            </div>

            {/* Carbs */}
            <div>
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-1.5">
                Carbs
              </div>
              <div className="text-2xl font-mono font-bold text-amber-300">
                {Math.round(summary.carbs_g)}{" "}
                <span className="text-xs text-neutral-400 font-normal">g</span>
              </div>
            </div>

            {/* Fat */}
            <div>
              <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-1.5">
                Fat
              </div>
              <div className="text-2xl font-mono font-bold text-blue-400">
                {Math.round(summary.fat_g)}{" "}
                <span className="text-xs text-neutral-400 font-normal">g</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* LOGGED ITEMS LIST / EMPTY STATE */}
      {totalItemsCount === 0 ? (
        <Card className="border-dashed border-neutral-800 bg-neutral-900/30 rounded-2xl">
          <CardContent className="py-12 px-6 sm:px-8 text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-orange-950/80 border border-orange-800 flex items-center justify-center mx-auto text-orange-400">
              <Utensils className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">No nutrition logged today</h3>
              <p className="text-xs text-neutral-400 max-w-sm mx-auto mt-1">
                Log food from your library or log macros directly to keep your daily nutrition on target.
              </p>
            </div>
            <Button
              size="lg"
              onClick={openLogModal}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-8 h-11"
            >
              <Plus className="h-4 w-4 mr-2" /> + LOG
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <span>Today&apos;s Meals</span>
            <span className="text-xs text-neutral-400 font-normal font-mono">({totalItemsCount} items)</span>
          </h2>

          <div className="space-y-5">
            {MEAL_TYPES.map((mType) => {
              const mealGroup = meals.find(m => m.meal_type === mType.id)
              if (!mealGroup || !mealGroup.items || mealGroup.items.length === 0) return null

              const mealCal = Math.round(
                mealGroup.items.reduce((sum, item) => sum + Number(item.snapshot_calories), 0)
              )
              const mealProt = Math.round(
                mealGroup.items.reduce((sum, item) => sum + Number(item.snapshot_protein_g), 0)
              )
              const mealCarbs = Math.round(
                mealGroup.items.reduce((sum, item) => sum + Number(item.snapshot_carbs_g), 0)
              )
              const mealFat = Math.round(
                mealGroup.items.reduce((sum, item) => sum + Number(item.snapshot_fat_g), 0)
              )

              return (
                <Card key={mType.id} className="border-neutral-800 bg-neutral-900/60 rounded-2xl shadow-md overflow-hidden">
                  <CardHeader className="py-4 px-6 border-b border-neutral-800/80 flex flex-row items-center justify-between space-y-0">
                    <div className="font-semibold text-sm text-white capitalize flex items-center gap-2">
                      <span>{mType.label}</span>
                    </div>

                    <div className="text-xs font-mono font-medium text-neutral-300 flex items-center gap-3">
                      <span className="text-orange-400 font-bold">{mealCal} kcal</span>
                      <span className="text-neutral-500">
                        {mealProt}P • {mealCarbs}C • {mealFat}F
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="p-0 divide-y divide-neutral-800/60">
                    {mealGroup.items.map((item: MealItem) => {
                      const isDirectMacro = item.food_id === null
                      const itemName = isDirectMacro ? "Manual macros" : (item.food_name || "Food Item")

                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between p-3 px-4 hover:bg-neutral-800/30 transition-colors text-xs"
                        >
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded bg-neutral-950 border border-neutral-800 text-neutral-400">
                              {isDirectMacro ? <PieChart className="h-4 w-4 text-blue-400" /> : <BookOpen className="h-4 w-4 text-emerald-400" />}
                            </div>

                            <div>
                              <div className="font-semibold text-white flex items-center gap-2">
                                <span>{itemName}</span>
                                {isDirectMacro && (
                                  <span className="px-1.5 py-0.2 text-[10px] uppercase font-bold bg-blue-950 text-blue-400 border border-blue-800 rounded">
                                    Direct
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-neutral-400 mt-0.5 font-mono">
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
                              className="h-7 w-7 text-neutral-400 hover:text-red-400 hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: LOG CHOICE (FOOD vs MACROS)                                      */}
      {/* ========================================================================= */}
      <Modal
        isOpen={modalMode === "CHOICE"}
        onClose={closeModal}
        title="LOG NUTRITION"
      >
        <div className="space-y-4 py-2">
          <p className="text-xs text-neutral-400">Choose how you want to log your nutrition today:</p>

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
                    Select items from your food library with automated macro calculation.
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
                    Enter calories and macros directly without selecting a food library item.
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

      {/* ========================================================================= */}
      {/* MODAL 2: LOG FOOD FORM                                                    */}
      {/* ========================================================================= */}
      <Modal
        isOpen={modalMode === "LOG_FOOD"}
        onClose={closeModal}
        title="Log Food"
      >
        <form onSubmit={handleLogFood} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Select Meal</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              value={selectedMealType}
              onChange={e => setSelectedMealType(e.target.value)}
            >
              {MEAL_TYPES.map(m => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Select Food</label>
            <Input
              placeholder="Search food library..."
              value={foodSearch}
              onChange={e => setFoodSearch(e.target.value)}
              className="h-8 text-xs mb-2"
            />
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none max-h-40"
              value={selectedFoodId}
              onChange={e => setSelectedFoodId(e.target.value === "" ? "" : Number(e.target.value))}
              required
            >
              <option value="">Select a food...</option>
              {filteredFoods.map(f => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.brand ? `(${f.brand})` : ""} — {f.calories_per_100g} kcal / 100g
                </option>
              ))}
            </select>
          </div>

          {activeSelectedFood && (
            <div className="space-y-3 pt-1">
              <div>
                <label className="text-xs font-medium text-neutral-300 mb-1 block">Quantity (grams)</label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  placeholder={`Default serving: ${activeSelectedFood.serving_size_g}g`}
                  value={quantityG}
                  onChange={e => setQuantityG(e.target.value === "" ? "" : Number(e.target.value))}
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
                      {calculatedFoodPreview.protein}g P • {calculatedFoodPreview.carbs}g C • {calculatedFoodPreview.fat}g F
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

      {/* ========================================================================= */}
      {/* MODAL 3: LOG MACROS DIRECTLY FORM                                         */}
      {/* ========================================================================= */}
      <Modal
        isOpen={modalMode === "LOG_MACROS"}
        onClose={closeModal}
        title="Log Macros Directly"
      >
        <form onSubmit={handleLogDirectMacros} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Meal</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
              value={selectedMealType}
              onChange={e => setSelectedMealType(e.target.value)}
            >
              {MEAL_TYPES.map(m => (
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
                onChange={e => setDirectCalories(e.target.value === "" ? "" : Number(e.target.value))}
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
                onChange={e => setDirectProtein(e.target.value === "" ? "" : Number(e.target.value))}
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
                onChange={e => setDirectCarbs(e.target.value === "" ? "" : Number(e.target.value))}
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
                onChange={e => setDirectFat(e.target.value === "" ? "" : Number(e.target.value))}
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
              onChange={e => setDirectFiber(e.target.value === "" ? "" : Number(e.target.value))}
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

      {/* ========================================================================= */}
      {/* MODAL 4: QUICK MEAL SELECTION MODAL                                       */}
      {/* ========================================================================= */}
      <Modal
        isOpen={modalMode === "QUICK_MEAL"}
        onClose={closeModal}
        title="Log Quick Meal Template"
      >
        <form onSubmit={handleLogQuickMeal} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Select Quick Meal</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-amber-500 focus:outline-none"
              value={selectedQuickMealId}
              onChange={e => setSelectedQuickMealId(e.target.value === "" ? "" : Number(e.target.value))}
              required
            >
              <option value="">Select template...</option>
              {quickMeals.map(qm => (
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
              {submitting ? "Logging..." : "LOG QUICK MEAL"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* DELETE CONFIRMATION MODAL                                                 */}
      {/* ========================================================================= */}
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
    </div>
  )
}
