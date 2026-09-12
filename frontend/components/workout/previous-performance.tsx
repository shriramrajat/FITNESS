"use client"

import * as React from "react"
import { workoutApi, WorkoutSet, WorkoutSession } from "@/lib/api/workout"
import { History } from "lucide-react"

interface PreviousPerformanceProps {
  exerciseId: number
  currentSessionDate: string
}

interface PriorPerformance {
  date: string
  sets: WorkoutSet[]
}

export function PreviousPerformance({ exerciseId, currentSessionDate }: PreviousPerformanceProps) {
  const [loading, setLoading] = React.useState(true)
  const [prior, setPrior] = React.useState<PriorPerformance | null>(null)

  React.useEffect(() => {
    let active = true

    async function fetchHistory() {
      setLoading(true)
      try {
        // Fetch all historical sessions
        const allSessions: WorkoutSession[] = await workoutApi.getSessions()
        
        // Strict date rule: completed session AND session.date < currentSessionDate
        const priorCompletedSessions = allSessions
          .filter(s => Boolean(s.ended_at) && s.date < currentSessionDate)
          .sort((a, b) => b.date.localeCompare(a.date) || b.started_at.localeCompare(a.started_at))

        let found: PriorPerformance | null = null

        for (const session of priorCompletedSessions) {
          const sets = await workoutApi.getWorkoutSessionSets(session.id)
          const exerciseSets = sets.filter(s => s.exercise_id === exerciseId)
          if (exerciseSets.length > 0) {
            found = {
              date: session.date,
              sets: exerciseSets.sort((a, b) => a.set_number - b.set_number),
            }
            break
          }
        }

        if (active) {
          setPrior(found)
        }
      } catch {
        if (active) setPrior(null)
      } finally {
        if (active) setLoading(false)
      }
    }

    if (exerciseId && currentSessionDate) {
      fetchHistory()
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPrior(null)
    }

    return () => {
      active = false
    }
  }, [exerciseId, currentSessionDate])

  if (loading) {
    return (
      <div className="text-xs text-neutral-500 flex items-center gap-1 animate-pulse py-1">
        <History className="h-3.5 w-3.5" /> Loading previous performance...
      </div>
    )
  }

  if (!prior || prior.sets.length === 0) {
    return (
      <div className="text-xs text-amber-400/90 bg-amber-950/20 border border-amber-900/40 rounded px-3 py-2 flex items-center gap-1.5">
        <History className="h-3.5 w-3.5 shrink-0" />
        <span>First time logging this exercise</span>
      </div>
    )
  }

  const formatSetSummary = (s: WorkoutSet) => {
    const parts: string[] = []
    if (s.weight_kg !== null && s.weight_kg !== undefined) parts.push(`${s.weight_kg}kg`)
    if (s.reps !== null && s.reps !== undefined) parts.push(`${s.reps} reps`)
    if (s.duration_seconds !== null && s.duration_seconds !== undefined) parts.push(`${s.duration_seconds}s`)
    if (s.is_warmup) parts.push('(warmup)')
    return parts.join(' × ') || '1 set'
  }

  return (
    <div className="text-xs bg-neutral-900/80 border border-neutral-800 rounded-md p-3 space-y-1.5">
      <div className="flex items-center justify-between text-neutral-400 font-medium">
        <span className="flex items-center gap-1 text-emerald-400">
          <History className="h-3.5 w-3.5" /> Previous Performance
        </span>
        <span className="text-[11px] text-neutral-500">{prior.date}</span>
      </div>
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {prior.sets.map((s, idx) => (
          <span
            key={s.id || idx}
            className="inline-flex items-center gap-1 bg-neutral-800 text-neutral-200 px-2 py-0.5 rounded text-[11px] font-mono"
          >
            <span className="text-neutral-500 text-[10px]">#{s.set_number}</span>
            {formatSetSummary(s)}
          </span>
        ))}
      </div>
    </div>
  )
}
