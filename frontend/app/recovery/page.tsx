"use client"

import * as React from "react"
import { recoveryApi } from "@/lib/api/recovery"
import { RecoveryResponse } from "@/lib/types"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDisplayDate, getLocalDateString, addDays } from "@/lib/date"

export default function RecoveryPage() {
  const [history, setHistory] = React.useState<RecoveryResponse[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const loadHistory = React.useCallback(async () => {
    try {
      const endDate = getLocalDateString()
      const startDate = addDays(endDate, -30)
      const data = await recoveryApi.getRecoveryHistory(startDate, endDate)
      setHistory(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load recovery history.")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadHistory()
  }, [loadHistory])

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/4" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <p className="text-red-400">{error}</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <h1 className="text-2xl font-bold tracking-tight">Recovery History</h1>

      {history.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-neutral-500">
            Log today&apos;s recovery in the Check-in to see history here.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {history.map((log) => (
            <Card key={log.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-neutral-800">
                  <h3 className="font-medium text-white">{formatDisplayDate(log.date)}</h3>
                  <div className="text-xs text-neutral-400">
                    {log.sleep_duration_minutes
                      ? `${Math.floor(log.sleep_duration_minutes / 60)}h ${log.sleep_duration_minutes % 60}m`
                      : 'No sleep logged'}
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-2 text-center text-sm">
                  <div>
                    <div className="text-neutral-500 text-xs mb-1">Quality</div>
                    <div className="font-semibold">{log.sleep_quality || '-'}</div>
                  </div>
                  <div>
                    <div className="text-neutral-500 text-xs mb-1">Energy</div>
                    <div className="font-semibold">{log.energy_score || '-'}</div>
                  </div>
                  <div>
                    <div className="text-neutral-500 text-xs mb-1">Soreness</div>
                    <div className="font-semibold">{log.soreness_score || '-'}</div>
                  </div>
                  <div>
                    <div className="text-neutral-500 text-xs mb-1">Stress</div>
                    <div className="font-semibold">{log.stress_score || '-'}</div>
                  </div>
                  <div>
                    <div className="text-neutral-500 text-xs mb-1">Mood</div>
                    <div className="font-semibold">{log.mood_score || '-'}</div>
                  </div>
                </div>

                {log.notes && (
                  <div className="mt-4 pt-4 border-t border-neutral-800 text-sm text-neutral-400">
                    {log.notes}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
