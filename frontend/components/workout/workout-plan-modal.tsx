"use client"

import * as React from "react"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { workoutApi, WorkoutPlan, WorkoutPlanExercise, Exercise, WorkoutTemplate } from "@/lib/api/workout"
import { CreateExerciseModal } from "@/components/workout/create-exercise-modal"
import { Plus, Trash2, ArrowUp, ArrowDown, AlertTriangle, Dumbbell, Flame, Sparkles } from "lucide-react"

interface WorkoutPlanModalProps {
  isOpen: boolean
  onClose: () => void
  plan: WorkoutPlan | null
  exercises: Exercise[]
  onSaveSuccess: () => void
  onExerciseCreated?: (newExercise: Exercise) => void
}

export function WorkoutPlanModal({
  isOpen,
  onClose,
  plan,
  exercises,
  onSaveSuccess,
  onExerciseCreated,
}: WorkoutPlanModalProps) {
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [warmupTemplateId, setWarmupTemplateId] = React.useState<number | "">("")
  const [cooldownTemplateId, setCooldownTemplateId] = React.useState<number | "">("")
  
  const [warmupTemplates, setWarmupTemplates] = React.useState<WorkoutTemplate[]>([])
  const [cooldownTemplates, setCooldownTemplates] = React.useState<WorkoutTemplate[]>([])

  const [currentPlan, setCurrentPlan] = React.useState<WorkoutPlan | null>(null)
  const [planExercises, setPlanExercises] = React.useState<WorkoutPlanExercise[]>([])
  const [isCreateExOpen, setIsCreateExOpen] = React.useState(false)
  
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false)

  // New plan exercise form state
  const [selectedExId, setSelectedExId] = React.useState<number | "">("")
  const [targetSets, setTargetSets] = React.useState<number>(3)
  const [targetReps, setTargetReps] = React.useState<number | "">(10)
  const [targetWeight, setTargetWeight] = React.useState<number | "">("")
  const [targetRest, setTargetRest] = React.useState<number | "">(60)
  const [exNotes, setExNotes] = React.useState<string>("")

  // Fetch available templates when modal opens
  React.useEffect(() => {
    if (!isOpen) return
    let isMounted = true
    async function loadTemplates() {
      try {
        const [wTpls, cTpls] = await Promise.all([
          workoutApi.getTemplates({ template_type: "warmup", is_active: true }),
          workoutApi.getTemplates({ template_type: "cooldown", is_active: true }),
        ])
        if (isMounted) {
          setWarmupTemplates(wTpls)
          setCooldownTemplates(cTpls)
        }
      } catch (err) {
        console.error("Failed to load templates", err)
      }
    }
    loadTemplates()
    return () => { isMounted = false }
  }, [isOpen])

  const loadPlanExercises = React.useCallback(async (planId: number) => {
    try {
      const pes = await workoutApi.getPlanExercises(planId)
      setPlanExercises(pes.sort((a, b) => a.position - b.position))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load plan exercises.")
    }
  }, [])

  // Load plan details when modal opens or plan changes
  React.useEffect(() => {
    if (!isOpen) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(null)
    setShowDeleteConfirm(false)

    if (plan) {
      setName(plan.name)
      setDescription(plan.description || "")
      setWarmupTemplateId(plan.warmup_template_id ?? "")
      setCooldownTemplateId(plan.cooldown_template_id ?? "")
      setCurrentPlan(plan)
      loadPlanExercises(plan.id)
    } else {
      setName("")
      setDescription("")
      setWarmupTemplateId("")
      setCooldownTemplateId("")
      setCurrentPlan(null)
      setPlanExercises([])
    }
  }, [isOpen, plan, loadPlanExercises])

  const handleSavePlanInfo = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        warmup_template_id: warmupTemplateId === "" ? null : Number(warmupTemplateId),
        cooldown_template_id: cooldownTemplateId === "" ? null : Number(cooldownTemplateId),
      }

      if (currentPlan) {
        const updated = await workoutApi.updatePlan(currentPlan.id, payload)
        setCurrentPlan(updated)
      } else {
        const created = await workoutApi.createPlan(payload)
        setCurrentPlan(created)
      }
      onSaveSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save workout plan.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleAddExercise = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentPlan || !selectedExId || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const nextPos = planExercises.length + 1
      await workoutApi.addPlanExercise(currentPlan.id, {
        exercise_id: Number(selectedExId),
        position: nextPos,
        target_sets: targetSets,
        target_reps: targetReps === "" ? null : Number(targetReps),
        target_weight_kg: targetWeight === "" ? null : Number(targetWeight),
        target_rest_seconds: targetRest === "" ? null : Number(targetRest),
        notes: exNotes.trim() || null,
      })
      await loadPlanExercises(currentPlan.id)
      setSelectedExId("")
      setTargetSets(3)
      setTargetReps(10)
      setTargetWeight("")
      setTargetRest(60)
      setExNotes("")
      onSaveSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add exercise to plan.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteExercise = async (planExId: number) => {
    if (!currentPlan || submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await workoutApi.deletePlanExercise(currentPlan.id, planExId)
      await loadPlanExercises(currentPlan.id)
      onSaveSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete exercise.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleMoveExercise = async (index: number, direction: 'up' | 'down') => {
    if (!currentPlan || submitting) return
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= planExercises.length) return

    setError(null)
    setSubmitting(true)
    try {
      const itemA = planExercises[index]
      const itemB = planExercises[targetIndex]

      // Swap positions
      await workoutApi.updatePlanExercise(currentPlan.id, itemA.id, { position: itemB.position })
      await workoutApi.updatePlanExercise(currentPlan.id, itemB.id, { position: itemA.position })

      await loadPlanExercises(currentPlan.id)
      onSaveSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to reorder exercises.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeletePlan = async () => {
    if (!currentPlan || submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await workoutApi.deletePlan(currentPlan.id)
      onSaveSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete plan.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={currentPlan ? `Edit Plan: ${currentPlan.name}` : "Create Workout Plan"}
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3 bg-red-950/50 border border-red-800 text-red-300 text-xs rounded-md">
            {error}
          </div>
        )}

        {/* PLAN NAME & DESCRIPTION FORM */}
        <form onSubmit={handleSavePlanInfo} className="space-y-3 bg-neutral-950/40 p-4 border border-neutral-800/80 rounded-lg">
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Plan Name</label>
            <Input
              placeholder="e.g. Upper Body Hypertrophy"
              value={name}
              onChange={e => setName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-300 mb-1 block">Description (optional)</label>
            <Input
              placeholder="e.g. Chest, Back, Arms focused routine"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-xs font-medium text-amber-400 mb-1 flex items-center gap-1 block">
                <Flame className="h-3.5 w-3.5" /> Warm-Up
              </label>
              <select
                className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-amber-500 focus:outline-none"
                value={warmupTemplateId}
                onChange={e => setWarmupTemplateId(e.target.value === "" ? "" : Number(e.target.value))}
              >
                <option value="">None</option>
                {warmupTemplates.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-indigo-400 mb-1 flex items-center gap-1 block">
                <Sparkles className="h-3.5 w-3.5" /> Cooldown
              </label>
              <select
                className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                value={cooldownTemplateId}
                onChange={e => setCooldownTemplateId(e.target.value === "" ? "" : Number(e.target.value))}
              >
                <option value="">None</option>
                {cooldownTemplates.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Button type="submit" disabled={submitting || !name.trim()} size="sm" className="bg-emerald-600 hover:bg-emerald-700 w-full">
            {currentPlan ? "Update Plan Info" : "Save Plan & Add Exercises"}
          </Button>
        </form>

        {currentPlan && (
          <div className="space-y-4 pt-2 border-t border-neutral-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Dumbbell className="h-4 w-4 text-emerald-400" /> Plan Exercises ({planExercises.length})
              </h3>
            </div>

            {/* ADD EXERCISE FORM */}
            <form onSubmit={handleAddExercise} className="space-y-3 bg-neutral-900 p-3.5 border border-neutral-800 rounded-lg">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-neutral-300">Add Exercise to Plan</div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsCreateExOpen(true)}
                  className="h-7 text-xs text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40 px-2"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> CREATE EXERCISE
                </Button>
              </div>
              <div>
                <select
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  value={selectedExId}
                  onChange={e => setSelectedExId(e.target.value === "" ? "" : Number(e.target.value))}
                  required
                >
                  <option value="">Select exercise...</option>
                  {exercises.map(ex => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({typeof ex.category === 'object' ? ex.category.name : ex.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-[11px] text-neutral-400 block mb-0.5">Target Sets</label>
                  <Input
                    type="number"
                    min="1"
                    value={targetSets}
                    onChange={e => setTargetSets(Number(e.target.value))}
                    className="h-8 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="text-[11px] text-neutral-400 block mb-0.5">Target Reps</label>
                  <Input
                    type="number"
                    min="1"
                    placeholder="10"
                    value={targetReps}
                    onChange={e => setTargetReps(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-neutral-400 block mb-0.5">Target Weight (kg)</label>
                  <Input
                    type="number"
                    step="0.5"
                    min="0"
                    placeholder="Auto"
                    value={targetWeight}
                    onChange={e => setTargetWeight(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-neutral-400 block mb-0.5">Rest (sec)</label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="60"
                    value={targetRest}
                    onChange={e => setTargetRest(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div>
                <Input
                  placeholder="Exercise Notes (e.g. Pause at bottom)"
                  value={exNotes}
                  onChange={e => setExNotes(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <Button
                type="submit"
                disabled={submitting || !selectedExId}
                size="sm"
                variant="secondary"
                className="w-full h-8 text-xs"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Exercise
              </Button>
            </form>

            {/* EXERCISES LIST */}
            {planExercises.length === 0 ? (
              <div className="text-center py-6 text-xs text-neutral-500 border border-dashed border-neutral-800 rounded-lg">
                No exercises added to this plan yet. Use the form above to add exercises.
              </div>
            ) : (
              <div className="space-y-2">
                {planExercises.map((pe, idx) => (
                  <div
                    key={pe.id}
                    className="flex items-center justify-between p-3 bg-neutral-900 border border-neutral-800 rounded-lg text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-neutral-500 w-4 text-right">{idx + 1}.</span>
                      <div>
                        <div className="font-medium text-white">{pe.exercise?.name || `Exercise #${pe.exercise_id}`}</div>
                        <div className="text-[11px] text-neutral-400 flex items-center gap-2 mt-0.5">
                          <span>{pe.target_sets} sets</span>
                          {pe.target_reps && <span>× {pe.target_reps} reps</span>}
                          {pe.target_weight_kg && <span>@ {pe.target_weight_kg}kg</span>}
                          {pe.target_rest_seconds && <span>({pe.target_rest_seconds}s rest)</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-neutral-400 hover:text-white"
                        onClick={() => handleMoveExercise(idx, 'up')}
                        disabled={idx === 0 || submitting}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-neutral-400 hover:text-white"
                        onClick={() => handleMoveExercise(idx, 'down')}
                        disabled={idx === planExercises.length - 1 || submitting}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-red-400 hover:text-red-300 hover:bg-red-950/40"
                        onClick={() => handleDeleteExercise(pe.id)}
                        disabled={submitting}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* DELETE PLAN CONFIRMATION SECTION */}
            <div className="pt-6 border-t border-neutral-800">
              {!showDeleteConfirm ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="w-full text-xs text-red-400 border-red-900/50 hover:bg-red-950/40 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete Plan
                </Button>
              ) : (
                <div className="p-3.5 bg-red-950/40 border border-red-900 rounded-lg space-y-3 text-xs">
                  <div className="flex items-start gap-2 text-red-200">
                    <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-red-100">Delete this plan?</div>
                      <div className="text-[11px] text-red-300/90 mt-1 leading-relaxed">
                        Deleting this plan will remove it from your active plans list. Existing workout history referencing this plan will be preserved.
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="text-xs h-7"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleDeletePlan}
                      disabled={submitting}
                      className="bg-red-700 hover:bg-red-800 text-white text-xs h-7"
                    >
                      Confirm Delete Plan
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <CreateExerciseModal
        isOpen={isCreateExOpen}
        onClose={() => setIsCreateExOpen(false)}
        onSuccess={(newEx) => {
          if (onExerciseCreated) {
            onExerciseCreated(newEx)
          }
          setSelectedExId(newEx.id)
        }}
      />
    </Modal>
  )
}
