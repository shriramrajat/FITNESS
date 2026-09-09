"use client"

import * as React from "react"
import { workoutApi, WorkoutPlan, WorkoutSession, Exercise } from "@/lib/api/workout"
import { getLocalDateString } from "@/lib/date"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Dumbbell, Check, Play } from "lucide-react"

export default function WorkoutPage() {
  const [date] = React.useState(getLocalDateString())
  const [plans, setPlans] = React.useState<WorkoutPlan[]>([])
  const [exercises, setExercises] = React.useState<Exercise[]>([])
  const [sessions, setSessions] = React.useState<WorkoutSession[]>([])
  const [loading, setLoading] = React.useState(true)
  
  // Active session state
  const activeSession = sessions.find(s => !s.ended_at)
  
  // Set Logging State
  const [selectedExerciseId, setSelectedExerciseId] = React.useState<number | null>(null)
  const [reps, setReps] = React.useState<number | "">("")
  const [weight, setWeight] = React.useState<number | "">("")
  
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
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [date])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])
  const startSession = async (planId?: number) => {
    try {
      const s = await workoutApi.startSession({ date, plan_id: planId })
      setSessions([...sessions, s])
    } catch (err) {
      console.error(err)
    }
  }

  const finishSession = async () => {
    if (!activeSession) return
    try {
      const s = await workoutApi.finishSession(activeSession.id, { ended_at: new Date().toISOString() })
      setSessions(sessions.map(x => x.id === s.id ? s : x))
    } catch (err) {
      console.error(err)
    }
  }

  const logSet = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession || !selectedExerciseId) return
    
    try {
      const data: Record<string, unknown> = {
        exercise_id: selectedExerciseId,
        set_number: (activeSession.sets?.filter(s => s.exercise_id === selectedExerciseId).length || 0) + 1,
        is_warmup: false
      }
      if (reps !== "") data.reps = reps
      if (weight !== "") data.weight_kg = weight
      
      const newSet = await workoutApi.logSet(activeSession.id, data)
      setSessions(sessions.map(s => {
        if (s.id === activeSession.id) {
          return { ...s, sets: [...(s.sets || []), newSet] }
        }
        return s
      }))
      // Reset form but keep exercise selected for the next set
      setReps("")
    } catch (err) {
      console.error(err)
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

      {activeSession ? (
        <div className="space-y-6">
          <Card className="border-blue-900 bg-blue-950/20">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-sm text-blue-400 font-medium">Session Active</div>
                <div className="text-xs text-neutral-400">Started at {new Date(activeSession.started_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
              </div>
              <Button onClick={finishSession} className="bg-blue-600 hover:bg-blue-700">
                Finish Session
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Log Set</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <label className="text-sm text-neutral-400 mb-1 block">Exercise</label>
                <select 
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm"
                  value={selectedExerciseId || ""}
                  onChange={e => setSelectedExerciseId(Number(e.target.value))}
                >
                  <option value="">Select an exercise...</option>
                  {exercises.map(ex => (
                    <option key={ex.id} value={ex.id}>{ex.name}</option>
                  ))}
                </select>
              </div>

              {selectedExerciseId && (
                <form onSubmit={logSet} className="space-y-4 border-t border-neutral-800 pt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-neutral-400 mb-1 block">Weight (kg)</label>
                      <Input 
                        type="number" step="0.5" inputMode="decimal"
                        value={weight} onChange={e => setWeight(e.target.value === "" ? "" : Number(e.target.value))} 
                      />
                    </div>
                    <div>
                      <label className="text-sm text-neutral-400 mb-1 block">Reps</label>
                      <Input 
                        type="number" inputMode="numeric"
                        value={reps} onChange={e => setReps(e.target.value === "" ? "" : Number(e.target.value))} 
                        required
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full">
                    <Check className="h-4 w-4 mr-2" /> Log Set
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {activeSession.sets && activeSession.sets.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Today&apos;s Log</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {activeSession.sets.map((s, i) => {
                    const ex = exercises.find(e => e.id === s.exercise_id)
                    return (
                      <div key={i} className="flex justify-between items-center py-2 border-b border-neutral-800/50 last:border-0">
                        <div className="text-sm font-medium">{ex?.name || 'Unknown'}</div>
                        <div className="text-sm text-neutral-400">
                          {s.weight_kg ? `${s.weight_kg}kg × ` : ''}{s.reps ? `${s.reps} reps` : ''}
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
          <Button onClick={() => startSession()} size="lg" className="w-full h-16 text-lg">
            <Play className="h-5 w-5 mr-2" /> Start Freestyle Workout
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
                        <div className="text-xs text-neutral-400 mt-1">{p.exercises.length} exercises</div>
                      </div>
                      <Play className="h-5 w-5 text-neutral-500" />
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
