"use client"

import * as React from "react"
import { nutritionApi, Food } from "@/lib/api/nutrition"
import { getErrorMessage } from "@/lib/api/client"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Search, Plus, Edit2, Trash2, BookOpen, AlertCircle, CheckCircle2 } from "lucide-react"

interface FoodManagerModalProps {
  isOpen: boolean
  onClose: () => void
  foods: Food[]
  onFoodsUpdated: () => void
}

export function FoodManagerModal({
  isOpen,
  onClose,
  foods,
  onFoodsUpdated,
}: FoodManagerModalProps) {
  const [search, setSearch] = React.useState("")
  const [editingFood, setEditingFood] = React.useState<Food | null>(null)
  const [isCreating, setIsCreating] = React.useState(false)

  // Form state
  const [name, setName] = React.useState("")
  const [brand, setBrand] = React.useState("")
  const [servingG, setServingG] = React.useState<number | "">(100)
  const [calories, setCalories] = React.useState<number | "">(0)
  const [protein, setProtein] = React.useState<number | "">(0)
  const [carbs, setCarbs] = React.useState<number | "">(0)
  const [fat, setFat] = React.useState<number | "">(0)
  const [fiber, setFiber] = React.useState<number | "">("")

  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [success, setSuccess] = React.useState<string | null>(null)
  const [deletingId, setDeletingId] = React.useState<number | null>(null)

  const filteredFoods = React.useMemo(() => {
    if (!search.trim()) return foods
    const term = search.toLowerCase()
    return foods.filter(
      (f) => f.name.toLowerCase().includes(term) || (f.brand && f.brand.toLowerCase().includes(term))
    )
  }, [foods, search])

  const openCreateForm = () => {
    setEditingFood(null)
    setName("")
    setBrand("")
    setServingG(100)
    setCalories(0)
    setProtein(0)
    setCarbs(0)
    setFat(0)
    setFiber("")
    setError(null)
    setSuccess(null)
    setIsCreating(true)
  }

  const openEditForm = (food: Food) => {
    setIsCreating(false)
    setEditingFood(food)
    setName(food.name)
    setBrand(food.brand || "")
    setServingG(food.serving_size_g || 100)
    setCalories(food.calories_per_100g || 0)
    setProtein(food.protein_per_100g || 0)
    setCarbs(food.carbs_per_100g || 0)
    setFat(food.fat_per_100g || 0)
    setFiber(food.fiber_per_100g !== undefined && food.fiber_per_100g !== null ? food.fiber_per_100g : "")
    setError(null)
    setSuccess(null)
  }

  const cancelForm = () => {
    setIsCreating(false)
    setEditingFood(null)
    setError(null)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Food name is required.")
      return
    }

    try {
      setLoading(true)
      setError(null)
      setSuccess(null)

      const payload = {
        name: name.trim(),
        brand: brand.trim() || null,
        serving_size_g: Number(servingG) || 100,
        calories_per_100g: Number(calories) || 0,
        protein_per_100g: Number(protein) || 0,
        carbs_per_100g: Number(carbs) || 0,
        fat_per_100g: Number(fat) || 0,
        fiber_per_100g: fiber !== "" ? Number(fiber) : null,
      }

      if (editingFood) {
        await nutritionApi.updateFood(editingFood.id, payload)
        setSuccess(`Updated "${name}" successfully.`)
      } else {
        await nutritionApi.createFood(payload)
        setSuccess(`Created "${name}" successfully.`)
      }

      onFoodsUpdated()
      setIsCreating(false)
      setEditingFood(null)
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to save food details."))
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (food: Food) => {
    if (!confirm(`Are you sure you want to delete/archive "${food.name}"?`)) return

    try {
      setDeletingId(food.id)
      setError(null)
      setSuccess(null)
      await nutritionApi.deleteFood(food.id)
      setSuccess(`Removed "${food.name}" from library.`)
      onFoodsUpdated()
    } catch (err: unknown) {
      setError(getErrorMessage(err, `Cannot delete food "${food.name}".`))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="FOOD LIBRARY MANAGER">
      <div className="space-y-4 py-2 text-white">
        {error && (
          <div className="p-3 bg-red-950/80 border border-red-800 rounded-lg text-red-200 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="p-3 bg-emerald-950/80 border border-emerald-800 rounded-lg text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{success}</span>
          </div>
        )}

        {/* CREATE / EDIT FORM */}
        {(isCreating || editingFood) ? (
          <form onSubmit={handleSave} className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                {editingFood ? `Edit "${editingFood.name}"` : "Create Custom Food Item"}
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={cancelForm} className="h-6 text-xs text-neutral-400">
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">Food Name *</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Greek Yogurt"
                  className="h-8 text-xs"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">Brand / Manufacturer</label>
                <Input
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Epigamia"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">Serving Size (g)</label>
                <Input
                  type="number"
                  value={servingG}
                  onChange={(e) => setServingG(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">Calories / 100g (kcal)</label>
                <Input
                  type="number"
                  value={calories}
                  onChange={(e) => setCalories(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">Protein / 100g (g)</label>
                <Input
                  type="number"
                  step="0.1"
                  value={protein}
                  onChange={(e) => setProtein(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">Carbs / 100g (g)</label>
                <Input
                  type="number"
                  step="0.1"
                  value={carbs}
                  onChange={(e) => setCarbs(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">Fat / 100g (g)</label>
                <Input
                  type="number"
                  step="0.1"
                  value={fat}
                  onChange={(e) => setFat(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">Fiber / 100g (g, opt)</label>
                <Input
                  type="number"
                  step="0.1"
                  value={fiber}
                  onChange={(e) => setFiber(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs font-mono"
                  placeholder="Optional"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={cancelForm} className="h-8 text-xs text-neutral-400">
                Cancel
              </Button>
              <Button type="submit" disabled={loading} size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs">
                {loading ? "Saving..." : editingFood ? "Save Changes" : "Create Food"}
              </Button>
            </div>
          </form>
        ) : (
          /* FOOD LIST HEADER & SEARCH */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="relative flex-1 mr-2">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-neutral-500" />
                <Input
                  placeholder="Search food library..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 text-xs pl-8 bg-neutral-900 border-neutral-800"
                />
              </div>
              <Button onClick={openCreateForm} size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0">
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Custom Food
              </Button>
            </div>

            {/* FOOD ITEMS LIST */}
            <div className="max-h-80 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {filteredFoods.length === 0 ? (
                <div className="text-center py-8 text-neutral-500 text-xs bg-neutral-950 rounded-xl border border-neutral-900">
                  <BookOpen className="h-6 w-6 mx-auto mb-2 opacity-40" />
                  No foods found. Click "Add Custom Food" to create your first entry.
                </div>
              ) : (
                filteredFoods.map((food) => (
                  <div key={food.id} className="p-3 bg-neutral-950 border border-neutral-800 rounded-xl flex items-center justify-between group hover:border-neutral-700 transition-all">
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>{food.name}</span>
                        {food.brand && <span className="text-[10px] text-neutral-400 font-normal">({food.brand})</span>}
                      </div>
                      <div className="text-[11px] text-neutral-400 font-mono mt-0.5">
                        {food.calories_per_100g} kcal / 100g | {food.protein_per_100g}g P | {food.carbs_per_100g}g C | {food.fat_per_100g}g F
                        <span className="text-neutral-500 ml-1">(Serving: {food.serving_size_g}g)</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditForm(food)}
                        className="h-7 w-7 p-0 text-neutral-400 hover:text-white hover:bg-neutral-900"
                        title="Edit Food"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={deletingId === food.id}
                        onClick={() => handleDelete(food)}
                        className="h-7 w-7 p-0 text-neutral-500 hover:text-red-400 hover:bg-red-950/40"
                        title="Delete Food"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
