"use client"

import * as React from "react"
import { nutritionApi, Food } from "@/lib/api/nutrition"
import { DailyNutritionResponse, MealItem } from "@/lib/types"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Modal } from "@/components/ui/modal"
import { ProgressBar } from "@/components/ui/progress"
import { Plus } from "lucide-react"

export default function NutritionPage() {
  const [date] = React.useState(getLocalDateString())
  const [summary, setSummary] = React.useState<DailyNutritionResponse | null>(null)
  const [foods, setFoods] = React.useState<Food[]>([])
  const [loading, setLoading] = React.useState(true)

  const [isMealModalOpen, setIsMealModalOpen] = React.useState(false)
  const [selectedFood, setSelectedFood] = React.useState<Food | null>(null)
  const [quantity, setQuantity] = React.useState<number | "">("")
  const [mealType, setMealType] = React.useState("lunch")

  const [error, setError] = React.useState<string | null>(null)

  const loadData = React.useCallback(async () => {
    try {
      const [sum, f] = await Promise.all([
        nutritionApi.getDailySummary(date),
        nutritionApi.getFoods(),
      ])
      setSummary(sum)
      setFoods(f)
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

  const logMeal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFood || quantity === "") return
    setError(null)

    try {
      const meal = await nutritionApi.createMeal({ date, meal_type: mealType })
      await nutritionApi.addMealItem(meal.id, { food_id: selectedFood.id, quantity_g: Number(quantity) })

      setSelectedFood(null)
      setQuantity("")
      setIsMealModalOpen(false)
      loadData()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log meal item.")
    }
  }

  if (loading || !summary) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/4" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Nutrition</h1>
        <Button onClick={() => setIsMealModalOpen(true)}>
          <Plus className="h-4 w-4 mr-2" /> Log Meal
        </Button>
      </div>

      {error && (
        <div className="p-3 bg-red-900/30 border border-red-800 text-red-200 text-sm rounded-md flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-xs text-neutral-400 hover:text-white">Dismiss</button>
        </div>
      )}

      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <div className="text-sm font-medium text-neutral-400 mb-1">Calories</div>
              <div className="text-3xl font-bold text-orange-400">{summary.total_calories}</div>
              <div className="text-xs text-neutral-500 mt-1">/ {summary.target_calories ?? '?'} kcal</div>
              {summary.target_calories && (
                <ProgressBar value={summary.total_calories} max={summary.target_calories} indicatorColor="bg-orange-500" className="mt-2" />
              )}
            </div>
            <div>
              <div className="text-sm font-medium text-neutral-400 mb-1">Protein</div>
              <div className="text-3xl font-bold text-red-400">{summary.total_protein_g}</div>
              <div className="text-xs text-neutral-500 mt-1">/ {summary.target_protein_g ?? '?'} g</div>
              {summary.target_protein_g && (
                <ProgressBar value={summary.total_protein_g} max={summary.target_protein_g} indicatorColor="bg-red-500" className="mt-2" />
              )}
            </div>
            <div>
              <div className="text-sm font-medium text-neutral-400 mb-1">Carbs</div>
              <div className="text-3xl font-bold">{summary.total_carbs_g} <span className="text-sm text-neutral-500 font-normal">g</span></div>
            </div>
            <div>
              <div className="text-sm font-medium text-neutral-400 mb-1">Fat</div>
              <div className="text-3xl font-bold">{summary.total_fat_g} <span className="text-sm text-neutral-500 font-normal">g</span></div>
            </div>
          </div>
        </CardContent>
      </Card>

      <h2 className="text-lg font-semibold mt-8 mb-4">Today&apos;s Meals</h2>
      {(!summary.meals || summary.meals.length === 0) ? (
        <Card className="bg-neutral-900/50 border-neutral-800 border-dashed">
          <CardContent className="p-8 text-center text-neutral-500">
            No meals logged today.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {summary.meals.map(meal => (
            <Card key={meal.id}>
              <CardHeader className="py-3 border-b border-neutral-800">
                <CardTitle className="text-sm capitalize text-neutral-300 flex justify-between">
                  <span>{meal.meal_type}</span>
                  <span className="text-orange-400 font-bold">{meal.total_calories} kcal</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {meal.items.map((item: MealItem) => {
                  const food = foods.find(f => f.id === item.food_id)
                  return (
                    <div key={item.id} className="flex justify-between items-center p-3 border-b border-neutral-800/50 last:border-0">
                      <div>
                        <div className="text-sm font-medium">{food?.name ?? 'Unknown Food'}</div>
                        <div className="text-xs text-neutral-400">{item.quantity_g}g</div>
                      </div>
                      <div className="text-sm font-medium">{item.calories} kcal</div>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ADD MEAL MODAL */}
      <Modal isOpen={isMealModalOpen} onClose={() => setIsMealModalOpen(false)} title="Log Meal">
        <form onSubmit={logMeal} className="space-y-4">
          <div>
            <label className="text-xs text-neutral-400 font-medium mb-1 block">Meal Type</label>
            <select
              className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm"
              value={mealType}
              onChange={e => setMealType(e.target.value)}
            >
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
              <option value="snack">Snack</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-neutral-400 font-medium mb-1 block">Food Item</label>
            <select
              className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm"
              value={selectedFood?.id ?? ""}
              onChange={e => setSelectedFood(foods.find(f => f.id === Number(e.target.value)) ?? null)}
            >
              <option value="">Select a food...</option>
              {foods.map(f => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.calories} kcal / {f.serving_size_g}g)
                </option>
              ))}
            </select>
          </div>
          {selectedFood && (
            <div>
              <label className="text-xs text-neutral-400 font-medium mb-1 block">Quantity (grams)</label>
              <Input
                type="number"
                value={quantity}
                onChange={e => setQuantity(e.target.value === "" ? "" : Number(e.target.value))}
                required
              />
              <div className="mt-4 p-3 bg-neutral-800 rounded-md flex justify-between text-sm">
                <div>Calculated Calories:</div>
                <div className="font-bold text-orange-400">
                  {quantity
                    ? Math.round((Number(quantity) / selectedFood.serving_size_g) * selectedFood.calories)
                    : 0} kcal
                </div>
              </div>
            </div>
          )}
          <div className="pt-4 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setIsMealModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={!selectedFood || !quantity}>Save Item</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
