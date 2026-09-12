"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight, Droplet, Plus, Activity, Moon, Dumbbell, Utensils, Target, Scale } from "lucide-react"
import { getLocalDateString, addDays, formatDisplayDate } from "@/lib/date"
import { todayApi } from "@/lib/api/today"
import { TodayResponse } from "@/lib/types"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ProgressBar } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import Link from "next/link"
import { CheckinModal } from "@/components/today/checkin-modal"

export default function TodayPage() {
  const [date, setDate] = React.useState(getLocalDateString())
  const [data, setData] = React.useState<TodayResponse | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [isCheckinOpen, setIsCheckinOpen] = React.useState(false)

  const loadData = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await todayApi.getTodayDashboard(date)
      setData(result)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load today's data.")
    } finally {
      setLoading(false)
    }
  }, [date])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])

  const handlePrevDay = () => setDate(d => addDays(d, -1))
  const handleNextDay = () => setDate(d => addDays(d, 1))
  const handleToday = () => setDate(getLocalDateString())

  const isToday = date === getLocalDateString()

  const [waterSubmitting, setWaterSubmitting] = React.useState(false)

  // Quick Water Add
  const handleAddWater = async (ml: number) => {
    if (waterSubmitting) return
    setWaterSubmitting(true)
    setError(null)
    try {
      await todayApi.checkIn(date, { water_amount_ml: ml })
      await loadData()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to log water intake.")
    } finally {
      setWaterSubmitting(false)
    }
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <p className="text-red-400">{error}</p>
        <Button onClick={loadData}>Retry</Button>
      </div>
    )
  }

  return (
    <div className="space-y-4 animate-in fade-in duration-500">
      
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Button variant="ghost" size="icon" onClick={handlePrevDay}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="text-center w-36">
            <h1 className="text-xl font-bold">{formatDisplayDate(date)}</h1>
            {!isToday && (
              <button onClick={handleToday} className="text-xs text-blue-500 hover:underline">
                Back to Today
              </button>
            )}
          </div>
          <Button variant="ghost" size="icon" onClick={handleNextDay} disabled={date >= getLocalDateString()}>
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
        <Button onClick={() => setIsCheckinOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Check In
        </Button>
      </div>

      {loading || !data ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-48 w-full" />
          <div className="grid grid-cols-2 gap-4">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      ) : (
        <>
          {/* COMPLETION PROGRESS */}
          <Card className="bg-neutral-900 border-neutral-800">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-medium text-neutral-400 uppercase tracking-wider mb-1">Daily Completion</h2>
                <div className="text-2xl font-bold">{data.completion.completion_percent}%</div>
              </div>
              <div className="text-right">
                <div className="text-sm text-neutral-400">{data.completion.completed_count} / {data.completion.total_count} Logged</div>
                <div className="flex gap-1 mt-2">
                  <div className={`h-2 w-8 rounded-full ${data.completion.items.weight ? 'bg-green-500' : 'bg-neutral-800'}`} />
                  <div className={`h-2 w-8 rounded-full ${data.completion.items.water ? 'bg-blue-500' : 'bg-neutral-800'}`} />
                  <div className={`h-2 w-8 rounded-full ${data.completion.items.nutrition ? 'bg-orange-500' : 'bg-neutral-800'}`} />
                  <div className={`h-2 w-8 rounded-full ${data.completion.items.recovery ? 'bg-indigo-500' : 'bg-neutral-800'}`} />
                  <div className={`h-2 w-8 rounded-full ${data.completion.items.activity ? 'bg-teal-500' : 'bg-neutral-800'}`} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* MAIN DOMAINS GRID */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* WEIGHT */}
            <Card>
              <CardContent className="p-4 flex flex-col h-full justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2 text-neutral-400">
                    <Scale className="h-4 w-4" />
                    <span className="text-sm font-medium">Body Weight</span>
                  </div>
                </div>
                {data.body.canonical_weight_kg ? (
                  <div>
                    <div className="text-3xl font-bold">{data.body.canonical_weight_kg} <span className="text-sm font-normal text-neutral-500">kg</span></div>
                    {data.body.bmi && <div className="text-sm text-neutral-400 mt-1">BMI {data.body.bmi}</div>}
                  </div>
                ) : (
                  <div className="text-neutral-500 text-sm italic">No weight logged.</div>
                )}
              </CardContent>
            </Card>

            {/* WATER */}
            <Card>
              <CardContent className="p-4 flex flex-col h-full justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2 text-blue-400">
                    <Droplet className="h-4 w-4" />
                    <span className="text-sm font-medium">Water</span>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" disabled={waterSubmitting} className="h-6 px-2 text-xs" onClick={() => handleAddWater(250)}>+250</Button>
                    <Button variant="secondary" size="sm" disabled={waterSubmitting} className="h-6 px-2 text-xs" onClick={() => handleAddWater(500)}>+500</Button>
                  </div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-blue-100">{data.water.total_ml} <span className="text-sm font-normal text-blue-500">/ {data.water.target_ml || '∞'} ml</span></div>
                  {data.water.target_ml && (
                    <ProgressBar 
                      value={data.water.total_ml} 
                      max={data.water.target_ml} 
                      indicatorColor="bg-blue-500" 
                      className="mt-2" 
                    />
                  )}
                </div>
              </CardContent>
            </Card>

            {/* NUTRITION */}
            <Card className="md:col-span-2">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-orange-400 mb-4">
                  <Utensils className="h-4 w-4" />
                  <span className="text-sm font-medium">Nutrition</span>
                </div>
                {data.nutrition ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <div className="text-xs text-neutral-400 mb-1">Calories</div>
                      <div className="text-xl font-bold">{Math.round(data.nutrition.calories ?? data.nutrition.total_calories ?? 0)} <span className="text-xs font-normal text-neutral-500">/ {data.nutrition.calorie_target ?? data.nutrition.target_calories ?? '?'}</span></div>
                      {(data.nutrition.calorie_target || data.nutrition.target_calories) && (
                        <ProgressBar
                          value={data.nutrition.calories ?? data.nutrition.total_calories ?? 0}
                          max={(data.nutrition.calorie_target || data.nutrition.target_calories)!}
                          indicatorColor="bg-orange-500"
                          className="mt-1 h-1"
                        />
                      )}
                    </div>
                    <div>
                      <div className="text-xs text-neutral-400 mb-1">Protein</div>
                      <div className="text-xl font-bold">{Math.round(data.nutrition.protein_g ?? data.nutrition.total_protein_g ?? 0)} <span className="text-xs font-normal text-neutral-500">/ {data.nutrition.protein_target_g ?? '?'}g</span></div>
                      {data.nutrition.protein_target_g && (
                        <ProgressBar
                          value={data.nutrition.protein_g ?? data.nutrition.total_protein_g ?? 0}
                          max={data.nutrition.protein_target_g}
                          indicatorColor="bg-red-500"
                          className="mt-1 h-1"
                        />
                      )}
                    </div>
                    <div>
                      <div className="text-xs text-neutral-400 mb-1">Carbs</div>
                      <div className="text-xl font-bold">{Math.round(data.nutrition.carbs_g ?? data.nutrition.total_carbs_g ?? 0)}g</div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-400 mb-1">Fat</div>
                      <div className="text-xl font-bold">{Math.round(data.nutrition.fat_g ?? data.nutrition.total_fat_g ?? 0)}g</div>
                    </div>
                  </div>
                ) : (
                  <div className="text-neutral-500 text-sm italic">No nutrition target configured.</div>
                )}
              </CardContent>
            </Card>

            {/* RECOVERY */}
            <Card>
              <CardContent className="p-4 flex flex-col h-full justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2 text-indigo-400">
                    <Moon className="h-4 w-4" />
                    <span className="text-sm font-medium">Recovery</span>
                  </div>
                  <Link href="/recovery">
                    <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-indigo-400 hover:text-indigo-300 hover:bg-indigo-950/40">
                      View Recovery &rarr;
                    </Button>
                  </Link>
                </div>
                {data.recovery ? (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-xs text-neutral-400">Sleep</div>
                      <div className="font-bold text-sm">{data.recovery.sleep_duration_minutes ? `${Math.floor(data.recovery.sleep_duration_minutes / 60)}h ${data.recovery.sleep_duration_minutes % 60}m` : '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-400">Quality</div>
                      <div className="font-bold text-sm">{data.recovery.sleep_quality ? `${data.recovery.sleep_quality}/5` : '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-400">Energy</div>
                      <div className="font-bold text-sm">{data.recovery.energy_score ? `${data.recovery.energy_score}/10` : '-'}</div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div className="text-neutral-500 text-sm italic">No recovery logged.</div>
                    <Link href="/recovery">
                      <Button size="sm" variant="secondary" className="h-7 text-xs bg-indigo-950 text-indigo-300 border border-indigo-800 hover:bg-indigo-900">
                        Log Recovery
                      </Button>
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ACTIVITY */}
            <Card>
              <CardContent className="p-4 flex flex-col h-full justify-between">
                <div className="flex items-center gap-2 text-teal-400 mb-4">
                  <Activity className="h-4 w-4" />
                  <span className="text-sm font-medium">Activity</span>
                </div>
                {data.activity ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-xs text-neutral-400">Steps</div>
                      <div className="font-bold text-teal-100">{data.activity.steps?.toLocaleString() || '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-400">Active Min</div>
                      <div className="font-bold text-teal-100">{data.activity.active_minutes || '-'}</div>
                    </div>
                  </div>
                ) : (
                  <div className="text-neutral-500 text-sm italic">No activity logged today.</div>
                )}
              </CardContent>
            </Card>

            {/* WORKOUT */}
            <Card className="md:col-span-2">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-yellow-400 mb-2">
                    <Dumbbell className="h-4 w-4" />
                    <span className="text-sm font-medium">Workout</span>
                  </div>
                  {data.workout?.completed ? (
                    <div className="text-lg font-bold text-green-400 flex items-center gap-2">
                      <Target className="h-5 w-5" /> Session Completed
                      {data.workout.duration_minutes && <span className="text-sm font-normal text-neutral-400 ml-2">{data.workout.duration_minutes} min</span>}
                    </div>
                  ) : data.workout?.planned === false ? (
                    <div className="text-neutral-400">Rest Day</div>
                  ) : (
                    <div className="text-neutral-300">
                      {data.workout?.planned ? "Workout scheduled for today." : "Workout pending."}
                    </div>
                  )}
                </div>
                <div>
                  <Link href="/workout">
                    <Button size="sm" className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium">
                      <Dumbbell className="h-4 w-4 mr-1.5" />
                      {data.workout?.completed ? "View Workout" : "START WORKOUT"}
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>

          </div>
        </>
      )}

      <CheckinModal 
        isOpen={isCheckinOpen} 
        onClose={() => setIsCheckinOpen(false)} 
        date={date} 
        onSuccess={loadData} 
      />
    </div>
  )
}
