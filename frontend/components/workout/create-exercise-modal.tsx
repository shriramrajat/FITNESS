"use client"

import * as React from "react"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { workoutApi, ExerciseCategory, Exercise } from "@/lib/api/workout"
import { AlertCircle } from "lucide-react"

interface CreateExerciseModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (createdExercise: Exercise) => void
}

const EXERCISE_TYPES = [
  { value: "weighted", label: "Weighted (Weight + Reps)" },
  { value: "bodyweight", label: "Bodyweight (Reps)" },
  { value: "bodyweight_weighted", label: "Bodyweight + Added Weight" },
  { value: "timed", label: "Timed (Duration)" },
  { value: "cardio", label: "Cardio (Duration / Distance)" },
] as const

export function CreateExerciseModal({
  isOpen,
  onClose,
  onSuccess,
}: CreateExerciseModalProps) {
  const [categories, setCategories] = React.useState<ExerciseCategory[]>([])
  const [name, setName] = React.useState("")
  const [categoryId, setCategoryId] = React.useState<number | "">("")
  const [exerciseType, setExerciseType] = React.useState<"weighted" | "bodyweight" | "bodyweight_weighted" | "timed" | "cardio">("weighted")
  const [instructions, setInstructions] = React.useState("")
  
  const [loadingCats, setLoadingCats] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  // Load categories when modal opens
  React.useEffect(() => {
    if (!isOpen) return
    let isMounted = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(null)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingCats(true)
    
    workoutApi.getCategories()
      .then(cats => {
        if (!isMounted) return
        setCategories(cats)
        if (cats.length > 0 && categoryId === "") {
          setCategoryId(cats[0].id)
        }
      })
      .catch(err => {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : "Failed to load exercise categories.")
      })
      .finally(() => {
        if (isMounted) setLoadingCats(false)
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, categoryId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError("Exercise name is required and cannot be blank.")
      return
    }
    if (categoryId === "") {
      setError("Please select an exercise category.")
      return
    }
    if (submitting) return

    setError(null)
    setSubmitting(true)

    try {
      const created = await workoutApi.createExercise({
        name: trimmedName,
        category_id: Number(categoryId),
        exercise_type: exerciseType,
        instructions: instructions.trim() || undefined,
      })

      // Reset form
      setName("")
      setInstructions("")
      onSuccess(created)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create custom exercise.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create Custom Exercise">
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 bg-red-950/50 border border-red-800 text-red-300 text-xs rounded-lg flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* EXERCISE NAME */}
        <div>
          <label className="text-xs font-semibold text-neutral-300 mb-2 block">
            Exercise Name *
          </label>
          <Input
            placeholder="e.g. Incline Dumbbell Press"
            value={name}
            onChange={e => setName(e.target.value)}
            required
            maxLength={100}
          />
        </div>

        {/* CATEGORY SELECTOR */}
        <div>
          <label className="text-xs font-semibold text-neutral-300 mb-2 block">
            Category *
          </label>
          <select
            className="w-full h-11 bg-neutral-950 border border-neutral-700/80 rounded-lg px-3.5 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            value={categoryId}
            onChange={e => setCategoryId(Number(e.target.value))}
            required
            disabled={loadingCats}
          >
            {categories.map(cat => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        {/* EXERCISE TYPE */}
        <div>
          <label className="text-xs font-semibold text-neutral-300 mb-2 block">
            Exercise Type *
          </label>
          <select
            className="w-full h-11 bg-neutral-950 border border-neutral-700/80 rounded-lg px-3.5 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            value={exerciseType}
            onChange={e => setExerciseType(e.target.value as typeof exerciseType)}
            required
          >
            {EXERCISE_TYPES.map(t => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        {/* DESCRIPTION / INSTRUCTIONS */}
        <div>
          <label className="text-xs font-semibold text-neutral-300 mb-2 block">
            Description / Instructions (optional)
          </label>
          <Input
            placeholder="e.g. Set bench to 30 degrees, focus on upper chest contraction"
            value={instructions}
            onChange={e => setInstructions(e.target.value)}
            maxLength={2000}
          />
        </div>

        {/* ACTIONS */}
        <div className="pt-4 border-t border-neutral-800/80 flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={submitting || !name.trim()}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold h-11 px-6 shadow-md"
          >
            {submitting ? "Creating..." : "CREATE EXERCISE"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
