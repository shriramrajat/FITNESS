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
  WorkoutTemplate,
} from "@/lib/api/workout"
import { getLocalDateString, getNowLocalIso } from "@/lib/date"
import { getErrorMessage } from "@/lib/api/client"
import { weightApi } from "@/lib/api/weight"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Modal } from "@/components/ui/modal"
import { PreviousPerformance } from "@/components/workout/previous-performance"
import { WorkoutPlanModal } from "@/components/workout/workout-plan-modal"
import { CreateExerciseModal } from "@/components/workout/create-exercise-modal"
import { TemplateDetailModal } from "@/components/workout/template-detail-modal"
import {
  Dumbbell,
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
  Sparkles,
  RotateCcw,
  SkipForward,
  Info,
  Scale,
} from "lucide-react"

const ACTIVE_SESSION_STORAGE_KEY = "fitness_os_active_session_id"
const getPhaseKey = (sid: number) => `fitness_os_workout_phase_${sid}`
const getItemIndexKey = (sid: number) => `fitness_os_workout_template_item_${sid}`

type ExecutionPhase = "warmup" | "main" | "cooldown"

function WorkoutContent() {
  const searchParams = useSearchParams()
  const queryPlanIdStr = searchParams ? searchParams.get("plan_id") : null
  const queryPlanId = queryPlanIdStr ? Number(queryPlanIdStr) : null

  const [date] = React.useState(getLocalDateString())
  const [plans, setPlans] = React.useState<WorkoutPlan[]>([])
  const [templates, setTemplates] = React.useState<WorkoutTemplate[]>([])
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

  // Warm-up & Cooldown Execution State (Frontend / LocalStorage per session)
  const [workoutPhase, setWorkoutPhase] = React.useState<ExecutionPhase>("main")
  const [templateItemIndex, setTemplateItemIndex] = React.useState<number>(0)
  const [warmupTemplate, setWarmupTemplate] = React.useState<WorkoutTemplate | null>(null)
  const [cooldownTemplate, setCooldownTemplate] = React.useState<WorkoutTemplate | null>(null)

  // Template Timer state
  const [templateTimerSeconds, setTemplateTimerSeconds] = React.useState<number>(0)
  const [templateTimerRunning, setTemplateTimerRunning] = React.useState<boolean>(false)

  // Plan & exercise & template modal state
  const [isPlanModalOpen, setIsPlanModalOpen] = React.useState(false)
  const [isCreateExOpen, setIsCreateExOpen] = React.useState(false)
  const [editingPlan, setEditingPlan] = React.useState<WorkoutPlan | null>(null)
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<number | null>(null)
  const [isTemplateModalOpen, setIsTemplateModalOpen] = React.useState(false)

  // Summary modal state
  const [finishedSummary, setFinishedSummary] = React.useState<{
    session: WorkoutSession
    durationSeconds: number
    totalSets: number
    exercisesCompletedCount: number
    weightedVolumeKg: number
  } | null>(null)

  // Form input state for logging main workout sets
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

  // Bodyweight blocker state
  // true  → current session date has no bodyweight entry → CTA is shown
  // false → weight entry found or exercise is not bodyweight type
  const [bodyweightMissing, setBodyweightMissing] = React.useState<boolean>(false)
  // Inline weight-entry form state (inside the CTA)
  const [bwWeight, setBwWeight] = React.useState<number | "">("")
  const [bwNotes, setBwNotes] = React.useState<string>("")
  const [logWeightLoading, setLogWeightLoading] = React.useState<boolean>(false)

  // ── Bodyweight check helper ───────────────────────────────────────────────
  /**
   * Checks whether a bodyweight entry exists for `checkDate` or earlier.
   * Sets bodyweightMissing accordingly.
   */
  const checkBodyweightForDate = React.useCallback(async (checkDate: string) => {
    try {
      // 1. Check weight history for an entry on or before checkDate
      const history = await weightApi.getWeightHistory()
      if (Array.isArray(history) && history.some(h => h.date <= checkDate && h.weight_kg > 0)) {
        setBodyweightMissing(false)
        return
      }
      // 2. Fallback to canonical check for checkDate
      const canonical = await weightApi.getCanonicalWeight(checkDate)
      setBodyweightMissing(!canonical || !canonical.canonical_weight_kg)
    } catch {
      setBodyweightMissing(true)
    }
  }, [])

  // Initial Data Load & Session Restoration
  const loadData = React.useCallback(async () => {
    try {
      const [pList, eList, sList, tList] = await Promise.all([
        workoutApi.getPlans(),
        workoutApi.getExercises(),
        workoutApi.getSessions(date),
        workoutApi.getTemplates({ is_active: true }),
      ])

      setPlans(pList)
      setExercises(eList)
      setSessions(sList)
      setTemplates(tList)

      // Handle plan query param selection or default plan selection
      if (pList.length > 0) {
        if (queryPlanId && pList.some(p => p.id === queryPlanId)) {
          setSelectedPlanId(queryPlanId)
        } else if (!selectedPlanId || !pList.some(p => p.id === selectedPlanId)) {
          setSelectedPlanId(pList[0].id)
        }
      }

      // Check active session from storage or session list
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

        // Pre-check bodyweight so the CTA is ready before the user taps Log Set
        await checkBodyweightForDate(currentActive.date)

        // Load plan exercises and attached templates if plan attached
        if (currentActive.plan_id) {
          const [pes, fullPlan] = await Promise.all([
            workoutApi.getPlanExercises(currentActive.plan_id),
            workoutApi.getPlan(currentActive.plan_id),
          ])

          setActivePlanExercises(pes.sort((a, b) => a.position - b.position))

          let wTpl: WorkoutTemplate | null = null
          let cTpl: WorkoutTemplate | null = null

          if (fullPlan.warmup_template_id) {
            try { wTpl = await workoutApi.getTemplate(fullPlan.warmup_template_id) } catch { wTpl = null }
          }
          if (fullPlan.cooldown_template_id) {
            try { cTpl = await workoutApi.getTemplate(fullPlan.cooldown_template_id) } catch { cTpl = null }
          }

          setWarmupTemplate(wTpl)
          setCooldownTemplate(cTpl)

          // Restore execution phase and template item position (Correction #1)
          const savedPhase = (typeof window !== "undefined" ? localStorage.getItem(getPhaseKey(currentActive.id)) : null) as ExecutionPhase | null
          const savedIdxStr = typeof window !== "undefined" ? localStorage.getItem(getItemIndexKey(currentActive.id)) : null
          const savedIdx = savedIdxStr ? Number(savedIdxStr) : 0

          if (savedPhase === "warmup" && wTpl?.items && wTpl.items.length > 0) {
            setWorkoutPhase("warmup")
            setTemplateItemIndex(savedIdx < wTpl.items.length ? savedIdx : 0)
          } else if (savedPhase === "cooldown" && cTpl?.items && cTpl.items.length > 0) {
            setWorkoutPhase("cooldown")
            setTemplateItemIndex(savedIdx < cTpl.items.length ? savedIdx : 0)
          } else {
            setWorkoutPhase("main")
            setTemplateItemIndex(0)
          }
        }
      } else {
        setActiveSession(null)
        setSessionSets([])
        setActivePlanExercises([])
        setWarmupTemplate(null)
        setCooldownTemplate(null)
        setWorkoutPhase("main")
        setTemplateItemIndex(0)
        if (typeof window !== "undefined") {
          localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
        }
      }

      setError(null)
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to load workout data."))
    } finally {
      setLoading(false)
    }
  }, [date, queryPlanId, selectedPlanId, checkBodyweightForDate])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Active Session Timer Tick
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

  // Template Timer Reset when changing template item
  const currentTemplate = workoutPhase === "warmup" ? warmupTemplate : workoutPhase === "cooldown" ? cooldownTemplate : null
  const currentTemplateItem = currentTemplate?.items?.[templateItemIndex]

  React.useEffect(() => {
    if ((workoutPhase === "warmup" || workoutPhase === "cooldown") && currentTemplateItem) {
      if (currentTemplateItem.duration_seconds) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTemplateTimerSeconds(currentTemplateItem.duration_seconds)
        setTemplateTimerRunning(false)
      } else {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTemplateTimerSeconds(0)
        setTemplateTimerRunning(false)
      }
    }
  }, [workoutPhase, templateItemIndex, currentTemplateItem])

  // Template Countdown Timer Tick
  React.useEffect(() => {
    if (!templateTimerRunning) return

    const interval = setInterval(() => {
      setTemplateTimerSeconds((sec) => {
        if (sec <= 1) {
          setTemplateTimerRunning(false)
          return 0
        }
        return sec - 1
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [templateTimerRunning])

  const formatTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600)
    const mins = Math.floor((totalSeconds % 3600) / 60)
    const secs = totalSeconds % 60
    if (hrs > 0) {
      return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`
    }
    return `${mins}m ${secs.toString().padStart(2, '0')}s`
  }

  const formatCountdown = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60)
    const secs = totalSeconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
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
      const nowIso = getNowLocalIso()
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

      // Fetch plan exercises and templates
      const [pes, fullPlan] = await Promise.all([
        workoutApi.getPlanExercises(planId),
        workoutApi.getPlan(planId),
      ])

      setActivePlanExercises(pes.sort((a, b) => a.position - b.position))
      setSessions(prev => [s, ...prev])

      let wTpl: WorkoutTemplate | null = null
      let cTpl: WorkoutTemplate | null = null

      if (fullPlan.warmup_template_id) {
        try { wTpl = await workoutApi.getTemplate(fullPlan.warmup_template_id) } catch { wTpl = null }
      }
      if (fullPlan.cooldown_template_id) {
        try { cTpl = await workoutApi.getTemplate(fullPlan.cooldown_template_id) } catch { cTpl = null }
      }

      setWarmupTemplate(wTpl)
      setCooldownTemplate(cTpl)

      // Pre-check bodyweight for the new session's date
      await checkBodyweightForDate(date)

      // Check initial phase (Warm-Up -> Main -> Cooldown)
      if (wTpl && wTpl.items && wTpl.items.length > 0) {
        setWorkoutPhase("warmup")
        setTemplateItemIndex(0)
        if (typeof window !== "undefined") {
          localStorage.setItem(getPhaseKey(s.id), "warmup")
          localStorage.setItem(getItemIndexKey(s.id), "0")
        }
      } else {
        setWorkoutPhase("main")
        setTemplateItemIndex(0)
        if (typeof window !== "undefined") {
          localStorage.setItem(getPhaseKey(s.id), "main")
          localStorage.setItem(getItemIndexKey(s.id), "0")
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to start workout session.")
    } finally {
      setSubmitting(false)
    }
  }

  // Template execution step handlers
  const handleNextWarmupItem = () => {
    if (!activeSession) return
    if (warmupTemplate?.items && templateItemIndex + 1 < warmupTemplate.items.length) {
      const nextIdx = templateItemIndex + 1
      setTemplateItemIndex(nextIdx)
      if (typeof window !== "undefined") {
        localStorage.setItem(getItemIndexKey(activeSession.id), String(nextIdx))
      }
    } else {
      // Transition to Main Workout
      setWorkoutPhase("main")
      setTemplateItemIndex(0)
      if (typeof window !== "undefined") {
        localStorage.setItem(getPhaseKey(activeSession.id), "main")
        localStorage.setItem(getItemIndexKey(activeSession.id), "0")
      }
    }
  }

  const handleSkipWarmup = () => {
    if (!activeSession) return
    setWorkoutPhase("main")
    setTemplateItemIndex(0)
    if (typeof window !== "undefined") {
      localStorage.setItem(getPhaseKey(activeSession.id), "main")
      localStorage.setItem(getItemIndexKey(activeSession.id), "0")
    }
  }

  const handleFinishMainWorkoutClick = () => {
    if (!activeSession) return
    if (cooldownTemplate?.items && cooldownTemplate.items.length > 0) {
      setWorkoutPhase("cooldown")
      setTemplateItemIndex(0)
      if (typeof window !== "undefined") {
        localStorage.setItem(getPhaseKey(activeSession.id), "cooldown")
        localStorage.setItem(getItemIndexKey(activeSession.id), "0")
      }
    } else {
      void handleFinishWorkout()
    }
  }

  const handleNextCooldownItem = () => {
    if (!activeSession) return
    if (cooldownTemplate?.items && templateItemIndex + 1 < cooldownTemplate.items.length) {
      const nextIdx = templateItemIndex + 1
      setTemplateItemIndex(nextIdx)
      if (typeof window !== "undefined") {
        localStorage.setItem(getItemIndexKey(activeSession.id), String(nextIdx))
      }
    } else {
      void handleFinishWorkout()
    }
  }

  const handleSkipCooldown = () => {
    void handleFinishWorkout()
  }

  // Finish Session
  const handleFinishWorkout = async () => {
    if (!activeSession) return
    setError(null)
    setSubmitting(true)
    try {
      const nowIso = getNowLocalIso()
      const finished = await workoutApi.finishSession(activeSession.id, { ended_at: nowIso })

      if (typeof window !== "undefined") {
        localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
        localStorage.removeItem(getPhaseKey(activeSession.id))
        localStorage.removeItem(getItemIndexKey(activeSession.id))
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
      setWarmupTemplate(null)
      setCooldownTemplate(null)
      setWorkoutPhase("main")
      setTemplateItemIndex(0)
      setSessions(prev => prev.map(s => s.id === finished.id ? finished : s))
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to finish workout session."))
    } finally {
      setSubmitting(false)
    }
  }

  // Log Set for current exercise (Main Workout)
  const handleLogSet = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession || !currentPlanEx || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const targetExId = currentPlanEx.exercise_id
      const existingSetsForEx = sessionSets.filter(s => s.exercise_id === targetExId)
      const nextSetNum = existingSetsForEx.length + 1

      const payload: Record<string, unknown> = {
        exercise_id: targetExId,
        set_number: nextSetNum,
        is_warmup: isWarmup,
        notes: notes.trim() || null,
      }

      if (weight !== "") payload.weight_kg = Number(weight)
      if (reps !== "") payload.reps = Number(reps)
      if (durationSec !== "") payload.duration_seconds = Number(durationSec)
      if (rpe !== "") payload.rpe = Number(rpe)

      const newSet = await workoutApi.logSet(activeSession.id, payload)
      setSessionSets(prev => [...prev, newSet])

      setNotes("")
      setIsWarmup(false)
    } catch (err: unknown) {
      // Detect the specific bodyweight-missing 400 and show the CTA instead of
      // a raw error string, so the user has a clear recovery path.
      const msg = getErrorMessage(err, "Failed to log workout set.")
      if (msg.toLowerCase().includes("no bodyweight entry")) {
        setBodyweightMissing(true)
      } else {
        setError(msg)
      }
    } finally {
      setSubmitting(false)
    }
  }

  // ── Log Today's Weight (bodyweight CTA handler) ───────────────────────────
  const handleLogTodaysWeight = async (e: React.FormEvent) => {
    e.preventDefault()
    if (bwWeight === "" || logWeightLoading) return
    setLogWeightLoading(true)
    try {
      await weightApi.logWeight(date, Number(bwWeight), bwNotes.trim() || undefined)
      setBwWeight("")
      setBwNotes("")
      // Re-check: clears the blocker on success
      await checkBodyweightForDate(date)
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to log weight."))
    } finally {
      setLogWeightLoading(false)
    }
  }

  // Edit Set Handler
  const handleStartEditSet = (set: WorkoutSet) => {
    setEditingSetId(set.id)
    setEditWeight(set.weight_kg ?? "")
    setEditReps(set.reps ?? "")
    setEditDurationSec(set.duration_seconds ?? "")
    setEditRpe(set.rpe ?? "")
    setEditIsWarmup(set.is_warmup)
    setEditNotes(set.notes || "")
  }

  const handleSaveEditSet = async (setId: number) => {
    if (submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const payload: Record<string, unknown> = {
        is_warmup: editIsWarmup,
        notes: editNotes.trim() || null,
        weight_kg: editWeight === "" ? null : Number(editWeight),
        reps: editReps === "" ? null : Number(editReps),
        duration_seconds: editDurationSec === "" ? null : Number(editDurationSec),
        rpe: editRpe === "" ? null : Number(editRpe),
      }

      const updated = await workoutApi.updateWorkoutSet(setId, payload)
      setSessionSets(prev => prev.map(s => s.id === setId ? updated : s))
      setEditingSetId(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update set.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteSet = async (setId: number) => {
    if (submitting) return
    if (!window.confirm("Are you sure you want to delete this workout set?")) return
    setError(null)
    setSubmitting(true)

    try {
      await workoutApi.deleteWorkoutSet(setId)
      setSessionSets(prev => prev.filter(s => s.id !== setId))
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to delete set."))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 pb-20">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Dumbbell className="h-6 w-6 text-emerald-400" /> Workout Tracker
          </h1>
          <p className="text-xs text-neutral-400 mt-1">
            Log your session, warm-ups, and track personal records in real time.
          </p>
        </div>

        {!activeSession && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setEditingPlan(null)
                setIsPlanModalOpen(true)
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Plus className="h-4 w-4 mr-1" /> New Plan
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 bg-red-950/50 border border-red-800 text-red-300 text-xs rounded-lg flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <div>
          {/* ACTIVE WORKOUT SESSION UI */}
          {activeSession ? (
            <div className="space-y-4">
              {/* TOP SESSION HEADER CARD */}
              <Card className="bg-neutral-900 border-neutral-800">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                        Workout In Progress
                      </span>
                    </div>
                    <div className="text-base font-bold text-white">
                      {plans.find(p => p.id === activeSession.plan_id)?.name || "Active Session"}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 bg-neutral-950 px-3 py-1.5 rounded-lg border border-neutral-800 text-emerald-400 font-mono font-bold text-sm">
                      <Timer className="h-4 w-4" />
                      {formatTimer(elapsedSeconds)}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* ─────────────────────────────────────────────────────────────
                  PHASE 1: WARM-UP EXECUTION SCREEN
                 ───────────────────────────────────────────────────────────── */}
              {workoutPhase === "warmup" && warmupTemplate && (
                <Card className="bg-neutral-900 border-amber-900/60 shadow-xl overflow-hidden">
                  <CardHeader className="bg-amber-950/30 border-b border-amber-900/40 p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Flame className="h-5 w-5 text-amber-400" />
                        <div>
                          <CardTitle className="text-sm font-bold text-amber-300 uppercase tracking-wider">
                            🔥 Warm-Up
                          </CardTitle>
                          <div className="text-xs text-neutral-400">{warmupTemplate.name}</div>
                        </div>
                      </div>

                      {warmupTemplate.items && (
                        <div className="text-xs font-mono font-bold text-amber-400 bg-amber-950/80 px-2.5 py-1 rounded-full border border-amber-800/60">
                          {templateItemIndex + 1} / {warmupTemplate.items.length}
                        </div>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-6">
                    {currentTemplateItem ? (
                      <div className="space-y-5 text-center py-2">
                        <div>
                          <h2 className="text-xl font-bold text-white">
                            {currentTemplateItem.exercise?.name || `Movement #${currentTemplateItem.exercise_id}`}
                          </h2>
                          {currentTemplateItem.instruction && (
                            <div className="inline-flex items-center gap-1.5 mt-2 text-xs text-amber-300/90 bg-amber-950/40 px-3 py-1 rounded-full border border-amber-900/60 italic">
                              <Info className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                              {currentTemplateItem.instruction}
                            </div>
                          )}
                        </div>

                        {/* PRESCRIPTION / TIMER DISPLAY */}
                        <div className="p-6 bg-neutral-950/80 rounded-xl border border-neutral-800 space-y-4 max-w-sm mx-auto">
                          {currentTemplateItem.duration_seconds ? (
                            <div className="space-y-3">
                              <div className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                                Timed Duration
                              </div>
                              <div className="text-4xl font-extrabold font-mono text-amber-400">
                                {formatCountdown(templateTimerSeconds)}
                              </div>

                              <div className="flex items-center justify-center gap-2 pt-2">
                                {!templateTimerRunning ? (
                                  <Button
                                    size="sm"
                                    onClick={() => setTemplateTimerRunning(true)}
                                    className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs px-4"
                                  >
                                    <Play className="h-3.5 w-3.5 mr-1 fill-white" /> START TIMER
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setTemplateTimerRunning(false)}
                                    className="border-amber-800 text-amber-300 hover:bg-amber-950/50 text-xs px-4"
                                  >
                                    PAUSE
                                  </Button>
                                )}

                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setTemplateTimerRunning(false)
                                    setTemplateTimerSeconds(currentTemplateItem.duration_seconds || 0)
                                  }}
                                  className="text-xs text-neutral-400 hover:text-white"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          ) : currentTemplateItem.reps ? (
                            <div className="space-y-2 py-2">
                              <div className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                                Target Repetitions
                              </div>
                              <div className="text-3xl font-bold font-mono text-emerald-400">
                                {currentTemplateItem.reps} reps
                              </div>
                              {currentTemplateItem.sets && currentTemplateItem.sets > 1 && (
                                <div className="text-xs text-neutral-400">
                                  {currentTemplateItem.sets} sets
                                </div>
                              )}
                            </div>
                          ) : null}
                        </div>

                        {/* NEXT / COMPLETE BUTTONS */}
                        <div className="flex items-center justify-between gap-3 pt-2 max-w-sm mx-auto">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleSkipWarmup}
                            className="text-xs text-neutral-400 hover:text-white"
                          >
                            <SkipForward className="h-3.5 w-3.5 mr-1" /> Skip Warm-Up
                          </Button>

                          <Button
                            size="sm"
                            onClick={handleNextWarmupItem}
                            className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs px-5 shadow-lg"
                          >
                            {warmupTemplate.items && templateItemIndex + 1 < warmupTemplate.items.length
                              ? "Next Movement →"
                              : "Start Main Workout →"}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-6 text-xs text-neutral-400">
                        No items found in warm-up template.
                        <div className="mt-3">
                          <Button size="sm" onClick={handleSkipWarmup}>Proceed to Main Workout</Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  PHASE 3: COOLDOWN EXECUTION SCREEN
                 ───────────────────────────────────────────────────────────── */}
              {workoutPhase === "cooldown" && cooldownTemplate && (
                <Card className="bg-neutral-900 border-indigo-900/60 shadow-xl overflow-hidden">
                  <CardHeader className="bg-indigo-950/30 border-b border-indigo-900/40 p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-5 w-5 text-indigo-400" />
                        <div>
                          <CardTitle className="text-sm font-bold text-indigo-300 uppercase tracking-wider">
                            🧘 Cooldown
                          </CardTitle>
                          <div className="text-xs text-neutral-400">{cooldownTemplate.name}</div>
                        </div>
                      </div>

                      {cooldownTemplate.items && (
                        <div className="text-xs font-mono font-bold text-indigo-400 bg-indigo-950/80 px-2.5 py-1 rounded-full border border-indigo-800/60">
                          {templateItemIndex + 1} / {cooldownTemplate.items.length}
                        </div>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-6">
                    {currentTemplateItem ? (
                      <div className="space-y-5 text-center py-2">
                        <div>
                          <h2 className="text-xl font-bold text-white">
                            {currentTemplateItem.exercise?.name || `Movement #${currentTemplateItem.exercise_id}`}
                          </h2>
                          {currentTemplateItem.instruction && (
                            <div className="inline-flex items-center gap-1.5 mt-2 text-xs text-indigo-300/90 bg-indigo-950/40 px-3 py-1 rounded-full border border-indigo-900/60 italic">
                              <Info className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                              {currentTemplateItem.instruction}
                            </div>
                          )}
                        </div>

                        {/* PRESCRIPTION / TIMER DISPLAY */}
                        <div className="p-6 bg-neutral-950/80 rounded-xl border border-neutral-800 space-y-4 max-w-sm mx-auto">
                          {currentTemplateItem.duration_seconds ? (
                            <div className="space-y-3">
                              <div className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                                Timed Duration
                              </div>
                              <div className="text-4xl font-extrabold font-mono text-indigo-400">
                                {formatCountdown(templateTimerSeconds)}
                              </div>

                              <div className="flex items-center justify-center gap-2 pt-2">
                                {!templateTimerRunning ? (
                                  <Button
                                    size="sm"
                                    onClick={() => setTemplateTimerRunning(true)}
                                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-4"
                                  >
                                    <Play className="h-3.5 w-3.5 mr-1 fill-white" /> START TIMER
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setTemplateTimerRunning(false)}
                                    className="border-indigo-800 text-indigo-300 hover:bg-indigo-950/50 text-xs px-4"
                                  >
                                    PAUSE
                                  </Button>
                                )}

                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setTemplateTimerRunning(false)
                                    setTemplateTimerSeconds(currentTemplateItem.duration_seconds || 0)
                                  }}
                                  className="text-xs text-neutral-400 hover:text-white"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          ) : currentTemplateItem.reps ? (
                            <div className="space-y-2 py-2">
                              <div className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                                Target Repetitions
                              </div>
                              <div className="text-3xl font-bold font-mono text-emerald-400">
                                {currentTemplateItem.reps} reps
                              </div>
                            </div>
                          ) : null}
                        </div>

                        {/* NEXT / COMPLETE BUTTONS */}
                        <div className="flex items-center justify-between gap-3 pt-2 max-w-sm mx-auto">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleSkipCooldown}
                            className="text-xs text-neutral-400 hover:text-white"
                          >
                            <SkipForward className="h-3.5 w-3.5 mr-1" /> Skip Cooldown
                          </Button>

                          <Button
                            size="sm"
                            onClick={handleNextCooldownItem}
                            className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-5 shadow-lg"
                          >
                            {cooldownTemplate.items && templateItemIndex + 1 < cooldownTemplate.items.length
                              ? "Next Movement →"
                              : "Finish Workout 🎉"}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-6 text-xs text-neutral-400">
                        No items found in cooldown template.
                        <div className="mt-3">
                          <Button size="sm" onClick={handleSkipCooldown}>Finish Workout</Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  PHASE 2: MAIN WORKOUT EXECUTION SCREEN (Existing Unchanged Flow)
                 ───────────────────────────────────────────────────────────── */}
              {workoutPhase === "main" && (
                <>
                  {/* EXERCISE STEPPER CAROUSEL */}
                  {activePlanExercises.length > 0 && (
                    <Card className="bg-neutral-900 border-neutral-800">
                      <CardContent className="p-4 space-y-4">
                        <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800">
                              {activeExerciseIndex + 1} / {activePlanExercises.length}
                            </span>
                            <h2 className="text-base font-bold text-white">
                              {currentExercise?.name || "Exercise"}
                            </h2>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={activeExerciseIndex === 0}
                              onClick={() => setActiveExerciseIndex(prev => prev - 1)}
                              className="h-8 w-8 text-neutral-300"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={activeExerciseIndex === activePlanExercises.length - 1}
                              onClick={() => setActiveExerciseIndex(prev => prev + 1)}
                              className="h-8 w-8 text-neutral-300"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        {currentPlanEx && (
                          <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-400 bg-neutral-950 p-2.5 rounded-md border border-neutral-800/80">
                            <div>Target: <span className="text-white font-medium">{currentPlanEx.target_sets} sets</span></div>
                            {currentPlanEx.target_reps && <div>Reps: <span className="text-white font-medium">{currentPlanEx.target_reps}</span></div>}
                            {currentPlanEx.target_weight_kg && <div>Target Wt: <span className="text-white font-medium">{currentPlanEx.target_weight_kg} kg</span></div>}
                            {currentPlanEx.target_rest_seconds && <div>Rest: <span className="text-white font-medium">{currentPlanEx.target_rest_seconds}s</span></div>}
                            {currentPlanEx.notes && <div className="text-neutral-500 italic w-full">{currentPlanEx.notes}</div>}
                          </div>
                        )}

                        {/* PREVIOUS PERFORMANCE VIEW */}
                        {currentExercise && (
                          <PreviousPerformance exerciseId={currentExercise.id} currentSessionDate={date} />
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {/* ─────────────────────────────────────────────────────────
                      BODYWEIGHT RECOMMENDATION — soft nudge for accuracy
                      Only rendered when the exercise is bodyweight type
                      and no weight entry exists for today's date.
                      The set can still be logged without it (backend uses
                      a fallback), but the snapshot accuracy improves if
                      the user logs their actual weight first.
                     ───────────────────────────────────────────────────────── */}
                  {bodyweightMissing &&
                    (exType === "bodyweight" || exType === "bodyweight_weighted") && (
                      <Card className="bg-orange-950/40 border-orange-800/70 shadow-lg">
                        <CardContent className="p-5 space-y-4">
                          {/* Header */}
                          <div className="flex items-start gap-3">
                            <div className="p-2 rounded-lg bg-orange-900/60 shrink-0">
                              <Scale className="h-5 w-5 text-orange-400" />
                            </div>
                            <div>
                              <div className="text-sm font-bold text-orange-300">
                                Bodyweight Required
                              </div>
                              <div className="text-xs text-orange-400/80 mt-0.5">
                                No bodyweight entry exists for today ({date}). Log your current weight before recording bodyweight exercises like{" "}
                                <span className="font-semibold text-orange-300">
                                  {currentExercise?.name}
                                </span>.
                              </div>
                            </div>
                          </div>

                          {/* Inline weight-entry form */}
                          <form
                            onSubmit={handleLogTodaysWeight}
                            className="space-y-3"
                          >
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="text-[11px] text-orange-300/80 block mb-1 font-medium">
                                  Body Weight (kg)
                                </label>
                                <Input
                                  id="bw-weight-input"
                                  type="number"
                                  step="0.1"
                                  min="20"
                                  max="500"
                                  placeholder="e.g. 75.0"
                                  value={bwWeight}
                                  onChange={(e) =>
                                    setBwWeight(
                                      e.target.value === "" ? "" : Number(e.target.value)
                                    )
                                  }
                                  required
                                  className="h-9 text-sm bg-orange-950/60 border-orange-800/60 focus:border-orange-500 text-white placeholder:text-orange-900"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] text-orange-300/80 block mb-1 font-medium">
                                  Notes (optional)
                                </label>
                                <Input
                                  id="bw-notes-input"
                                  placeholder="e.g. morning, post-run"
                                  value={bwNotes}
                                  onChange={(e) => setBwNotes(e.target.value)}
                                  className="h-9 text-sm bg-orange-950/60 border-orange-800/60 focus:border-orange-500 text-white placeholder:text-orange-900"
                                />
                              </div>
                            </div>

                            <Button
                              type="submit"
                              disabled={bwWeight === "" || logWeightLoading}
                              className="w-full bg-orange-600 hover:bg-orange-500 text-white font-bold h-10 disabled:opacity-50"
                            >
                              <Scale className="h-4 w-4 mr-2" />
                              {logWeightLoading
                                ? "Saving weight…"
                                : "Log Today's Weight"}
                            </Button>
                          </form>
                        </CardContent>
                      </Card>
                    )}


                  {/* LOG SET FORM */}
                  {currentExercise && (

                    <Card className="bg-neutral-900 border-neutral-800">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold flex items-center justify-between">
                          <span>Log Set for {currentExercise.name}</span>
                          <span className="text-xs font-mono font-normal text-neutral-400">
                            Set #{sessionSets.filter(s => s.exercise_id === currentExercise.id).length + 1}
                          </span>
                        </CardTitle>
                      </CardHeader>

                      <CardContent>
                        <form onSubmit={handleLogSet} className="space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {/* WEIGHT FIELD */}
                            {(exType === "weighted" || exType === "bodyweight_weighted") && (
                              <div>
                                <label className="text-[11px] text-neutral-400 block mb-1">
                                  {exType === "bodyweight_weighted" ? "+ Added Weight (kg)" : "Weight (kg)"}
                                </label>
                                <Input
                                  type="number"
                                  step="0.5"
                                  min="0.5"
                                  placeholder="0.0"
                                  value={weight}
                                  onChange={e => setWeight(e.target.value === "" ? "" : Number(e.target.value))}
                                  className="h-9 text-sm"
                                  required={exType === "weighted"}
                                />
                              </div>
                            )}

                            {/* REPS FIELD */}
                            {exType !== "timed" && (
                              <div>
                                <label className="text-[11px] text-neutral-400 block mb-1">Reps</label>
                                <Input
                                  type="number"
                                  min="1"
                                  placeholder="10"
                                  value={reps}
                                  onChange={e => setReps(e.target.value === "" ? "" : Number(e.target.value))}
                                  className="h-9 text-sm"
                                  required={exType !== "timed"}
                                />
                              </div>
                            )}

                            {/* DURATION FIELD */}
                            {(exType === "timed" || exType === "cardio") && (
                              <div>
                                <label className="text-[11px] text-neutral-400 block mb-1">Duration (sec)</label>
                                <Input
                                  type="number"
                                  min="1"
                                  placeholder="60"
                                  value={durationSec}
                                  onChange={e => setDurationSec(e.target.value === "" ? "" : Number(e.target.value))}
                                  className="h-9 text-sm"
                                  required={exType === "timed"}
                                />
                              </div>
                            )}

                            {/* RPE FIELD */}
                            <div>
                              <label className="text-[11px] text-neutral-400 block mb-1">RPE (1–10)</label>
                              <Input
                                type="number"
                                step="0.5"
                                min="1"
                                max="10"
                                placeholder="8.0"
                                value={rpe}
                                onChange={e => setRpe(e.target.value === "" ? "" : Number(e.target.value))}
                                className="h-9 text-sm"
                              />
                            </div>
                          </div>

                          {/* COLLAPSIBLE MORE OPTIONS */}
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => setShowMoreOptions(prev => !prev)}
                              className="text-[11px] text-neutral-400 hover:text-neutral-200 flex items-center gap-1"
                            >
                              {showMoreOptions ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                              <span>More options (Warmup set, Notes)</span>
                            </button>

                            {showMoreOptions && (
                              <div className="mt-2.5 space-y-3 p-3 bg-neutral-950 border border-neutral-800 rounded-md text-xs">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    id="isWarmup"
                                    checked={isWarmup}
                                    onChange={e => setIsWarmup(e.target.checked)}
                                    className="rounded border-neutral-700 bg-neutral-900 text-emerald-500 focus:ring-emerald-500 h-4 w-4"
                                  />
                                  <label htmlFor="isWarmup" className="text-neutral-300 flex items-center gap-1">
                                    <Flame className="h-3.5 w-3.5 text-amber-400" /> Warmup Set (Excluded from PRs & Volume)
                                  </label>
                                </div>

                                <div>
                                  <label className="text-[11px] text-neutral-400 block mb-1">Notes</label>
                                  <Input
                                    placeholder="e.g. Easy set, good form"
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
                            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold h-10"
                          >
                            <Plus className="h-4 w-4 mr-1" /> Log Set
                          </Button>
                        </form>
                      </CardContent>
                    </Card>
                  )}

                  {/* LOGGED SETS FOR SESSION LIST */}
                  <Card className="bg-neutral-900 border-neutral-800">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-semibold flex items-center justify-between">
                        <span>Logged Sets ({sessionSets.length})</span>
                      </CardTitle>
                    </CardHeader>

                    <CardContent className="space-y-2">
                      {sessionSets.length === 0 ? (
                        <div className="text-center py-6 text-xs text-neutral-500 border border-dashed border-neutral-800 rounded-md">
                          No sets logged for this session yet.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {sessionSets.map((s) => {
                            const setEx = s.exercise || exercises.find(e => e.id === s.exercise_id)
                            const isEditing = editingSetId === s.id

                            return (
                              <div
                                key={s.id}
                                className="p-3 bg-neutral-950 border border-neutral-800 rounded-md text-xs space-y-2"
                              >
                                {!isEditing ? (
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                      <span className="font-mono text-neutral-500 font-bold">#{s.set_number}</span>
                                      <div>
                                        <div className="font-semibold text-white">
                                          {setEx?.name || `Exercise #${s.exercise_id}`}
                                        </div>
                                        <div className="text-[11px] text-neutral-400 flex items-center gap-2 mt-0.5">
                                          {s.weight_kg && <span>{s.weight_kg} kg</span>}
                                          {s.reps && <span>× {s.reps} reps</span>}
                                          {s.duration_seconds && <span>{s.duration_seconds}s</span>}
                                          {s.rpe && <span className="text-amber-400 font-mono">@ RPE {s.rpe}</span>}
                                          {s.is_warmup && (
                                            <span className="text-amber-400 font-semibold flex items-center gap-0.5">
                                              <Flame className="h-3 w-3" /> Warmup
                                            </span>
                                          )}
                                        </div>
                                        {s.notes && <div className="text-[11px] text-neutral-500 italic mt-0.5">{s.notes}</div>}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1">
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => handleStartEditSet(s)}
                                        className="h-7 w-7 text-neutral-400 hover:text-white"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => handleDeleteSet(s.id)}
                                        className="h-7 w-7 text-red-400 hover:text-red-300"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  /* INLINE EDIT FORM */
                                  <div className="space-y-2.5 pt-1">
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                      <div>
                                        <label className="text-[10px] text-neutral-400">Weight (kg)</label>
                                        <Input
                                          type="number"
                                          step="0.5"
                                          value={editWeight}
                                          onChange={e => setEditWeight(e.target.value === "" ? "" : Number(e.target.value))}
                                          className="h-7 text-xs"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] text-neutral-400">Reps</label>
                                        <Input
                                          type="number"
                                          value={editReps}
                                          onChange={e => setEditReps(e.target.value === "" ? "" : Number(e.target.value))}
                                          className="h-7 text-xs"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] text-neutral-400">Duration (s)</label>
                                        <Input
                                          type="number"
                                          value={editDurationSec}
                                          onChange={e => setEditDurationSec(e.target.value === "" ? "" : Number(e.target.value))}
                                          className="h-7 text-xs"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] text-neutral-400">RPE</label>
                                        <Input
                                          type="number"
                                          step="0.5"
                                          value={editRpe}
                                          onChange={e => setEditRpe(e.target.value === "" ? "" : Number(e.target.value))}
                                          className="h-7 text-xs"
                                        />
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between gap-2 pt-1">
                                      <label className="flex items-center gap-1.5 text-[11px] text-neutral-300">
                                        <input
                                          type="checkbox"
                                          checked={editIsWarmup}
                                          onChange={e => setEditIsWarmup(e.target.checked)}
                                          className="rounded border-neutral-700 bg-neutral-900 text-emerald-500 h-3.5 w-3.5"
                                        />
                                        Warmup
                                      </label>

                                      <div className="flex items-center gap-1">
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => setEditingSetId(null)}
                                          className="h-7 text-xs"
                                        >
                                          Cancel
                                        </Button>
                                        <Button
                                          size="sm"
                                          onClick={() => handleSaveEditSet(s.id)}
                                          className="h-7 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                                        >
                                          Save
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {/* FINISH WORKOUT BUTTON */}
                      <div className="pt-4">
                        <Button
                          onClick={handleFinishMainWorkoutClick}
                          disabled={submitting}
                          size="lg"
                          className="w-full h-12 text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg"
                        >
                          <CheckCircle2 className="h-5 w-5 mr-2" />
                          {cooldownTemplate?.items && cooldownTemplate.items.length > 0
                            ? "Complete Main Workout → Enter Cooldown"
                            : "FINISH WORKOUT"}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          ) : (
            /* PRE-WORKOUT VIEW: SELECT & START PLAN */
            <div className="space-y-6">
              <Card className="bg-neutral-900 border-neutral-800">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-semibold">Workout Plans</CardTitle>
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

                <CardContent className="space-y-6">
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

                        {/* Warmup & Cooldown summary badges if attached */}
                        {(activeSelectedPlan.warmup_template_name || activeSelectedPlan.cooldown_template_name) && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
                            {activeSelectedPlan.warmup_template_name && (
                              <span className="inline-flex items-center gap-1 bg-amber-950/40 text-amber-300 border border-amber-800/60 px-2.5 py-0.5 rounded-full text-[11px]">
                                <Flame className="h-3 w-3 text-amber-400" /> Warm-Up: {activeSelectedPlan.warmup_template_name}
                              </span>
                            )}
                            {activeSelectedPlan.cooldown_template_name && (
                              <span className="inline-flex items-center gap-1 bg-indigo-950/40 text-indigo-300 border border-indigo-800/60 px-2.5 py-0.5 rounded-full text-[11px]">
                                <Sparkles className="h-3 w-3 text-indigo-400" /> Cooldown: {activeSelectedPlan.cooldown_template_name}
                              </span>
                            )}
                          </div>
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

                  {/* REUSABLE WARM-UP & COOLDOWN TEMPLATES SECTION */}
                  {templates.length > 0 && (
                    <div className="pt-6 border-t border-neutral-800/80 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-indigo-400" /> Templates
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {templates.map(tpl => (
                          <div
                            key={tpl.id}
                            className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-between hover:border-neutral-700 transition-colors"
                          >
                            <div className="space-y-0.5 min-w-0 pr-2">
                              <div className="text-xs font-semibold text-white flex items-center gap-1.5 truncate">
                                {tpl.template_type === "warmup" ? (
                                  <Flame className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                                )}
                                <span className="truncate">{tpl.name}</span>
                              </div>
                              <div className="text-[11px] text-neutral-400 truncate">
                                {tpl.items?.length || 0} movements {tpl.description ? `· ${tpl.description}` : ""}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedTemplateId(tpl.id)
                                setIsTemplateModalOpen(true)
                              }}
                              className="h-7 text-[11px] font-semibold tracking-wide border-neutral-700 hover:bg-neutral-800 px-3 shrink-0"
                            >
                              VIEW
                            </Button>
                          </div>
                        ))}
                      </div>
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

      {/* TEMPLATE DETAIL MODAL */}
      <TemplateDetailModal
        isOpen={isTemplateModalOpen}
        onClose={() => {
          setIsTemplateModalOpen(false)
          setSelectedTemplateId(null)
        }}
        templateId={selectedTemplateId}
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
