"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { User, Scale, Target, Sliders, CheckCircle2, AlertCircle, ArrowRight, Save } from "lucide-react"
import { ApiError } from "@/lib/api/client"
import { profileApi } from "@/lib/api/profile"
import { weightApi } from "@/lib/api/weight"
import { Profile } from "@/lib/types"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { getLocalDateString } from "@/lib/date"

export default function SettingsPage() {
  const router = useRouter()
  const todayDate = getLocalDateString()

  // Profile Form State
  const [profile, setProfile] = React.useState<Profile | null>(null)
  const [currentWeight, setCurrentWeight] = React.useState<number | "">("")
  const [initialWeight, setInitialWeight] = React.useState<number | null>(null)
  const [existingWeightEntryId, setExistingWeightEntryId] = React.useState<number | null>(null)

  // Page Mode State
  const [isFirstTimeSetup, setIsFirstTimeSetup] = React.useState(false)
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null)

  // Load Profile & Current Weight
  const loadData = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    setSuccessMessage(null)

    try {
      // 1. Fetch Profile
      const prof = await profileApi.getProfile()
      setProfile(prof)
      setIsFirstTimeSetup(false)

      // 2. Fetch Current Weight from today's canonical entry
      try {
        const canonical = await weightApi.getCanonicalWeight(todayDate)
        if (canonical && canonical.canonical_weight_kg != null) {
          const w = Number(canonical.canonical_weight_kg)
          setCurrentWeight(w)
          setInitialWeight(w)

          // Fetch entries to get exact entry ID if editing
          const entries = await weightApi.getWeightEntries(todayDate)
          if (entries && entries.length > 0) {
            setExistingWeightEntryId(entries[0].id)
          }
        }
      } catch {
        // If no weight for today, fetch latest raw entries
        try {
          const rawEntries = await weightApi.getWeightEntries()
          if (rawEntries && rawEntries.length > 0) {
            const latest = Number(rawEntries[0].weight_kg)
            setCurrentWeight(latest)
            setInitialWeight(latest)
          } else {
            setCurrentWeight("")
            setInitialWeight(null)
          }
        } catch {
          setCurrentWeight("")
          setInitialWeight(null)
        }
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 404) {
        // Genuine 404 -> First time setup
        setIsFirstTimeSetup(true)
        setProfile({
          id: 1,
          name: "",
          date_of_birth: "",
          sex: "male",
          height_cm: 175,
          target_weight_kg: 70,
          activity_level: "moderately_active",
          primary_goal: "fat_loss",
          training_days_per_week: 5,
          workout_preference: "mixed",
          daily_calorie_target: 2000,
          daily_protein_target_g: 150,
          daily_water_target_ml: 2500,
          display_unit: "metric",
        })
        setCurrentWeight(75)
        setInitialWeight(null)
      } else if (err instanceof ApiError) {
        setError(err.message || `Server error (${err.status}). Could not load profile.`)
      } else {
        setError(err instanceof Error ? err.message : "Unable to connect to Fitness OS backend.")
      }
    } finally {
      setLoading(false)
    }
  }, [todayDate])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])

  const handleProfileChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    if (!profile) return
    const { name, value, type } = e.target

    setProfile({
      ...profile,
      [name]: type === "number" ? (value === "" ? "" : Number(value)) : value,
    })
    setSuccessMessage(null)
    setError(null)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    setSaving(true)
    setError(null)
    setSuccessMessage(null)

    // Frontend validation
    if (!profile.name.trim()) {
      setError("Please enter your name.")
      setSaving(false)
      return
    }
    if (!profile.date_of_birth) {
      setError("Please select your date of birth.")
      setSaving(false)
      return
    }
    const dob = new Date(profile.date_of_birth)
    if (isNaN(dob.getTime()) || dob >= new Date()) {
      setError("Date of birth must be a valid date in the past.")
      setSaving(false)
      return
    }

    const h = Number(profile.height_cm)
    if (isNaN(h) || h <= 50 || h >= 300) {
      setError("Height must be between 50 cm and 300 cm.")
      setSaving(false)
      return
    }

    const cw = Number(currentWeight)
    if (isNaN(cw) || cw <= 20 || cw >= 500) {
      setError("Current weight must be between 20 kg and 500 kg.")
      setSaving(false)
      return
    }

    const tw = Number(profile.target_weight_kg)
    if (isNaN(tw) || tw <= 20 || tw >= 500) {
      setError("Target weight must be between 20 kg and 500 kg.")
      setSaving(false)
      return
    }

    const cal = Number(profile.daily_calorie_target)
    if (isNaN(cal) || cal <= 0 || cal > 10000) {
      setError("Daily calorie target must be between 1 and 10,000 kcal.")
      setSaving(false)
      return
    }

    const prot = Number(profile.daily_protein_target_g)
    if (isNaN(prot) || prot <= 0 || prot > 1000) {
      setError("Daily protein target must be between 1 and 1,000 g.")
      setSaving(false)
      return
    }

    const water = Number(profile.daily_water_target_ml)
    if (isNaN(water) || water <= 0 || water > 20000) {
      setError("Daily water target must be between 1 and 20,000 ml.")
      setSaving(false)
      return
    }

    const trainDays = Number(profile.training_days_per_week)
    if (isNaN(trainDays) || trainDays < 1 || trainDays > 7) {
      setError("Training days per week must be between 1 and 7.")
      setSaving(false)
      return
    }

    let profileSaved = false
    let weightSaved = false
    let weightErrorMsg: string | null = null

    // 1. Save Profile via PUT /api/profile
    try {
      const updatedProfile = await profileApi.updateProfile({
        name: profile.name.trim(),
        date_of_birth: profile.date_of_birth,
        sex: profile.sex,
        height_cm: h,
        target_weight_kg: tw,
        activity_level: profile.activity_level,
        primary_goal: profile.primary_goal,
        training_days_per_week: trainDays,
        workout_preference: profile.workout_preference,
        daily_calorie_target: cal,
        daily_protein_target_g: prot,
        daily_water_target_ml: water,
        display_unit: profile.display_unit,
      })
      setProfile(updatedProfile)
      profileSaved = true
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save profile configuration.")
      setSaving(false)
      return
    }

    // 2. Handle Current Weight (WeightEntry)
    if (profileSaved) {
      try {
        // If current weight changed from initial loaded weight or first time setup
        if (cw !== initialWeight || isFirstTimeSetup) {
          let targetEntryId = existingWeightEntryId

          // If targetEntryId is null, double-check if a weight entry exists for todayDate
          if (targetEntryId == null) {
            try {
              const todayEntries = await weightApi.getWeightEntries(todayDate)
              if (todayEntries && todayEntries.length > 0) {
                targetEntryId = todayEntries[0].id
                setExistingWeightEntryId(targetEntryId)
              }
            } catch {
              // Ignore fetch error, proceed to create if not found
            }
          }

          if (targetEntryId != null) {
            // Update existing entry for today
            await weightApi.updateWeight(targetEntryId, cw, "Logged via Settings")
          } else {
            // Create initial/new entry for today
            const newWeight = await weightApi.logWeight(todayDate, cw, "Logged via Settings")
            setExistingWeightEntryId(newWeight.id)
          }
          setInitialWeight(cw)
        }
        weightSaved = true
      } catch (err: unknown) {
        weightErrorMsg = err instanceof Error ? err.message : "Failed to log current weight."
      }
    }

    setSaving(false)

    if (profileSaved && weightSaved) {
      if (isFirstTimeSetup) {
        // Onboarding setup finished -> redirect to Today
        router.push("/today")
      } else {
        setSuccessMessage("SETTINGS SAVED")
        setTimeout(() => setSuccessMessage(null), 4000)
      }
    } else if (profileSaved && !weightSaved) {
      setError(`Profile settings saved, but current weight update failed: ${weightErrorMsg}`)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <Skeleton className="h-10 w-1/3 rounded-lg" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (error && !profile) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4 max-w-md mx-auto text-center">
        <AlertCircle className="h-10 w-10 text-red-400" />
        <p className="text-red-300 text-sm font-medium">{error}</p>
        <Button onClick={loadData} className="bg-neutral-800 hover:bg-neutral-700 text-white">
          Retry
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-16 px-1 sm:px-0 animate-in fade-in duration-500">
      
      {/* HEADER */}
      <div className="pb-4 border-b border-neutral-800/80">
        {isFirstTimeSetup ? (
          <div>
            <span className="text-xs font-bold text-indigo-400 uppercase tracking-widest block mb-1.5">FITNESS OS</span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">SET UP YOUR PROFILE</h1>
            <p className="text-sm text-neutral-400 mt-1">
              Configure your essential targets to get started in under 2 minutes.
            </p>
          </div>
        ) : (
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">SETTINGS</h1>
            <p className="text-sm text-neutral-400 mt-1">
              Manage personal details, body goals, daily targets & preferences
            </p>
          </div>
        )}
      </div>

      {/* ERROR & SUCCESS MESSAGES */}
      {error && (
        <div className="flex items-center justify-between bg-red-950/50 border border-red-800/80 text-red-300 px-4 py-3.5 rounded-xl text-sm shadow-sm">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-xs text-neutral-400 hover:text-white font-medium ml-3">
            Dismiss
          </button>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-2.5 bg-emerald-950/50 border border-emerald-800/80 text-emerald-300 px-4 py-3.5 rounded-xl text-sm font-medium shadow-sm animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>✓ {successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-8">
        
        {/* SECTION 1: PROFILE */}
        <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl overflow-hidden">
          <CardContent className="p-5 sm:p-8 space-y-6">
            <div className="flex items-center gap-2.5 text-indigo-400 font-bold text-xs uppercase tracking-wider pb-3 border-b border-neutral-800/80">
              <User className="h-4 w-4" />
              <span>PROFILE DETAILS</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Name *</label>
                <Input
                  name="name"
                  placeholder="John Doe"
                  value={profile?.name || ""}
                  onChange={handleProfileChange}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Date of Birth *</label>
                <Input
                  type="date"
                  name="date_of_birth"
                  value={profile?.date_of_birth || ""}
                  onChange={handleProfileChange}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Sex *</label>
                <select
                  name="sex"
                  value={profile?.sex || "male"}
                  onChange={handleProfileChange}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg h-11 px-3.5 text-white text-sm focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 transition-colors"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Height (cm) *</label>
                <Input
                  type="number"
                  step="0.1"
                  min={50}
                  max={300}
                  name="height_cm"
                  placeholder="175"
                  value={profile?.height_cm || ""}
                  onChange={handleProfileChange}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 rounded-lg"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* SECTION 2: BODY & GOALS */}
        <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl overflow-hidden">
          <CardContent className="p-5 sm:p-8 space-y-6">
            <div className="flex items-center gap-2.5 text-emerald-400 font-bold text-xs uppercase tracking-wider pb-3 border-b border-neutral-800/80">
              <Scale className="h-4 w-4" />
              <span>BODY & GOALS</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Current Weight (kg) *</label>
                <Input
                  type="number"
                  step="0.1"
                  min={20}
                  max={500}
                  placeholder="75.0"
                  value={currentWeight}
                  onChange={(e) => {
                    setCurrentWeight(e.target.value === "" ? "" : Number(e.target.value))
                    setSuccessMessage(null)
                    setError(null)
                  }}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm font-semibold text-emerald-300 focus:border-emerald-500/80 focus:ring-1 focus:ring-emerald-500/50 rounded-lg"
                />
                <span className="text-[11px] text-neutral-500 block pt-0.5">Saved to WeightEntry (single source of truth)</span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Target Weight (kg) *</label>
                <Input
                  type="number"
                  step="0.1"
                  min={20}
                  max={500}
                  name="target_weight_kg"
                  placeholder="70.0"
                  value={profile?.target_weight_kg || ""}
                  onChange={handleProfileChange}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Primary Goal *</label>
                <select
                  name="primary_goal"
                  value={profile?.primary_goal || "fat_loss"}
                  onChange={handleProfileChange}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg h-11 px-3.5 text-white text-sm focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 transition-colors"
                >
                  <option value="fat_loss">Fat Loss</option>
                  <option value="muscle_gain">Muscle Gain</option>
                  <option value="body_recomposition">Body Recomposition</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* SECTION 3: DAILY TARGETS */}
        <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl overflow-hidden">
          <CardContent className="p-5 sm:p-8 space-y-6">
            <div className="flex items-center gap-2.5 text-orange-400 font-bold text-xs uppercase tracking-wider pb-3 border-b border-neutral-800/80">
              <Target className="h-4 w-4" />
              <span>DAILY TARGETS</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Daily Calories (kcal) *</label>
                <Input
                  type="number"
                  min={1}
                  max={10000}
                  name="daily_calorie_target"
                  placeholder="2000"
                  value={profile?.daily_calorie_target || ""}
                  onChange={handleProfileChange}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Protein Target (g) *</label>
                <Input
                  type="number"
                  min={1}
                  max={1000}
                  name="daily_protein_target_g"
                  placeholder="150"
                  value={profile?.daily_protein_target_g || ""}
                  onChange={handleProfileChange}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Water Target (ml) *</label>
                <Input
                  type="number"
                  min={1}
                  max={20000}
                  name="daily_water_target_ml"
                  placeholder="2500"
                  value={profile?.daily_water_target_ml || ""}
                  onChange={handleProfileChange}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 rounded-lg"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* SECTION 4: PREFERENCES */}
        <Card className="bg-neutral-900/90 border-neutral-800/90 shadow-lg rounded-2xl overflow-hidden">
          <CardContent className="p-5 sm:p-8 space-y-6">
            <div className="flex items-center gap-2.5 text-teal-400 font-bold text-xs uppercase tracking-wider pb-3 border-b border-neutral-800/80">
              <Sliders className="h-4 w-4" />
              <span>PREFERENCES</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Activity Level</label>
                <select
                  name="activity_level"
                  value={profile?.activity_level || "moderately_active"}
                  onChange={handleProfileChange}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg h-11 px-3.5 text-white text-sm focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 transition-colors"
                >
                  <option value="sedentary">Sedentary</option>
                  <option value="lightly_active">Lightly Active</option>
                  <option value="moderately_active">Moderately Active</option>
                  <option value="very_active">Very Active</option>
                  <option value="extra_active">Extra Active</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Training Days / Week</label>
                <Input
                  type="number"
                  min={1}
                  max={7}
                  name="training_days_per_week"
                  placeholder="5"
                  value={profile?.training_days_per_week || 5}
                  onChange={handleProfileChange}
                  required
                  className="h-11 px-3.5 bg-neutral-950 border-neutral-800 text-white text-sm focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Workout Preference</label>
                <select
                  name="workout_preference"
                  value={profile?.workout_preference || "mixed"}
                  onChange={handleProfileChange}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg h-11 px-3.5 text-white text-sm focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 transition-colors"
                >
                  <option value="bodyweight">Bodyweight</option>
                  <option value="weights">Weights</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 tracking-wide block">Display Unit</label>
                <select
                  name="display_unit"
                  value={profile?.display_unit || "metric"}
                  onChange={handleProfileChange}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg h-11 px-3.5 text-white text-sm focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/50 transition-colors"
                >
                  <option value="metric">Metric (kg, cm)</option>
                  <option value="imperial">Imperial (lbs, in)</option>
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* SUBMIT ACTION */}
        <div className="flex justify-end pt-4 pb-2">
          {isFirstTimeSetup ? (
            <Button
              type="submit"
              disabled={saving}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold h-12 px-8 text-base shadow-xl shadow-indigo-950/60 rounded-xl transition-all"
            >
              {saving ? "SAVING..." : "SAVE & CONTINUE"}
              <ArrowRight className="h-5 w-5 ml-2" />
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={saving}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold h-12 px-8 text-sm shadow-xl shadow-indigo-950/60 rounded-xl transition-all"
            >
              <Save className="h-4 w-4 mr-2" />
              {saving ? "SAVING..." : "SAVE CHANGES"}
            </Button>
          )}
        </div>

      </form>
    </div>
  )
}

