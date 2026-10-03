"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight, Droplet, Moon, Save, Trash2, CheckCircle2, AlertCircle } from "lucide-react"
import { recoveryApi } from "@/lib/api/recovery"
import { waterApi } from "@/lib/api/water"
import { RecoveryResponse, WaterDailyResponse, WaterLogResponse } from "@/lib/types"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ProgressBar } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDisplayDate, getLocalDateString, addDays } from "@/lib/date"
import { getErrorMessage } from "@/lib/api/client"

// Compact rating selector component
function RatingSelector({
  value,
  onChange,
  max,
  label,
}: {
  value: number | null
  onChange: (val: number) => void
  max: 5 | 10
  label: string
}) {
  const options = Array.from({ length: max }, (_, i) => i + 1)
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between items-center text-sm font-medium">
        <span className="text-neutral-300">{label}</span>
        <span className="text-indigo-400 font-bold text-base">{value ?? "-"} <span className="text-xs text-neutral-500 font-normal">/ {max}</span></span>
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none">
        {options.map((num) => {
          const isSelected = value === num
          return (
            <button
              key={num}
              type="button"
              onClick={() => onChange(num)}
              className={`flex-1 min-w-[32px] h-9 rounded-md text-xs font-semibold transition-all flex items-center justify-center border ${
                isSelected
                  ? "bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-900/50 scale-105"
                  : "bg-neutral-900 text-neutral-400 border-neutral-800 hover:bg-neutral-800 hover:text-white"
              }`}
            >
              {num}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function RecoveryPage() {
  const todayDate = getLocalDateString()
  const [date, setDate] = React.useState(todayDate)

  // Recovery State
  const [sleepHours, setSleepHours] = React.useState<number | "">(7)
  const [sleepMins, setSleepMins] = React.useState<number | "">(30)
  const [sleepQuality, setSleepQuality] = React.useState<number | null>(null)
  const [energyScore, setEnergyScore] = React.useState<number | null>(null)
  const [sorenessScore, setSorenessScore] = React.useState<number | null>(null)
  const [stressScore, setStressScore] = React.useState<number | null>(null)
  const [moodScore, setMoodScore] = React.useState<number | null>(null)
  const [notes, setNotes] = React.useState<string>("")

  // Water State
  const [waterDaily, setWaterDaily] = React.useState<WaterDailyResponse | null>(null)
  const [waterLogs, setWaterLogs] = React.useState<WaterLogResponse[]>([])
  const [customWaterMl, setCustomWaterMl] = React.useState<number | "">("")

  // Global & Action Loading / Feedback States
  const [pageLoading, setPageLoading] = React.useState(true)
  const [recoverySubmitting, setRecoverySubmitting] = React.useState(false)
  const [waterSubmitting, setWaterSubmitting] = React.useState(false)
  const [deletingWaterId, setDeletingWaterId] = React.useState<number | null>(null)
  const [recoverySuccess, setRecoverySuccess] = React.useState<string | null>(null)
  const [waterSuccess, setWaterSuccess] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  // History List State
  const [history, setHistory] = React.useState<RecoveryResponse[]>([])

  const isToday = date === todayDate

  // Load daily recovery & water data for selected date
  const loadDailyData = React.useCallback(async (targetDate: string) => {
    setPageLoading(true)
    setError(null)
    setRecoverySuccess(null)
    setWaterSuccess(null)

    try {
      // Parallel fetch recovery, water daily total, water logs, and recent history
      const [recRes, waterDailyRes, waterLogsRes, historyRes] = await Promise.allSettled([
        recoveryApi.getRecovery(targetDate),
        waterApi.getDailyWater(targetDate),
        waterApi.getWaterLogs(targetDate),
        recoveryApi.getRecoveryHistory(addDays(targetDate, -14), targetDate),
      ])

      // 1. Recovery
      if (recRes.status === "fulfilled" && recRes.value) {
        const rec = recRes.value
        if (rec.sleep_duration_minutes != null) {
          setSleepHours(Math.floor(rec.sleep_duration_minutes / 60))
          setSleepMins(rec.sleep_duration_minutes % 60)
        } else {
          setSleepHours("")
          setSleepMins("")
        }
        setSleepQuality(rec.sleep_quality ?? null)
        setEnergyScore(rec.energy_score ?? null)
        setSorenessScore(rec.soreness_score ?? null)
        setStressScore(rec.stress_score ?? null)
        setMoodScore(rec.mood_score ?? null)
        setNotes(rec.notes ?? "")
      } else {
        // Reset form for unlogged date
        setSleepHours("")
        setSleepMins("")
        setSleepQuality(null)
        setEnergyScore(null)
        setSorenessScore(null)
        setStressScore(null)
        setMoodScore(null)
        setNotes("")
      }

      // 2. Water Daily Summary
      if (waterDailyRes.status === "fulfilled" && waterDailyRes.value) {
        setWaterDaily(waterDailyRes.value)
      } else {
        setWaterDaily(null)
      }

      // 3. Water Logs
      if (waterLogsRes.status === "fulfilled" && waterLogsRes.value) {
        setWaterLogs(waterLogsRes.value)
      } else {
        setWaterLogs([])
      }

      // 4. History List
      if (historyRes.status === "fulfilled" && historyRes.value) {
        setHistory(historyRes.value)
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to load recovery data."))
    } finally {
      setPageLoading(false)
    }
  }, [])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDailyData(date)
  }, [date, loadDailyData])

  // Date Navigation handlers
  const handlePrevDay = () => setDate((d) => addDays(d, -1))
  const handleNextDay = () => setDate((d) => addDays(d, 1))
  const handleToday = () => setDate(todayDate)

  // Save Recovery Record
  const handleSaveRecovery = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (recoverySubmitting) return

    setRecoverySubmitting(true)
    setError(null)
    setRecoverySuccess(null)

    // Calculate total minutes
    const hrs = typeof sleepHours === "number" ? sleepHours : 0
    const mins = typeof sleepMins === "number" ? sleepMins : 0
    const totalMins = hrs > 0 || mins > 0 ? hrs * 60 + mins : null

    // Enforce backend validation limits
    if (totalMins !== null && (totalMins < 0 || totalMins > 1440)) {
      setError("Sleep duration must be between 0 and 24 hours.")
      setRecoverySubmitting(false)
      return
    }

    const payload = {
      sleep_duration_minutes: totalMins,
      sleep_quality: sleepQuality,
      energy_score: energyScore,
      soreness_score: sorenessScore,
      stress_score: stressScore,
      mood_score: moodScore,
      notes: notes.trim() ? notes.trim() : null,
    }

    try {
      await recoveryApi.upsertRecovery(date, payload)
      setRecoverySuccess("Recovery log saved successfully!")
      // Reload daily data to ensure state consistency
      await loadDailyData(date)
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to save recovery record."))
    } finally {
      setRecoverySubmitting(false)
    }
  }

  // Quick Add Water
  const handleAddWater = async (amountMl: number) => {
    if (waterSubmitting || amountMl <= 0) return

    setWaterSubmitting(true)
    setError(null)
    setWaterSuccess(null)

    try {
      await waterApi.logWater(date, amountMl)
      setWaterSuccess(`Logged +${amountMl} ml water!`)
      // Refresh water summary & log list
      const [updatedDaily, updatedLogs] = await Promise.all([
        waterApi.getDailyWater(date),
        waterApi.getWaterLogs(date),
      ])
      setWaterDaily(updatedDaily)
      setWaterLogs(updatedLogs)
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to log water."))
    } finally {
      setWaterSubmitting(false)
    }
  }

  // Custom Water Submit
  const handleCustomWaterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const ml = typeof customWaterMl === "number" ? customWaterMl : parseInt(customWaterMl as string, 10)
    if (isNaN(ml) || ml <= 0 || ml > 5000) {
      setError("Please enter a valid water amount between 1 ml and 5000 ml.")
      return
    }
    await handleAddWater(ml)
    setCustomWaterMl("")
  }

  // Delete Water Log Entry
  const handleDeleteWater = async (id: number) => {
    if (deletingWaterId) return
    if (!window.confirm("Are you sure you want to delete this water intake entry?")) return
    setDeletingWaterId(id)
    setError(null)
    try {
      await waterApi.deleteWaterLog(id)
      const [updatedDaily, updatedLogs] = await Promise.all([
        waterApi.getDailyWater(date),
        waterApi.getWaterLogs(date),
      ])
      setWaterDaily(updatedDaily)
      setWaterLogs(updatedLogs)
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to delete water log."))
    } finally {
      setDeletingWaterId(null)
    }
  }

  // Format water display (e.g. 1800 ml -> 1.8 L)
  const formatWaterLiters = (ml: number | null | undefined) => {
    if (ml == null) return "0 L"
    return (ml / 1000).toFixed(1) + " L"
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12 animate-in fade-in duration-500">
      
      {/* HEADER & DATE SELECTOR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-neutral-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Moon className="h-6 w-6 text-indigo-400" />
            RECOVERY
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Track daily sleep, fatigue, stress & hydration in &lt;30 seconds
          </p>
        </div>

        <div className="flex items-center space-x-2 bg-neutral-900 p-1.5 rounded-lg border border-neutral-800 self-start sm:self-auto">
          <Button variant="ghost" size="icon" onClick={handlePrevDay} className="h-8 w-8 text-neutral-300 hover:text-white">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-center w-36">
            <div className="text-sm font-semibold text-white">{formatDisplayDate(date)}</div>
            {!isToday && (
              <button onClick={handleToday} className="text-[10px] text-indigo-400 hover:underline block mx-auto">
                Back to Today
              </button>
            )}
          </div>
          <Button variant="ghost" size="icon" onClick={handleNextDay} disabled={date >= todayDate} className="h-8 w-8 text-neutral-300 hover:text-white">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* HISTORICAL DATE GUARD BANNER */}
      {!isToday && (
        <div className="flex items-center gap-2 bg-amber-950/40 border border-amber-800/60 text-amber-300 px-4 py-2.5 rounded-lg text-xs font-medium">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>Historical Date — Any recovery or water logs saved will apply strictly to <strong>{formatDisplayDate(date)}</strong>.</span>
        </div>
      )}

      {/* ERROR & SUCCESS FEEDBACK */}
      {error && (
        <div className="flex items-center gap-2 bg-red-950/50 border border-red-800 text-red-300 px-4 py-3 rounded-lg text-sm">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {pageLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* SECTION 1: RECOVERY FAST CHECK-IN */}
          <Card className="bg-neutral-900/90 border-neutral-800/90 md:col-span-1 shadow-lg rounded-2xl">
            <CardContent className="p-5 sm:p-7 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-neutral-800/80 mb-2">
                <div className="flex items-center gap-2.5 text-indigo-400 font-bold text-base">
                  <Moon className="h-5 w-5" />
                  <span>Daily Recovery</span>
                </div>
                {recoverySuccess && (
                  <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-medium animate-in fade-in">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Saved</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleSaveRecovery} className="space-y-5">
                
                {/* 1. SLEEP DURATION */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-neutral-300 block">Sleep Duration</label>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 flex-1">
                      <Input
                        type="number"
                        min={0}
                        max={24}
                        placeholder="7"
                        value={sleepHours}
                        onChange={(e) => setSleepHours(e.target.value === "" ? "" : parseInt(e.target.value, 10))}
                        className="bg-neutral-950 border-neutral-800 text-white"
                      />
                      <span className="text-xs text-neutral-400 font-medium">hrs</span>
                    </div>
                    <div className="flex items-center gap-2 flex-1">
                      <Input
                        type="number"
                        min={0}
                        max={59}
                        placeholder="30"
                        value={sleepMins}
                        onChange={(e) => setSleepMins(e.target.value === "" ? "" : parseInt(e.target.value, 10))}
                        className="bg-neutral-950 border-neutral-800 text-white"
                      />
                      <span className="text-xs text-neutral-400 font-medium">mins</span>
                    </div>
                  </div>
                </div>

                {/* 2. SLEEP QUALITY (1-5) */}
                <RatingSelector
                  label="Sleep Quality"
                  value={sleepQuality}
                  onChange={setSleepQuality}
                  max={5}
                />

                {/* 3. ENERGY (1-10) */}
                <RatingSelector
                  label="Energy Score"
                  value={energyScore}
                  onChange={setEnergyScore}
                  max={10}
                />

                {/* 4. MUSCLE SORENESS (1-10) */}
                <RatingSelector
                  label="Muscle Soreness"
                  value={sorenessScore}
                  onChange={setSorenessScore}
                  max={10}
                />

                {/* 5. STRESS (1-10) */}
                <RatingSelector
                  label="Stress Level"
                  value={stressScore}
                  onChange={setStressScore}
                  max={10}
                />

                {/* 6. MOOD (1-10) */}
                <RatingSelector
                  label="Mood Score"
                  value={moodScore}
                  onChange={setMoodScore}
                  max={10}
                />

                {/* 7. NOTES */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-neutral-300 block">Notes (Optional)</label>
                  <Textarea
                    placeholder="Felt sore after leg day, drank chamomile tea..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    maxLength={2000}
                    className="bg-neutral-950 border-neutral-800 text-white text-xs resize-none p-3"
                  />
                </div>

                {/* SAVE BUTTON */}
                <Button
                  type="submit"
                  disabled={recoverySubmitting}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold h-11 transition-all shadow-md shadow-indigo-950/50 mt-4"
                >
                  <Save className="h-4 w-4 mr-2" />
                  {recoverySubmitting ? "Saving..." : "SAVE RECOVERY"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* SECTION 2: HYDRATION / WATER */}
          <Card className="bg-neutral-900/90 border-neutral-800/90 md:col-span-1 shadow-lg flex flex-col justify-between rounded-2xl">
            <CardContent className="p-5 sm:p-7 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-neutral-800/80 mb-2">
                <div className="flex items-center gap-2.5 text-blue-400 font-bold text-base">
                  <Droplet className="h-5 w-5" />
                  <span>Hydration</span>
                </div>
                {waterSuccess && (
                  <div className="flex items-center gap-1.5 text-blue-400 text-xs font-medium animate-in fade-in">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{waterSuccess}</span>
                  </div>
                )}
              </div>

              {/* WATER ACCUMULATED & PROGRESS */}
              <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800/80 space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-neutral-400 font-medium">Accumulated Water</span>
                  <div className="text-right">
                    <span className="text-2xl font-extrabold text-blue-100">
                      {formatWaterLiters(waterDaily?.total_water_ml ?? 0)}
                    </span>
                    <span className="text-xs text-neutral-500 font-medium ml-1">
                      / {waterDaily?.daily_water_target_ml ? formatWaterLiters(waterDaily.daily_water_target_ml) : "No target"}
                    </span>
                  </div>
                </div>

                {waterDaily?.daily_water_target_ml ? (
                  <ProgressBar
                    value={waterDaily.total_water_ml}
                    max={waterDaily.daily_water_target_ml}
                    indicatorColor="bg-blue-500"
                    className="h-2.5"
                  />
                ) : (
                  <div className="text-xs text-neutral-500 italic">Configure target in Profile settings</div>
                )}

                <div className="flex justify-between text-[11px] text-neutral-400 pt-1">
                  <span>{waterDaily?.entry_count || 0} logs today</span>
                  {waterDaily?.remaining_water_ml != null && waterDaily.remaining_water_ml > 0 ? (
                    <span className="text-blue-400 font-medium">{formatWaterLiters(waterDaily.remaining_water_ml)} remaining</span>
                  ) : waterDaily?.daily_water_target_ml ? (
                    <span className="text-emerald-400 font-medium">Target reached! 🎉</span>
                  ) : null}
                </div>
              </div>

              {/* QUICK ADD BUTTONS */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-neutral-400 block">Quick Add</label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={waterSubmitting}
                    onClick={() => handleAddWater(250)}
                    className="bg-neutral-950 border border-blue-900/50 hover:bg-blue-950/40 text-blue-300 font-semibold h-11"
                  >
                    +250 ml <span className="text-[10px] text-neutral-500 font-normal ml-1">(1 cup)</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={waterSubmitting}
                    onClick={() => handleAddWater(500)}
                    className="bg-neutral-950 border border-blue-900/50 hover:bg-blue-950/40 text-blue-300 font-semibold h-11"
                  >
                    +500 ml <span className="text-[10px] text-neutral-500 font-normal ml-1">(1 bottle)</span>
                  </Button>
                </div>
              </div>

              {/* CUSTOM AMOUNT FORM */}
              <form onSubmit={handleCustomWaterSubmit} className="space-y-2 pt-1">
                <label className="text-xs font-medium text-neutral-400 block">Custom Amount</label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={5000}
                    placeholder="350 ml"
                    value={customWaterMl}
                    onChange={(e) => setCustomWaterMl(e.target.value === "" ? "" : parseInt(e.target.value, 10))}
                    className="bg-neutral-950 border-neutral-800 text-white text-sm"
                  />
                  <Button
                    type="submit"
                    disabled={waterSubmitting || !customWaterMl}
                    className="bg-blue-600 hover:bg-blue-500 text-white font-semibold shrink-0"
                  >
                    Log Water
                  </Button>
                </div>
              </form>

              {/* WATER LOGS FOR CURRENT DATE */}
              {waterLogs.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-neutral-800">
                  <label className="text-xs font-medium text-neutral-400 block">Today&apos;s Logs</label>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1 scrollbar-none">
                    {waterLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between bg-neutral-950 px-3 py-1.5 rounded border border-neutral-800 text-xs"
                      >
                        <span className="font-semibold text-blue-200">+{log.amount_ml} ml</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-neutral-500">
                            {new Date(log.logged_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <button
                            type="button"
                            disabled={deletingWaterId === log.id}
                            onClick={() => handleDeleteWater(log.id)}
                            className="text-neutral-500 hover:text-red-400 transition-colors p-0.5"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* SECTION 3: RECENT HISTORY CARDS */}
      <div className="space-y-4 pt-4">
        <h2 className="text-lg font-bold tracking-tight text-white">Recent Recovery History</h2>

        {history.length === 0 ? (
          <Card className="bg-neutral-900 border-neutral-800">
            <CardContent className="p-6 text-center text-neutral-500 text-sm">
              No recovery records logged in the past 14 days. Use the check-in form above to save today&apos;s recovery!
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {history.map((log) => (
              <Card
                key={log.id}
                onClick={() => setDate(log.date)}
                className={`bg-neutral-900 border-neutral-800 hover:border-neutral-700 transition-all cursor-pointer ${
                  log.date === date ? "ring-1 ring-indigo-500 border-indigo-500/50" : ""
                }`}
              >
                <CardContent className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between pb-1.5 border-b border-neutral-800">
                    <span className="font-semibold text-xs text-white">{formatDisplayDate(log.date)}</span>
                    <span className="text-[11px] text-indigo-400 font-medium">
                      {log.sleep_duration_minutes
                        ? `${Math.floor(log.sleep_duration_minutes / 60)}h ${log.sleep_duration_minutes % 60}m`
                        : "No sleep logged"}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1 text-center text-xs">
                    <div>
                      <div className="text-[10px] text-neutral-500">Quality</div>
                      <div className="font-semibold text-neutral-200">{log.sleep_quality ?? "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-neutral-500">Energy</div>
                      <div className="font-semibold text-neutral-200">{log.energy_score ?? "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-neutral-500">Soreness</div>
                      <div className="font-semibold text-neutral-200">{log.soreness_score ?? "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-neutral-500">Stress</div>
                      <div className="font-semibold text-neutral-200">{log.stress_score ?? "-"}</div>
                    </div>
                  </div>

                  {log.notes && (
                    <p className="text-[11px] text-neutral-400 line-clamp-1 italic pt-1 border-t border-neutral-800/60">
                      &quot;{log.notes}&quot;
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
