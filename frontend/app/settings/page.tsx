"use client"

import * as React from "react"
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
    try {
      const data = await profileApi.getProfile()
      setProfile(data)
    } catch {
      setError("Failed to load profile. Ensure the backend is running and the database is migrated.")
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
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    setSaving(true)
    setError(null)
    setSuccess(false)

    try {
      const updated = await profileApi.updateProfile(profile)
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
              <div className="p-3 bg-red-900/30 border border-red-800 text-red-200 text-sm rounded-md">
                {error}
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
                <Input type="date" name="dob" value={profile?.dob || ""} onChange={handleChange} required />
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
