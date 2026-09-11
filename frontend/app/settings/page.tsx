"use client"

import * as React from "react"
import { ApiError } from "@/lib/api/client"
import { profileApi } from "@/lib/api/profile"
import { Profile } from "@/lib/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"

export default function SettingsPage() {
  const [profile, setProfile] = React.useState<Profile | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [success, setSuccess] = React.useState(false)

  const loadProfile = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await profileApi.getProfile()
      setProfile(data)
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 404) {
        // 404 -> Profile not set up yet; present unconfigured setup state
        setProfile({
          id: 1,
          name: "",
          date_of_birth: "",
          sex: "male",
          height_cm: 175,
          target_weight_kg: 70,
          activity_level: "moderately_active",
          primary_goal: "maintenance",
          training_days_per_week: 3,
          workout_preference: "mixed",
          daily_calorie_target: 2000,
          daily_protein_target_g: 150,
          daily_water_target_ml: 2500,
          display_unit: "metric",
          created_at: "",
          updated_at: "",
        })
      } else if (err instanceof ApiError) {
        if (err.status === 500) {
          setError("Something went wrong while loading your profile.")
        } else {
          setError(err.message || "An unexpected error occurred while loading your profile.")
        }
      } else {
        setError("Unable to connect to Fitness OS. Please try again.")
      }
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadProfile()
  }, [loadProfile])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (!profile) return
    const { name, value, type } = e.target

    setProfile({
      ...profile,
      [name]: type === 'number' ? Number(value) : value
    })
    setSuccess(false)
    setError(null)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    setSaving(true)
    setError(null)
    setSuccess(false)

    try {
      const updated = await profileApi.updateProfile({
        name: profile.name,
        date_of_birth: profile.date_of_birth,
        sex: profile.sex,
        height_cm: Number(profile.height_cm),
        target_weight_kg: Number(profile.target_weight_kg),
        activity_level: profile.activity_level,
        primary_goal: profile.primary_goal,
        training_days_per_week: Number(profile.training_days_per_week),
        workout_preference: profile.workout_preference,
        daily_calorie_target: Number(profile.daily_calorie_target),
        daily_protein_target_g: Number(profile.daily_protein_target_g),
        daily_water_target_ml: Number(profile.daily_water_target_ml),
        display_unit: profile.display_unit,
      })
      setProfile(updated)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save profile.")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/4" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  if (error && !profile) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <p className="text-red-400 text-center max-w-md">{error}</p>
        <Button onClick={loadProfile}>Retry</Button>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>

      <form onSubmit={handleSave}>
        <Card>
          <CardHeader>
            <CardTitle>Profile Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">

            {error && (
              <div className="p-3 bg-red-900/30 border border-red-800 text-red-200 text-sm rounded-md flex justify-between items-center">
                <span>{error}</span>
                <button type="button" onClick={() => setError(null)} className="text-xs text-neutral-400 hover:text-white">Dismiss</button>
              </div>
            )}

            {success && (
              <div className="p-3 bg-green-900/30 border border-green-800 text-green-200 text-sm rounded-md">
                Profile updated successfully.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Name</label>
                <Input name="name" value={profile?.name || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Date of Birth</label>
                <Input type="date" name="date_of_birth" value={profile?.date_of_birth || ""} onChange={handleChange} required />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Sex</label>
                <select
                  name="sex"
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm"
                  value={profile?.sex || "male"}
                  onChange={handleChange}
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Height (cm)</label>
                <Input type="number" step="0.1" name="height_cm" value={profile?.height_cm || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Target Weight (kg)</label>
                <Input type="number" step="0.1" name="target_weight_kg" value={profile?.target_weight_kg || ""} onChange={handleChange} required />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Activity Level</label>
                <select
                  name="activity_level"
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm"
                  value={profile?.activity_level || "moderately_active"}
                  onChange={handleChange}
                >
                  <option value="sedentary">Sedentary</option>
                  <option value="lightly_active">Lightly Active</option>
                  <option value="moderately_active">Moderately Active</option>
                  <option value="very_active">Very Active</option>
                  <option value="extra_active">Extra Active</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Primary Goal</label>
                <select
                  name="primary_goal"
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm"
                  value={profile?.primary_goal || "fat_loss"}
                  onChange={handleChange}
                >
                  <option value="fat_loss">Fat Loss</option>
                  <option value="muscle_gain">Muscle Gain</option>
                  <option value="body_recomposition">Body Recomposition</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Daily Calorie Target</label>
                <Input type="number" name="daily_calorie_target" value={profile?.daily_calorie_target || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Daily Protein Target (g)</label>
                <Input type="number" name="daily_protein_target_g" value={profile?.daily_protein_target_g || ""} onChange={handleChange} required />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Daily Water Target (ml)</label>
                <Input type="number" name="daily_water_target_ml" value={profile?.daily_water_target_ml || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Training Days/Week</label>
                <Input type="number" name="training_days_per_week" value={profile?.training_days_per_week || ""} onChange={handleChange} required />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Workout Preference</label>
                <select
                  name="workout_preference"
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm"
                  value={profile?.workout_preference || "mixed"}
                  onChange={handleChange}
                >
                  <option value="bodyweight">Bodyweight</option>
                  <option value="weights">Weights</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Display Unit</label>
                <select
                  name="display_unit"
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-white text-sm"
                  value={profile?.display_unit || "metric"}
                  onChange={handleChange}
                >
                  <option value="metric">Metric (kg, cm)</option>
                  <option value="imperial">Imperial (lbs, in)</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-neutral-800 flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Profile"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}

