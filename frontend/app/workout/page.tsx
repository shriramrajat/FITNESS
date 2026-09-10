"use client"

import * as React from "react"
import { workoutApi, WorkoutPlan, WorkoutSession, Exercise } from "@/lib/api/workout"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Dumbbell, Check, Play, Flame, Timer, AlertCircle } from "lucide-react"

export default function WorkoutPage() {
  const [date] = React.useState(getLocalDateString())
  const [plans, setPlans] = React.useState<WorkoutPlan[]>([])
  const [exercises, setExercises] = React.useState<Exercise[]>([])
  const [sessions, setSessions] = React.useState<WorkoutSession[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  
  // Active session state
  const activeSession = sessions.find(s => !s.ended_at)
  
  // Elapsed time state
  const [elapsedSeconds, setElapsedSeconds] = React.useState<number>(0)

  // Set Logging State
  const [selectedExerciseId, setSelectedExerciseId] = React.useState<number | null>(null)
  const [reps, setReps] = React.useState<number | "">("")
  const [weight, setWeight] = React.useState<number | "">("")
  const [rpe, setRpe] = React.useState<number | "">("")
  const [durationSec, setDurationSec] = React.useState<number | "">("")
  const [isWarmup, setIsWarmup] = React.useState<boolean>(false)
  const [notes, setNotes] = React.useState<string>("")
  
  const loadData = React.useCallback(async () => {
    try {
      const [p, e, s] = await Promise.all([
        workoutApi.getPlans(),
        workoutApi.getExercises(),
        workoutApi.getSessions(date)
      ])
      setPlans(p)
      setExercises(e)
      setSessions(s)
      setError(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load workout data.")
    } finally {
      setLoading(false)
    }
  }, [date])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])

  // Timer tick for active session
  React.useEffect(() => {
    if (!activeSession) return
    const start = new Date(activeSession.started_at).getTime()
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((Date.now() - start) / 1000))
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

  const [submitting, setSubmitting] = React.useState(false)

  const selectedExercise = exercises.find(e => e.id === selectedExerciseId)
  const exType = selectedExercise?.exercise_type || "weighted"

  const showWeight = exType === "weighted" || exType === "bodyweight_weighted"
  const showReps = exType === "weighted" || exType === "bodyweight" || exType === "bodyweight_weighted"
  const showDuration = exType === "timed" || exType === "cardio"
  const showRpe = exType !== "cardio"

  const startSession = async (planId?: number) => {
    setError(null)
    setSubmitting(true)
    try {
      const s = await workoutApi.startSession({
        date,
        plan_id: planId,
        started_at: new Date().toISOString(),
      })
      setSessions([...sessions, s])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to start workout session.")
    } finally {
      setSubmitting(false)
    }
  }

  const finishSession = async () => {
    if (!activeSession) return
    setError(null)
    setSubmitting(true)
    try {
      const s = await workoutApi.finishSession(activeSession.id, { ended_at: new Date().toISOString() })
      setSessions(sessions.map(x => x.id === s.id ? s : x))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to finish workout session.")
    } finally {
      setSubmitting(false)
    }
  }

  const logSet = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession || !selectedExerciseId || submitting) return
    setError(null)
    setSubmitting(true)
    
    try {
      const setNumber = (activeSession.sets?.filter(s => s.exercise_id === selectedExerciseId).length || 0) + 1
      const data: Record<string, unknown> = {
        exercise_id: selectedExerciseId,
        set_number: setNumber,
        is_warmup: isWarmup
      }
      if (showReps && reps !== "" && reps > 0) data.reps = reps
      if (showWeight && weight !== "" && weight > 0) data.weight_kg = weight
      if (showRpe && rpe !== "" && rpe >= 1 && rpe <= 10) data.rpe = rpe
      if (showDuration && durationSec !== "" && durationSec > 0) data.duration_seconds = durationSec
      if (notes.trim()) data.notes = notes.trim()
      
      const newSet = await workoutApi.logSet(activeSession.id, data)
      setSessions(sessions.map(s => {
        if (s.id === activeSession.id) {
          return { ...s, sets: [...(s.sets || []), newSet] }
        }
        return s
      }))
      
      // Reset input fields for next set
      setReps("")
      setDurationSec("")
      setNotes("")
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log workout set.")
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
    <div className="space-y-6 animate-in fade-in duration-500 pb-10">
      <h1 className="text-2xl font-bold tracking-tight">Workout</h1>

      {error && (
        <div className="p-4 bg-red-900/30 border border-red-800 text-red-200 text-sm rounded-md flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-xs text-neutral-400 hover:text-white">Dismiss</button>
        </div>
      )}

      {activeSession ? (
        <div className="space-y-6">
          <Card className="border-blue-900 bg-blue-950/20">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Timer className="h-6 w-6 text-blue-400 animate-pulse" />
                <div>
                  <div className="text-sm text-blue-400 font-medium">Session Active</div>
                  <div className="text-lg font-mono font-bold text-white">{formatTimer(elapsedSeconds)}</div>
                </div>
              </div>
              <Button onClick={finishSession} disabled={submitting} className="bg-blue-600 hover:bg-blue-700">
                {submitting ? "Finishing..." : "Finish Session"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex justify-between items-center text-base">
                <span>Log Set</span>
                {selectedExercise && (
                  <span className="text-xs font-normal text-emerald-400 uppercase tracking-wider bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800">
                    {typeof selectedExercise.category === 'object' ? selectedExercise.category.name : selectedExercise.category} • {selectedExercise.exercise_type}
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm text-neutral-400 mb-1 block">Exercise</label>
                <select 
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  value={selectedExerciseId || ""}
                  onChange={e => setSelectedExerciseId(Number(e.target.value))}
                >
                  <option value="">Select an exercise...</option>
                  {exercises.map(ex => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({typeof ex.category === 'object' ? ex.category.name : ex.category})
                    </option>
                  ))}
                </select>
              </div>

              {selectedExerciseId && (
                <form onSubmit={logSet} className="space-y-4 border-t border-neutral-800 pt-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {showWeight && (
                      <div>
                        <label className="text-xs text-neutral-400 mb-1 block">
                          {exType === "bodyweight_weighted" ? "Added Weight (kg)" : "Weight (kg)"}
                        </label>
                        <Input 
                          type="number" step="0.5" min="0" inputMode="decimal"
                          placeholder="0.0"
                          value={weight} onChange={e => setWeight(e.target.value === "" ? "" : Number(e.target.value))} 
                        />
                      </div>
                    )}

                    {showReps && (
                      <div>
                        <label className="text-xs text-neutral-400 mb-1 block">Reps</label>
                        <Input 
                          type="number" min="1" inputMode="numeric"
                          placeholder="10"
                          value={reps} onChange={e => setReps(e.target.value === "" ? "" : Number(e.target.value))} 
                          required
                        />
                      </div>
                    )}

                    {showDuration && (
                      <div>
                        <label className="text-xs text-neutral-400 mb-1 block">Duration (sec)</label>
                        <Input 
                          type="number" min="1" inputMode="numeric"
                          placeholder="60"
                          value={durationSec} onChange={e => setDurationSec(e.target.value === "" ? "" : Number(e.target.value))} 
                          required
                        />
                      </div>
                    )}

                    {showRpe && (
                      <div>
                        <label className="text-xs text-neutral-400 mb-1 block">RPE (1-10)</label>
                        <Input 
                          type="number" step="0.5" min="1" max="10" inputMode="decimal"
                          placeholder="8.0"
                          value={rpe} onChange={e => setRpe(e.target.value === "" ? "" : Number(e.target.value))} 
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <label className="flex items-center gap-2 text-sm text-neutral-300 cursor-pointer">
                      <input 
                        type="checkbox"
                        checked={isWarmup}
                        onChange={e => setIsWarmup(e.target.checked)}
                        className="rounded bg-neutral-900 border-neutral-700 text-emerald-500 focus:ring-0"
                      />
                      <span className="flex items-center gap-1">
                        <Flame className="h-4 w-4 text-orange-400" /> Warmup Set
                      </span>
                    </label>

                    <div className="flex-1 max-w-xs ml-4">
                      <Input 
                        placeholder="Notes (optional)" 
                        value={notes} 
                        onChange={e => setNotes(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  <Button type="submit" disabled={submitting} className="w-full bg-emerald-600 hover:bg-emerald-700">
                    <Check className="h-4 w-4 mr-2" /> {submitting ? "Logging Set..." : "Log Set"}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {activeSession.sets && activeSession.sets.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Logged Sets ({activeSession.sets.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {activeSession.sets.map((s, i) => {
                    const ex = exercises.find(e => e.id === s.exercise_id)
                    return (
                      <div key={i} className="flex justify-between items-center py-2.5 border-b border-neutral-800/50 last:border-0">
                        <div className="flex items-center gap-2">
                          {s.is_warmup && (
                            <span className="px-1.5 py-0.5 text-[10px] uppercase font-bold bg-orange-950/60 text-orange-400 border border-orange-800 rounded">
                              Warmup
                            </span>
                          )}
                          <div className="text-sm font-medium">{ex?.name || 'Unknown'}</div>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-neutral-300">
                          {s.weight_kg ? <span>{s.weight_kg} kg</span> : null}
                          {s.reps ? <span>× {s.reps} reps</span> : null}
                          {s.duration_seconds ? <span>⏱ {s.duration_seconds}s</span> : null}
                          {s.rpe ? <span className="text-xs text-neutral-400 bg-neutral-800 px-1.5 py-0.5 rounded">RPE {s.rpe}</span> : null}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <Button onClick={() => startSession()} disabled={submitting} size="lg" className="w-full h-16 text-lg bg-emerald-600 hover:bg-emerald-700">
            <Play className="h-5 w-5 mr-2" /> {submitting ? "Starting..." : "Start Freestyle Workout"}
          </Button>

          {plans.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold mb-3 mt-8">Your Plans</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {plans.map(p => (
                  <Card key={p.id} className="cursor-pointer hover:border-neutral-700 transition-colors" onClick={() => startSession(p.id)}>
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <div className="font-semibold">{p.name}</div>
                        <div className="text-xs text-neutral-400 mt-1">{p.exercises?.length || 0} exercises</div>
                      </div>
                      <Play className="h-5 w-5 text-emerald-500" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {sessions.filter(s => s.ended_at).length > 0 && (
            <div>
              <h2 className="text-lg font-semibold mb-3 mt-8">Today&apos;s History</h2>
              <div className="space-y-3">
                {sessions.filter(s => s.ended_at).map(s => (
                  <Card key={s.id}>
                    <CardContent className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Dumbbell className="h-5 w-5 text-neutral-500" />
                        <div>
                          <div className="font-medium">Session Completed</div>
                          <div className="text-xs text-neutral-400">{s.sets?.length || 0} sets logged</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

