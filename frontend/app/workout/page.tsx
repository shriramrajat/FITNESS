"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import {
  workoutApi,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSet,
  Exercise,
  WorkoutPlanExercise,
} from "@/lib/api/workout"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Modal } from "@/components/ui/modal"
import { PreviousPerformance } from "@/components/workout/previous-performance"
import { WorkoutPlanModal } from "@/components/workout/workout-plan-modal"
import { CreateExerciseModal } from "@/components/workout/create-exercise-modal"
import {
  Dumbbell,
  Check,
  Play,
  Flame,
  Timer,
  AlertCircle,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
  Settings,
  Trophy,
  CheckCircle2,
} from "lucide-react"

const ACTIVE_SESSION_STORAGE_KEY = "fitness_os_active_session_id"

function WorkoutContent() {
  const searchParams = useSearchParams()
  const queryPlanIdStr = searchParams ? searchParams.get("plan_id") : null
  const queryPlanId = queryPlanIdStr ? Number(queryPlanIdStr) : null

  const [date] = React.useState(getLocalDateString())
  const [plans, setPlans] = React.useState<WorkoutPlan[]>([])
  const [exercises, setExercises] = React.useState<Exercise[]>([])
  const [, setSessions] = React.useState<WorkoutSession[]>([])
  const [selectedPlanId, setSelectedPlanId] = React.useState<number | null>(null)
  
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  // Active workout state
  const [activeSession, setActiveSession] = React.useState<WorkoutSession | null>(null)
  const [activePlanExercises, setActivePlanExercises] = React.useState<WorkoutPlanExercise[]>([])
  const [activeExerciseIndex, setActiveExerciseIndex] = React.useState<number>(0)
  const [sessionSets, setSessionSets] = React.useState<WorkoutSet[]>([])
  const [elapsedSeconds, setElapsedSeconds] = React.useState<number>(0)

  // Plan & exercise modal state
  const [isPlanModalOpen, setIsPlanModalOpen] = React.useState(false)
  const [isCreateExOpen, setIsCreateExOpen] = React.useState(false)
  const [editingPlan, setEditingPlan] = React.useState<WorkoutPlan | null>(null)

  // Summary modal state
  const [finishedSummary, setFinishedSummary] = React.useState<{
    session: WorkoutSession
    durationSeconds: number
    totalSets: number
    exercisesCompletedCount: number
    weightedVolumeKg: number
  } | null>(null)

  // Form input state for logging sets
  const [weight, setWeight] = React.useState<number | "">("")
  const [reps, setReps] = React.useState<number | "">("")
  const [durationSec, setDurationSec] = React.useState<number | "">("")
  const [rpe, setRpe] = React.useState<number | "">("")
  const [isWarmup, setIsWarmup] = React.useState<boolean>(false)
  const [notes, setNotes] = React.useState<string>("")
  const [showMoreOptions, setShowMoreOptions] = React.useState<boolean>(false)

  // Editing set state
  const [editingSetId, setEditingSetId] = React.useState<number | null>(null)
  const [editWeight, setEditWeight] = React.useState<number | "">("")
  const [editReps, setEditReps] = React.useState<number | "">("")
  const [editDurationSec, setEditDurationSec] = React.useState<number | "">("")
  const [editRpe, setEditRpe] = React.useState<number | "">("")
  const [editIsWarmup, setEditIsWarmup] = React.useState<boolean>(false)
  const [editNotes, setEditNotes] = React.useState<string>("")

  // Initial Data Load & Session Restoration
  const loadData = React.useCallback(async () => {
    try {
      const [pList, eList, sList] = await Promise.all([
        workoutApi.getPlans(),
        workoutApi.getExercises(),
        workoutApi.getSessions(date),
      ])

      setPlans(pList)
      setExercises(eList)
      setSessions(sList)

      // Handle plan query param selection or default plan selection
      if (pList.length > 0) {
        if (queryPlanId && pList.some(p => p.id === queryPlanId)) {
          setSelectedPlanId(queryPlanId)
        } else if (!selectedPlanId || !pList.some(p => p.id === selectedPlanId)) {
          setSelectedPlanId(pList[0].id)
        }
      }

      // Check active session from storage or session list
      // DATE SAFETY: Only restore if session exists, ended_at is null AND session.date === date (current local date)
      const storedSessionIdStr = typeof window !== "undefined" ? localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY) : null
      const storedSessionId = storedSessionIdStr ? Number(storedSessionIdStr) : null

      let currentActive: WorkoutSession | undefined = sList.find(s => !s.ended_at && s.date === date)

      if (!currentActive && storedSessionId) {
        try {
          const s = await workoutApi.getSession(storedSessionId)
          if (s && !s.ended_at && s.date === date) {
            currentActive = s
          } else {
            if (typeof window !== "undefined") {
              localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
            }
          }
        } catch {
          if (typeof window !== "undefined") {
            localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
          }
        }
      }

      if (currentActive) {
        setActiveSession(currentActive)
        if (typeof window !== "undefined") {
          localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, String(currentActive.id))
        }

        // Load sets for active session
        const sets = await workoutApi.getWorkoutSessionSets(currentActive.id)
        setSessionSets(sets)

        // Load plan exercises if plan attached
        if (currentActive.plan_id) {
          const pes = await workoutApi.getPlanExercises(currentActive.plan_id)
          setActivePlanExercises(pes.sort((a, b) => a.position - b.position))
        }
      } else {
        setActiveSession(null)
        setSessionSets([])
        setActivePlanExercises([])
        if (typeof window !== "undefined") {
          localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
        }
      }

      setError(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load workout data.")
    } finally {
      setLoading(false)
    }
  }, [date, queryPlanId, selectedPlanId])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])

  // Timer Tick for Active Session
  React.useEffect(() => {
    if (!activeSession) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setElapsedSeconds(0)
      return
    }

    const startMs = new Date(activeSession.started_at).getTime()
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((Date.now() - startMs) / 1000))
      setElapsedSeconds(diff)
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)
    return () => clearInterval(interval)
  }, [activeSession])

  const formatTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600)
    const mins = Math.floor((totalSeconds % 3600) / 60)
    const secs = totalSeconds % 60
    if (hrs > 0) {
      return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`
    }
    return `${mins}m ${secs.toString().padStart(2, '0')}s`
  }

  // Pre-workout: Selected Plan object
  const activeSelectedPlan = plans.find(p => p.id === selectedPlanId) || plans[0]

  // Active workout: Current Exercise object
  const currentPlanEx: WorkoutPlanExercise | undefined = activePlanExercises[activeExerciseIndex]
  const currentExercise: Exercise | undefined = currentPlanEx?.exercise || exercises.find(e => e.id === currentPlanEx?.exercise_id)
  const exType = currentExercise?.exercise_type || "weighted"

  // Pre-fill target reps/weight when changing active exercise
  React.useEffect(() => {
    if (currentPlanEx) {
      if (currentPlanEx.target_reps !== null && currentPlanEx.target_reps !== undefined) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setReps(currentPlanEx.target_reps)
      }
      if (currentPlanEx.target_weight_kg !== null && currentPlanEx.target_weight_kg !== undefined) {
        setWeight(currentPlanEx.target_weight_kg)
      }
    }
  }, [activeExerciseIndex, currentPlanEx])

  // Start Session (Plan-driven)
  const handleStartWorkout = async (planId: number) => {
    setError(null)
    setSubmitting(true)
    try {
      const nowIso = new Date().toISOString()
      const s = await workoutApi.startSession({
        date,
        plan_id: planId,
        started_at: nowIso,
      })

      if (typeof window !== "undefined") {
        localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, String(s.id))
      }

      setActiveSession(s)
      setSessionSets([])
      setActiveExerciseIndex(0)

      // Fetch plan exercises
      const pes = await workoutApi.getPlanExercises(planId)
      setActivePlanExercises(pes.sort((a, b) => a.position - b.position))
      setSessions(prev => [s, ...prev])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to start workout session.")
    } finally {
      setSubmitting(false)
    }
  }

  // Finish Session
  const handleFinishWorkout = async () => {
    if (!activeSession) return
    setError(null)
    setSubmitting(true)
    try {
      const nowIso = new Date().toISOString()
      const finished = await workoutApi.finishSession(activeSession.id, { ended_at: nowIso })

      if (typeof window !== "undefined") {
        localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
      }

      // Calculate weighted volume (only where meaningful: weight_kg > 0 and reps > 0)
      const weightedVol = sessionSets.reduce((sum, s) => {
        if (s.weight_kg && s.weight_kg > 0 && s.reps && s.reps > 0) {
          return sum + (s.weight_kg * s.reps)
        }
        return sum
      }, 0)

      const uniqueExCount = new Set(sessionSets.map(s => s.exercise_id)).size

      setFinishedSummary({
        session: finished,
        durationSeconds: elapsedSeconds,
        totalSets: sessionSets.length,
        exercisesCompletedCount: uniqueExCount,
        weightedVolumeKg: Math.round(weightedVol * 10) / 10,
      })

      setActiveSession(null)
      setSessionSets([])
      setActivePlanExercises([])
      setSessions(prev => prev.map(s => s.id === finished.id ? finished : s))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to finish workout session.")
    } finally {
      setSubmitting(false)
    }
  }

  // Log Set for Current Exercise
  const handleLogSet = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession || !currentPlanEx || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const currentExId = currentPlanEx.exercise_id
      const currentExSets = sessionSets.filter(s => s.exercise_id === currentExId)
      // Safe set numbering: highest set number + 1 or count + 1
      const maxSetNum = Math.max(0, ...currentExSets.map(s => s.set_number))
      const nextSetNum = maxSetNum + 1

      const payload: Record<string, unknown> = {
        exercise_id: currentExId,
        set_number: nextSetNum,
        is_warmup: isWarmup,
      }

      if ((exType === "weighted" || exType === "bodyweight_weighted") && weight !== "" && Number(weight) > 0) {
        payload.weight_kg = Number(weight)
      }
      if ((exType === "weighted" || exType === "bodyweight" || exType === "bodyweight_weighted") && reps !== "" && Number(reps) > 0) {
        payload.reps = Number(reps)
      }
      if ((exType === "timed" || exType === "cardio") && durationSec !== "" && Number(durationSec) > 0) {
        payload.duration_seconds = Number(durationSec)
      }
      if (rpe !== "" && Number(rpe) >= 1 && Number(rpe) <= 10) {
        payload.rpe = Number(rpe)
      }
      if (notes.trim()) {
        payload.notes = notes.trim()
      }

      const newSet = await workoutApi.logSet(activeSession.id, payload)
      setSessionSets(prev => [...prev, newSet])

      // Clear non-persistent inputs
      setNotes("")
      setIsWarmup(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log set.")
    } finally {
      setSubmitting(false)
    }
  }

  // Edit Set
  const startEditingSet = (s: WorkoutSet) => {
    setEditingSetId(s.id)
    setEditWeight(s.weight_kg ?? "")
    setEditReps(s.reps ?? "")
    setEditDurationSec(s.duration_seconds ?? "")
    setEditRpe(s.rpe ?? "")
    setEditIsWarmup(s.is_warmup)
    setEditNotes(s.notes ?? "")
  }

  const handleUpdateSet = async (setId: number) => {
    if (!activeSession || submitting) return
    setError(null)
    setSubmitting(true)
    try {
      const payload: Record<string, unknown> = {
        is_warmup: editIsWarmup,
      }
      if (editWeight !== "") payload.weight_kg = Number(editWeight)
      if (editReps !== "") payload.reps = Number(editReps)
      if (editDurationSec !== "") payload.duration_seconds = Number(editDurationSec)
      if (editRpe !== "") payload.rpe = Number(editRpe)
      payload.notes = editNotes.trim() || null

      const updated = await workoutApi.updateWorkoutSet(setId, payload)
      setSessionSets(prev => prev.map(s => s.id === setId ? updated : s))
      setEditingSetId(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update set.")
    } finally {
      setSubmitting(false)
    }
  }

  // Delete Set & Re-fetch Session Sets to ensure sequential set numbers (1, 2, ..., N)
  const handleDeleteSet = async (setId: number) => {
    if (!activeSession || submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await workoutApi.deleteWorkoutSet(setId)
      // Backend renumbers remaining sets for the exercise; fetch updated sets for session
      const updatedSets = await workoutApi.getWorkoutSessionSets(activeSession.id)
      setSessionSets(updatedSets)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete set.")
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/4" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-12">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Workout</h1>
          <p className="text-xs text-neutral-400">Plan-driven daily training dashboard</p>
        </div>
        {!activeSession && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCreateExOpen(true)}
              className="text-xs border-neutral-700 hover:bg-neutral-800 text-emerald-400 font-semibold"
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> + Exercise
            </Button>
            {plans.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingPlan(null)
                  setIsPlanModalOpen(true)
                }}
                className="text-xs border-neutral-700 hover:bg-neutral-800"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> New Plan
              </Button>
            )}
          </div>
        )}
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

      {/* ========================================================================= */}
      {/* MODE 1: ACTIVE WORKOUT SESSION                                            */}
      {/* ========================================================================= */}
      {activeSession ? (
        <div className="space-y-6">
          {/* TIMER & FINISH HEADER CARD */}
          <Card className="border-emerald-800/60 bg-emerald-950/20 backdrop-blur rounded-2xl shadow-lg">
            <CardContent className="p-5 sm:p-7 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-2xl bg-emerald-900/40 border border-emerald-700/60">
                  <Timer className="h-6 w-6 text-emerald-400 animate-pulse" />
                </div>
                <div>
                  <div className="text-xs text-emerald-400 font-semibold uppercase tracking-wider">
                    Workout in Progress
                  </div>
                  <div className="text-2xl sm:text-3xl font-mono font-bold text-white tracking-tight mt-0.5">
                    {formatTimer(elapsedSeconds)}
                  </div>
                </div>
              </div>

              <Button
                onClick={handleFinishWorkout}
                disabled={submitting}
                className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg font-bold h-11 px-5"
              >
                <CheckCircle2 className="h-4 w-4 mr-2" />
                {submitting ? "Finishing..." : "Finish Workout"}
              </Button>
            </CardContent>
          </Card>

          {/* EXERCISE STEPPER / NAVIGATOR */}
          {activePlanExercises.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-neutral-400 px-1">
                <span>
                  Exercise <strong className="text-white">{activeExerciseIndex + 1}</strong> of{" "}
                  <strong className="text-white">{activePlanExercises.length}</strong>
                </span>
                <span className="font-mono">
                  {Math.round(((activeExerciseIndex + 1) / activePlanExercises.length) * 100)}% Complete
                </span>
              </div>

              {/* Progress Stepper Bar */}
              <div className="flex gap-1.5">
                {activePlanExercises.map((pe, idx) => {
                  const isCurrent = idx === activeExerciseIndex
                  const isLogged = sessionSets.some(s => s.exercise_id === pe.exercise_id)
                  return (
                    <button
                      key={pe.id}
                      onClick={() => setActiveExerciseIndex(idx)}
                      className={`h-2 flex-1 rounded-full transition-all ${
                        isCurrent
                          ? "bg-emerald-400 ring-2 ring-emerald-500/50"
                          : isLogged
                          ? "bg-emerald-800"
                          : "bg-neutral-800 hover:bg-neutral-700"
                      }`}
                      title={pe.exercise?.name}
                    />
                  )
                })}
              </div>
            </div>
          )}

          {/* ACTIVE EXERCISE CARD */}
          {currentPlanEx && currentExercise ? (
            <Card className="border-neutral-800 bg-neutral-900/60">
              <CardHeader className="pb-3 border-b border-neutral-800">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-xl font-bold text-white flex items-center gap-2">
                      <span>{currentExercise.name}</span>
                    </CardTitle>
                    <div className="text-xs text-neutral-400 mt-1 flex items-center gap-2">
                      <span className="bg-neutral-800 px-2 py-0.5 rounded text-neutral-300">
                        {typeof currentExercise.category === 'object' ? currentExercise.category.name : currentExercise.category}
                      </span>
                      <span className="capitalize text-emerald-400 font-mono text-[11px]">
                        {currentExercise.exercise_type}
                      </span>
                    </div>
                  </div>

                  {/* Navigation Buttons */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveExerciseIndex(i => Math.max(0, i - 1))}
                      disabled={activeExerciseIndex === 0}
                      className="h-8 text-xs border-neutral-700"
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" /> Prev
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveExerciseIndex(i => Math.min(activePlanExercises.length - 1, i + 1))}
                      disabled={activeExerciseIndex === activePlanExercises.length - 1}
                      className="h-8 text-xs border-neutral-700"
                    >
                      Next <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                </div>

                {/* TARGET GUIDELINES */}
                <div className="mt-3 p-3 bg-neutral-950/60 border border-neutral-800 rounded-md text-xs flex flex-wrap items-center gap-4 text-neutral-300">
                  <span className="text-neutral-400">Target:</span>
                  <span className="font-semibold text-emerald-300">{currentPlanEx.target_sets} Sets</span>
                  {currentPlanEx.target_reps && <span>× {currentPlanEx.target_reps} Reps</span>}
                  {currentPlanEx.target_weight_kg && <span>@ {currentPlanEx.target_weight_kg} kg</span>}
                  {currentPlanEx.target_rest_seconds && <span>({currentPlanEx.target_rest_seconds}s Rest)</span>}
                  {currentPlanEx.notes && <span className="italic text-neutral-400 border-l border-neutral-700 pl-3">{currentPlanEx.notes}</span>}
                </div>
              </CardHeader>

              <CardContent className="pt-4 space-y-6">
                {/* PREVIOUS PERFORMANCE COMPONENT (Strict date < session.date rule) */}
                <PreviousPerformance
                  exerciseId={currentPlanEx.exercise_id}
                  currentSessionDate={activeSession.date}
                />

                {/* LOGGED SETS FOR THIS EXERCISE */}
                {(() => {
                  const currentSets = sessionSets
                    .filter(s => s.exercise_id === currentPlanEx.exercise_id)
                    .sort((a, b) => a.set_number - b.set_number)

                  if (currentSets.length === 0) return null

                  return (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                        Logged Sets ({currentSets.length})
                      </h4>
                      <div className="space-y-1.5">
                        {currentSets.map((s) => {
                          const isEditing = editingSetId === s.id

                          if (isEditing) {
                            return (
                              <div key={s.id} className="p-3 bg-neutral-950 border border-emerald-700 rounded-md space-y-3">
                                <div className="flex items-center justify-between text-xs text-emerald-400 font-medium">
                                  <span>Editing Set #{s.set_number}</span>
                                  <button onClick={() => setEditingSetId(null)} className="text-neutral-400 hover:text-white">Cancel</button>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                  <div>
                                    <label className="text-[10px] text-neutral-400 block">Weight (kg)</label>
                                    <Input
                                      type="number" step="0.5" min="0"
                                      value={editWeight}
                                      onChange={e => setEditWeight(e.target.value === "" ? "" : Number(e.target.value))}
                                      className="h-7 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-neutral-400 block">Reps</label>
                                    <Input
                                      type="number" min="1"
                                      value={editReps}
                                      onChange={e => setEditReps(e.target.value === "" ? "" : Number(e.target.value))}
                                      className="h-7 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-neutral-400 block">Duration (s)</label>
                                    <Input
                                      type="number" min="1"
                                      value={editDurationSec}
                                      onChange={e => setEditDurationSec(e.target.value === "" ? "" : Number(e.target.value))}
                                      className="h-7 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-neutral-400 block">RPE</label>
                                    <Input
                                      type="number" step="0.5" min="1" max="10"
                                      value={editRpe}
                                      onChange={e => setEditRpe(e.target.value === "" ? "" : Number(e.target.value))}
                                      className="h-7 text-xs"
                                    />
                                  </div>
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                  <label className="flex items-center gap-1.5 cursor-pointer text-neutral-300">
                                    <input
                                      type="checkbox"
                                      checked={editIsWarmup}
                                      onChange={e => setEditIsWarmup(e.target.checked)}
                                      className="rounded bg-neutral-900 border-neutral-700 text-emerald-500"
                                    />
                                    Warmup
                                  </label>
                                  <Button
                                    size="sm"
                                    onClick={() => handleUpdateSet(s.id)}
                                    disabled={submitting}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-xs h-7"
                                  >
                                    Save Changes
                                  </Button>
                                </div>
                              </div>
                            )
                          }

                          return (
                            <div
                              key={s.id}
                              className="flex items-center justify-between p-2.5 bg-neutral-950/80 border border-neutral-800/80 rounded-md text-xs"
                            >
                              <div className="flex items-center gap-3">
                                <span className="font-mono text-neutral-400 font-bold w-6">#{s.set_number}</span>
                                {s.is_warmup && (
                                  <span className="px-1.5 py-0.5 text-[10px] uppercase font-bold bg-orange-950/70 text-orange-400 border border-orange-800/60 rounded">
                                    Warmup
                                  </span>
                                )}
                                <div className="flex items-center gap-3 font-mono text-neutral-200">
                                  {s.weight_kg !== null && <span><strong>{s.weight_kg}</strong> kg</span>}
                                  {s.reps !== null && <span><strong>{s.reps}</strong> reps</span>}
                                  {s.duration_seconds !== null && <span>⏱ <strong>{s.duration_seconds}</strong>s</span>}
                                  {s.rpe !== null && (
                                    <span className="text-[11px] text-neutral-400 bg-neutral-800 px-1.5 py-0.5 rounded">
                                      RPE {s.rpe}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => startEditingSet(s)}
                                  className="h-7 w-7 text-neutral-400 hover:text-white"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleDeleteSet(s.id)}
                                  disabled={submitting}
                                  className="h-7 w-7 text-red-400 hover:text-red-300 hover:bg-red-950/40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })()}

                {/* INPUT FORM FOR NEXT SET */}
                <form onSubmit={handleLogSet} className="space-y-4 pt-2 border-t border-neutral-800">
                  <div className="text-xs font-semibold text-neutral-300 flex items-center justify-between">
                    <span>
                      Log Set #{sessionSets.filter(s => s.exercise_id === currentPlanEx.exercise_id).length + 1}
                    </span>
                    <span className="text-[11px] text-neutral-500 font-normal">
                      Inputs tailored for {exType}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {(exType === "weighted" || exType === "bodyweight_weighted") && (
                      <div>
                        <label className="text-xs text-neutral-400 mb-1 block">
                          {exType === "bodyweight_weighted" ? "Added Weight (kg)" : "Weight (kg)"}
                        </label>
                        <Input
                          type="number"
                          step="0.5"
                          min="0"
                          inputMode="decimal"
                          placeholder="0.0"
                          value={weight}
                          onChange={e => setWeight(e.target.value === "" ? "" : Number(e.target.value))}
                          required={exType === "weighted"}
                        />
                      </div>
                    )}

                    {(exType === "weighted" || exType === "bodyweight" || exType === "bodyweight_weighted") && (
                      <div>
                        <label className="text-xs text-neutral-400 mb-1 block">Reps</label>
                        <Input
                          type="number"
                          min="1"
                          inputMode="numeric"
                          placeholder="10"
                          value={reps}
                          onChange={e => setReps(e.target.value === "" ? "" : Number(e.target.value))}
                          required
                        />
                      </div>
                    )}

                    {(exType === "timed" || exType === "cardio") && (
                      <div>
                        <label className="text-xs text-neutral-400 mb-1 block">Duration (sec)</label>
                        <Input
                          type="number"
                          min="1"
                          inputMode="numeric"
                          placeholder="60"
                          value={durationSec}
                          onChange={e => setDurationSec(e.target.value === "" ? "" : Number(e.target.value))}
                          required
                        />
                      </div>
                    )}
                  </div>

                  {/* COLLAPSIBLE MORE OPTIONS (RPE, Warmup, Notes) */}
                  <div className="border border-neutral-800 rounded-md overflow-hidden bg-neutral-950/40">
                    <button
                      type="button"
                      onClick={() => setShowMoreOptions(!showMoreOptions)}
                      className="w-full px-3 py-2 text-xs text-neutral-400 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>More options (RPE, Warmup set, Notes)</span>
                      {showMoreOptions ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>

                    {showMoreOptions && (
                      <div className="p-3 border-t border-neutral-800/80 space-y-3 animate-in slide-in-from-top-2 duration-200">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs text-neutral-400 mb-1 block">RPE (1-10)</label>
                            <Input
                              type="number"
                              step="0.5"
                              min="1"
                              max="10"
                              inputMode="decimal"
                              placeholder="8.0"
                              value={rpe}
                              onChange={e => setRpe(e.target.value === "" ? "" : Number(e.target.value))}
                              className="h-8 text-xs"
                            />
                          </div>
                          <div className="flex items-end pb-1.5">
                            <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isWarmup}
                                onChange={e => setIsWarmup(e.target.checked)}
                                className="rounded bg-neutral-900 border-neutral-700 text-emerald-500"
                              />
                              <span className="flex items-center gap-1">
                                <Flame className="h-3.5 w-3.5 text-orange-400" /> Warmup Set
                              </span>
                            </label>
                          </div>
                        </div>

                        <div>
                          <Input
                            placeholder="Set notes (e.g. felt easy, clean form)"
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-medium shadow-md"
                  >
                    <Check className="h-4 w-4 mr-2" />
                    {submitting ? "Logging..." : "Log Set"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-6 text-center text-neutral-400">
                No exercises found in this active workout plan.
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        /* ========================================================================= */
        /* MODE 2: PRE-WORKOUT DASHBOARD (NO ACTIVE SESSION)                         */
        /* ========================================================================= */
        <div className="space-y-6">
          {plans.length === 0 ? (
            /* EMPTY STATE: NO WORKOUT PLANS */
            <Card className="border-dashed border-neutral-800 bg-neutral-900/30">
              <CardContent className="py-12 px-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-950/80 border border-emerald-800 flex items-center justify-center mx-auto text-emerald-400">
                  <Dumbbell className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">No workout plan yet</h3>
                  <p className="text-xs text-neutral-400 max-w-sm mx-auto mt-1">
                    Fitness OS uses plan-driven workouts to ensure consistent, targeted progress. Create your first workout plan to begin logging!
                  </p>
                </div>
                <Button
                  size="lg"
                  onClick={() => {
                    setEditingPlan(null)
                    setIsPlanModalOpen(true)
                  }}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-8"
                >
                  <Plus className="h-4 w-4 mr-2" /> CREATE YOUR FIRST PLAN
                </Button>
              </CardContent>
            </Card>
          ) : (
            /* PRE-WORKOUT PLAN SELECTOR & OVERVIEW */
            <div className="space-y-6">
              {/* PLAN SELECTION TABS / DROPDOWN */}
              <Card className="border-neutral-800 bg-neutral-900/60">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">Today&apos;s Workout Plan</CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingPlan(activeSelectedPlan)
                        setIsPlanModalOpen(true)
                      }}
                      className="text-xs text-neutral-400 hover:text-white"
                    >
                      <Settings className="h-3.5 w-3.5 mr-1" /> Edit Plan
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Select plan if multiple exist */}
                  {plans.length > 1 && (
                    <div>
                      <label className="text-xs text-neutral-400 mb-1.5 block">Select Plan</label>
                      <select
                        className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-white text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                        value={selectedPlanId || ""}
                        onChange={e => setSelectedPlanId(Number(e.target.value))}
                      >
                        {plans.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {activeSelectedPlan && (
                    <div className="space-y-4">
                      <div className="p-3 bg-neutral-950/80 border border-neutral-800 rounded-lg">
                        <div className="font-bold text-white text-lg">{activeSelectedPlan.name}</div>
                        {activeSelectedPlan.description && (
                          <p className="text-xs text-neutral-400 mt-1">{activeSelectedPlan.description}</p>
                        )}
                      </div>

                      {/* Exercises in plan list preview */}
                      {activeSelectedPlan.exercises && activeSelectedPlan.exercises.length > 0 ? (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                            Exercises in Plan ({activeSelectedPlan.exercises.length})
                          </div>
                          <div className="space-y-1.5">
                            {activeSelectedPlan.exercises
                              .sort((a, b) => a.position - b.position)
                              .map((pe, idx) => (
                                <div
                                  key={pe.id}
                                  className="flex items-center justify-between p-3 bg-neutral-950 border border-neutral-800/80 rounded-md text-xs"
                                >
                                  <div className="flex items-center gap-3">
                                    <span className="font-mono text-neutral-500 font-bold w-4 text-right">
                                      {idx + 1}.
                                    </span>
                                    <div>
                                      <div className="font-medium text-white">
                                        {pe.exercise?.name || `Exercise #${pe.exercise_id}`}
                                      </div>
                                      <div className="text-[11px] text-neutral-400 mt-0.5">
                                        {typeof pe.exercise?.category === 'object'
                                          ? pe.exercise.category.name
                                          : pe.exercise?.category}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right text-emerald-400 font-mono">
                                    <div>{pe.target_sets} sets</div>
                                    {pe.target_reps && (
                                      <div className="text-[11px] text-neutral-400 font-normal">
                                        {pe.target_reps} reps
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-amber-400 bg-amber-950/20 border border-amber-900/40 rounded p-3 text-center">
                          This plan has no exercises yet. Click &quot;Edit Plan&quot; to add exercises before starting.
                        </div>
                      )}

                      {/* START WORKOUT BUTTON */}
                      <Button
                        onClick={() => handleStartWorkout(activeSelectedPlan.id)}
                        disabled={submitting}
                        size="lg"
                        className="w-full h-14 text-base font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xl"
                      >
                        <Play className="h-5 w-5 mr-2 fill-white" />
                        {submitting ? "Starting..." : "START WORKOUT"}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* WORKOUT PLAN MODAL (CREATE / EDIT PLAN) */}
      <WorkoutPlanModal
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
        plan={editingPlan}
        exercises={exercises}
        onSaveSuccess={loadData}
        onExerciseCreated={(newEx) => {
          setExercises(prev => [...prev.filter(e => e.id !== newEx.id), newEx])
          void loadData()
        }}
      />

      {/* CREATE EXERCISE MODAL */}
      <CreateExerciseModal
        isOpen={isCreateExOpen}
        onClose={() => setIsCreateExOpen(false)}
        onSuccess={(newEx) => {
          setExercises(prev => [...prev.filter(e => e.id !== newEx.id), newEx])
          void loadData()
        }}
      />

      {/* FINISHED WORKOUT SUMMARY MODAL */}
      <Modal
        isOpen={Boolean(finishedSummary)}
        onClose={() => setFinishedSummary(null)}
        title="Workout Complete!"
      >
        {finishedSummary && (
          <div className="space-y-6 text-center py-2">
            <div className="w-16 h-16 rounded-full bg-emerald-950/80 border border-emerald-700 flex items-center justify-center mx-auto text-emerald-400">
              <Trophy className="h-8 w-8" />
            </div>

            <div>
              <h3 className="text-xl font-bold text-white">Great Work!</h3>
              <p className="text-xs text-neutral-400 mt-1">
                Workout session completed and saved to history.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
                <div className="text-[11px] text-neutral-400">Duration</div>
                <div className="text-base font-bold font-mono text-emerald-400 mt-1">
                  {formatTimer(finishedSummary.durationSeconds)}
                </div>
              </div>

              <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
                <div className="text-[11px] text-neutral-400">Exercises</div>
                <div className="text-base font-bold font-mono text-white mt-1">
                  {finishedSummary.exercisesCompletedCount}
                </div>
              </div>

              <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
                <div className="text-[11px] text-neutral-400">Total Sets</div>
                <div className="text-base font-bold font-mono text-white mt-1">
                  {finishedSummary.totalSets}
                </div>
              </div>

              {finishedSummary.weightedVolumeKg > 0 && (
                <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
                  <div className="text-[11px] text-neutral-400">Weighted Vol</div>
                  <div className="text-base font-bold font-mono text-blue-400 mt-1">
                    {finishedSummary.weightedVolumeKg} <span className="text-xs text-neutral-500 font-normal">kg</span>
                  </div>
                </div>
              )}
            </div>

            <Button
              onClick={() => setFinishedSummary(null)}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
            >
              Done
            </Button>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default function WorkoutPage() {
  return (
    <React.Suspense fallback={<div className="space-y-4"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-64 w-full" /></div>}>
      <WorkoutContent />
    </React.Suspense>
  )
}
