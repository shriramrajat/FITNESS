"use client"

import * as React from "react"
import { nutritionApi, Food, QuickMeal } from "@/lib/api/nutrition"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Plus,
  Trash2,
  Utensils,
  BookOpen,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Search,
} from "lucide-react"

const MEAL_TYPES = [
  { id: "lunch", label: "Lunch / Main Meal" },
  { id: "dinner", label: "Dinner" },
  { id: "breakfast", label: "Breakfast" },
  { id: "snack", label: "Snack / Short Meal" },
  { id: "pre_workout", label: "Pre-Workout" },
  { id: "post_workout", label: "Post-Workout" },
]

export interface TemplateDraftItem {
  id?: number // ID if existing QuickMealItem
  food_id: number
  food_name: string
  brand?: string | null
  quantity_g: number
  calories_per_100g: number
  protein_per_100g: number
  carbs_per_100g: number
  fat_per_100g: number
}

interface MealTemplateModalProps {
  isOpen: boolean
  onClose: () => void
  onTemplateSaved: (savedQm: QuickMeal) => void
  onFoodCreated?: (newFood: Food) => void
  foods: Food[]
  editingQuickMeal?: QuickMeal | null
}

export function MealTemplateModal({
  isOpen,
  onClose,
  onTemplateSaved,
  onFoodCreated,
  foods,
  editingQuickMeal,
}: MealTemplateModalProps) {
  const [name, setName] = React.useState("")
  const [mealType, setMealType] = React.useState("lunch")
  const [draftItems, setDraftItems] = React.useState<TemplateDraftItem[]>([])

  // Food selector state
  const [foodSearch, setFoodSearch] = React.useState("")
  const [selectedFoodId, setSelectedFoodId] = React.useState<number | "">("")
  const [selectedQuantityG, setSelectedQuantityG] = React.useState<number | "">(100)
  const [localFoods, setLocalFoods] = React.useState<Food[]>(foods)

  // Custom food inline creation state
  const [showCreateFood, setShowCreateFood] = React.useState(false)
  const [newFoodName, setNewFoodName] = React.useState("")
  const [newFoodBrand, setNewFoodBrand] = React.useState("")
  const [newFoodServingG, setNewFoodServingG] = React.useState<number | "">(100)
  const [newFoodCalories, setNewFoodCalories] = React.useState<number | "">(0)
  const [newFoodProtein, setNewFoodProtein] = React.useState<number | "">(0)
  const [newFoodCarbs, setNewFoodCarbs] = React.useState<number | "">(0)
  const [newFoodFat, setNewFoodFat] = React.useState<number | "">(0)
  const [newFoodFiber, setNewFoodFiber] = React.useState<number | "">("")
  const [creatingFood, setCreatingFood] = React.useState(false)

  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    setLocalFoods(foods)
  }, [foods])

  // Populate form if editing
  React.useEffect(() => {
    if (editingQuickMeal) {
      setName(editingQuickMeal.name)
      setMealType(editingQuickMeal.meal_type)
      const existingItems: TemplateDraftItem[] = editingQuickMeal.items.map((i) => {
        const foodObj = foods.find((f) => f.id === i.food_id)
        return {
          id: i.id,
          food_id: i.food_id,
          food_name: i.food_name || foodObj?.name || `Food #${i.food_id}`,
          brand: foodObj?.brand,
          quantity_g: Number(i.quantity_g),
          calories_per_100g: foodObj?.calories_per_100g || 0,
          protein_per_100g: foodObj?.protein_per_100g || 0,
          carbs_per_100g: foodObj?.carbs_per_100g || 0,
          fat_per_100g: foodObj?.fat_per_100g || 0,
        }
      })
      setDraftItems(existingItems)
    } else {
      setName("")
      setMealType("lunch")
      setDraftItems([])
    }
    setError(null)
    setFoodSearch("")
    setSelectedFoodId("")
    setSelectedQuantityG(100)
  }, [editingQuickMeal, isOpen, foods])

  // Filter foods by search term
  const filteredFoods = React.useMemo(() => {
    if (!foodSearch.trim()) return localFoods
    const term = foodSearch.toLowerCase()
    return localFoods.filter(
      (f) => f.name.toLowerCase().includes(term) || (f.brand && f.brand.toLowerCase().includes(term))
    )
  }, [localFoods, foodSearch])

  // Selected food object
  const activeSelectedFood = localFoods.find((f) => f.id === Number(selectedFoodId))

  const handleCreateCustomFood = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFoodName.trim()) {
      setError("Food name is required.")
      return
    }
    try {
      setCreatingFood(true)
      setError(null)
      const res = await nutritionApi.createFood({
        name: newFoodName.trim(),
        brand: newFoodBrand.trim() || null,
        serving_size_g: Number(newFoodServingG) || 100,
        calories_per_100g: Number(newFoodCalories) || 0,
        protein_per_100g: Number(newFoodProtein) || 0,
        carbs_per_100g: Number(newFoodCarbs) || 0,
        fat_per_100g: Number(newFoodFat) || 0,
        fiber_per_100g: newFoodFiber !== "" ? Number(newFoodFiber) : null,
      })
      const createdFood = res
      setLocalFoods((prev) => [createdFood, ...prev])
      if (onFoodCreated) {
        onFoodCreated(createdFood)
      }
      setSelectedFoodId(createdFood.id)
      setSelectedQuantityG(createdFood.serving_size_g || 100)
      setShowCreateFood(false)
      setNewFoodName("")
      setNewFoodBrand("")
      setNewFoodCalories(0)
      setNewFoodProtein(0)
      setNewFoodCarbs(0)
      setNewFoodFat(0)
      setNewFoodFiber("")
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to create custom food.")
    } finally {
      setCreatingFood(false)
    }
  }

  // Add food to draft list
  const handleAddIngredient = () => {
    if (!activeSelectedFood || selectedQuantityG === "" || Number(selectedQuantityG) <= 0) {
      setError("Please select a food and enter a valid positive quantity in grams.")
      return
    }
    setError(null)
    const qty = Number(selectedQuantityG)

    // Check if food already in draft items list
    const existingIdx = draftItems.findIndex((i) => i.food_id === activeSelectedFood.id)
    if (existingIdx >= 0) {
      const updated = [...draftItems]
      updated[existingIdx].quantity_g += qty
      setDraftItems(updated)
    } else {
      setDraftItems((prev) => [
        ...prev,
        {
          food_id: activeSelectedFood.id,
          food_name: activeSelectedFood.name,
          brand: activeSelectedFood.brand,
          quantity_g: qty,
          calories_per_100g: activeSelectedFood.calories_per_100g,
          protein_per_100g: activeSelectedFood.protein_per_100g,
          carbs_per_100g: activeSelectedFood.carbs_per_100g,
          fat_per_100g: activeSelectedFood.fat_per_100g,
        },
      ])
    }

    setSelectedFoodId("")
    setSelectedQuantityG(100)
  }

  // Update item quantity in draft list
  const handleUpdateItemQuantity = (index: number, newQty: number) => {
    if (newQty <= 0) return
    const updated = [...draftItems]
    updated[index].quantity_g = newQty
    setDraftItems(updated)
  }

  // Remove item from draft list
  const handleRemoveDraftItem = (index: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== index))
  }

  // Calculate live macro totals for draft items
  const totals = React.useMemo(() => {
    return draftItems.reduce(
      (acc, item) => {
        const factor = item.quantity_g / 100
        acc.calories += item.calories_per_100g * factor
        acc.protein += item.protein_per_100g * factor
        acc.carbs += item.carbs_per_100g * factor
        acc.fat += item.fat_per_100g * factor
        return acc
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    )
  }, [draftItems])

  // Submit form to create or update QuickMeal
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Please enter a template name.")
      return
    }
    if (draftItems.length === 0) {
      setError("Please add at least one food ingredient to the template.")
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      let qm: QuickMeal

      if (editingQuickMeal) {
        // Update existing QuickMeal metadata
        qm = await nutritionApi.updateQuickMeal(editingQuickMeal.id, {
          name: name.trim(),
          meal_type: mealType,
        })

        // Delete existing items not in draft
        const draftIds = new Set(draftItems.map((i) => i.id).filter(Boolean))
        for (const existingItem of editingQuickMeal.items) {
          if (!draftIds.has(existingItem.id)) {
            await nutritionApi.deleteQuickMealItem(existingItem.id)
          }
        }

        // Upsert draft items
        for (const item of draftItems) {
          if (item.id) {
            await nutritionApi.updateQuickMealItem(item.id, { quantity_g: item.quantity_g })
          } else {
            await nutritionApi.addQuickMealItem(qm.id, {
              food_id: item.food_id,
              quantity_g: item.quantity_g,
            })
          }
        }
      } else {
        // Create new QuickMeal
        qm = await nutritionApi.createQuickMeal({
          name: name.trim(),
          meal_type: mealType,
        })

        // Add all draft items
        for (const item of draftItems) {
          await nutritionApi.addQuickMealItem(qm.id, {
            food_id: item.food_id,
            quantity_g: item.quantity_g,
          })
        }
      }

      // Fetch refreshed QuickMeal with full totals and items
      const fullQm = await nutritionApi.getQuickMeals().then((list) =>
        list.find((m) => m.id === qm.id)
      )

      if (fullQm) {
        onTemplateSaved(fullQm)
      } else {
        onTemplateSaved(qm)
      }

      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save meal template.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingQuickMeal ? "Edit Meal Template" : "Create Meal Template"}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* ERROR DISPLAY */}
        {error && (
          <div className="p-3 bg-red-950/40 border border-red-800 text-red-200 text-xs rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-xs text-neutral-400 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TEMPLATE NAME & MEAL TYPE */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-neutral-300 mb-1 block">
              Template Name <span className="text-red-400">*</span>
            </label>
            <Input
              placeholder='e.g., "Rice, Dal & Eggs" or "Oats & Whey"'
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-neutral-300 mb-1 block">Meal Slot Category</label>
            <select
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 h-9 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              value={mealType}
              onChange={(e) => setMealType(e.target.value)}
            >
              {MEAL_TYPES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* INGREDIENT ADDER SECTION */}
        <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-emerald-400" />
              <span>Add Foods from Library</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowCreateFood(!showCreateFood)}
              className="h-7 px-2 text-xs text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40"
            >
              {showCreateFood ? "Cancel New Food" : "+ Create Custom Food"}
            </Button>
          </div>

          {showCreateFood && (
            <form onSubmit={handleCreateCustomFood} className="p-3 bg-neutral-900 border border-emerald-500/30 rounded-lg space-y-3">
              <div className="text-xs font-semibold text-emerald-400">Create New Custom Food Item</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-neutral-400">Food Name *</label>
                  <Input
                    value={newFoodName}
                    onChange={(e) => setNewFoodName(e.target.value)}
                    placeholder="e.g. Masala Oats"
                    className="h-7 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">Brand (Optional)</label>
                  <Input
                    value={newFoodBrand}
                    onChange={(e) => setNewFoodBrand(e.target.value)}
                    placeholder="e.g. Saffola"
                    className="h-7 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                <div>
                  <label className="text-[10px] text-neutral-400">Serving(g)</label>
                  <Input
                    type="number"
                    value={newFoodServingG}
                    onChange={(e) => setNewFoodServingG(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">Cal / 100g</label>
                  <Input
                    type="number"
                    value={newFoodCalories}
                    onChange={(e) => setNewFoodCalories(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">Protein (g)</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={newFoodProtein}
                    onChange={(e) => setNewFoodProtein(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">Carbs (g)</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={newFoodCarbs}
                    onChange={(e) => setNewFoodCarbs(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">Fat (g)</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={newFoodFat}
                    onChange={(e) => setNewFoodFat(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowCreateFood(false)}
                  className="h-7 text-xs text-neutral-400"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={creatingFood}
                  size="sm"
                  className="h-7 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                >
                  {creatingFood ? "Saving..." : "Save & Use Food"}
                </Button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-neutral-500" />
              <Input
                placeholder="Search food library..."
                value={foodSearch}
                onChange={(e) => setFoodSearch(e.target.value)}
                className="h-8 text-xs pl-8"
              />
            </div>

            <select
              className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              value={selectedFoodId}
              onChange={(e) => setSelectedFoodId(e.target.value === "" ? "" : Number(e.target.value))}
            >
              <option value="">Select a food item to add...</option>
              {filteredFoods.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.brand ? `(${f.brand})` : ""} — {f.calories_per_100g} kcal / 100g ({f.protein_per_100g}g P)
                </option>
              ))}
            </select>
          </div>

          {activeSelectedFood && (
            <div className="flex items-center gap-3 pt-1">
              <div className="flex-1">
                <label className="text-[11px] text-neutral-400 mb-1 block">
                  Quantity (grams) — <span className="text-neutral-300 font-mono">Serving: {activeSelectedFood.serving_size_g}g</span>
                </label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={selectedQuantityG}
                  onChange={(e) => setSelectedQuantityG(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <Button
                type="button"
                onClick={handleAddIngredient}
                size="sm"
                className="mt-4 h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Ingredient
              </Button>
            </div>
          )}
        </div>

        {/* DRAFT INGREDIENTS LIST */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white">
              Template Ingredients ({draftItems.length})
            </span>
            <span className="text-[11px] text-neutral-400 font-mono">
              Adjust quantities before saving
            </span>
          </div>

          {draftItems.length === 0 ? (
            <div className="p-6 border border-dashed border-neutral-800 rounded-xl text-center text-xs text-neutral-500 italic">
              No foods added yet. Search and select foods above to build this meal template.
            </div>
          ) : (
            <div className="divide-y divide-neutral-800 border border-neutral-800 rounded-xl overflow-hidden bg-neutral-950">
              {draftItems.map((item, idx) => {
                const factor = item.quantity_g / 100
                const itemCals = Math.round(item.calories_per_100g * factor)
                const itemProt = Math.round(item.protein_per_100g * factor * 10) / 10

                return (
                  <div
                    key={`${item.food_id}-${idx}`}
                    className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-900/40 text-xs"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-white truncate">
                        {item.food_name} {item.brand ? `(${item.brand})` : ""}
                      </div>
                      <div className="text-[11px] text-neutral-400 font-mono mt-0.5">
                        <span className="text-orange-400 font-bold">{itemCals} kcal</span> •{" "}
                        <span className="text-red-400 font-bold">{itemProt}g P</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          min="1"
                          step="5"
                          value={item.quantity_g}
                          onChange={(e) =>
                            handleUpdateItemQuantity(idx, e.target.value === "" ? 0 : Number(e.target.value))
                          }
                          className="h-7 w-20 text-xs font-mono text-center"
                        />
                        <span className="text-[11px] text-neutral-400">g</span>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveDraftItem(idx)}
                        className="h-7 w-7 text-neutral-500 hover:text-red-400 hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* LIVE ESTIMATED MACRO TOTALS */}
        {draftItems.length > 0 && (
          <div className="p-4 bg-gradient-to-r from-emerald-950/40 via-neutral-950 to-blue-950/40 border border-emerald-900/60 rounded-xl space-y-2">
            <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> Live Estimated Template Totals
            </div>

            <div className="grid grid-cols-4 gap-2 text-center font-mono">
              <div className="p-2 bg-black/40 rounded-lg">
                <div className="text-[10px] text-neutral-400 uppercase">Calories</div>
                <div className="text-sm font-bold text-orange-400">{Math.round(totals.calories)}</div>
              </div>
              <div className="p-2 bg-black/40 rounded-lg">
                <div className="text-[10px] text-neutral-400 uppercase">Protein</div>
                <div className="text-sm font-bold text-red-400">{Math.round(totals.protein)}g</div>
              </div>
              <div className="p-2 bg-black/40 rounded-lg">
                <div className="text-[10px] text-neutral-400 uppercase">Carbs</div>
                <div className="text-sm font-bold text-amber-300">{Math.round(totals.carbs)}g</div>
              </div>
              <div className="p-2 bg-black/40 rounded-lg">
                <div className="text-[10px] text-neutral-400 uppercase">Fat</div>
                <div className="text-sm font-bold text-blue-400">{Math.round(totals.fat)}g</div>
              </div>
            </div>
          </div>
        )}

        {/* ACTION BUTTONS */}
        <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-800">
          <Button type="button" variant="ghost" onClick={onClose} className="text-xs">
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={submitting || !name.trim() || draftItems.length === 0}
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-6"
          >
            {submitting ? "Saving Template..." : editingQuickMeal ? "Update Template" : "Save Template"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
