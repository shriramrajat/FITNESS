"use client"
import * as React from "react"
import { Modal } from "../ui/modal"
import { Input } from "../ui/input"
import { Button } from "../ui/button"
import { todayApi } from "@/lib/api/today"
import { DailyCheckInRequest } from "@/lib/types"
import { ApiError } from "@/lib/api/client"

interface CheckinModalProps {
  isOpen: boolean;
  onClose: () => void;
  date: string;
  onSuccess: () => void;
}

type NumericField = keyof Omit<DailyCheckInRequest, 'recovery_notes' | 'activity_source'>;

export function CheckinModal({ isOpen, onClose, date, onSuccess }: CheckinModalProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [formData, setFormData] = React.useState<DailyCheckInRequest>({});

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name as NumericField]: value === "" ? undefined : Number(value)
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      // Clean undefined and NaN values
      const payload: DailyCheckInRequest = {};
      (Object.entries(formData) as [keyof DailyCheckInRequest, number | string | undefined][]).forEach(
        ([k, v]) => {
          if (v !== undefined && typeof v === 'number' && !isNaN(v)) {
            (payload as Record<string, number>)[k as string] = v;
          }
        }
      );

      if (Object.keys(payload).length === 0) {
        throw new Error("No data entered.");
      }

      await todayApi.checkIn(date, payload);
      onSuccess();
      onClose();
      setFormData({});
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to submit check-in");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Daily Check-in: ${date}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-900/30 border border-red-800 text-red-200 text-sm rounded-md">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-neutral-400 font-medium">Weight (kg)</label>
            <Input
              type="number"
              step="0.1"
              name="weight_kg"
              inputMode="decimal"
              value={formData.weight_kg ?? ""}
              onChange={handleChange}
              placeholder="e.g. 75.5"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400 font-medium">Water (ml)</label>
            <Input
              type="number"
              name="water_amount_ml"
              inputMode="numeric"
              value={formData.water_amount_ml ?? ""}
              onChange={handleChange}
              placeholder="+ml"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-neutral-800">
          <h3 className="text-sm font-medium mb-3">Recovery</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400 font-medium">Sleep (min)</label>
              <Input type="number" name="sleep_duration_minutes" value={formData.sleep_duration_minutes ?? ""} onChange={handleChange} placeholder="e.g. 480" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400 font-medium">Quality (1-5)</label>
              <Input type="number" name="sleep_quality" min="1" max="5" value={formData.sleep_quality ?? ""} onChange={handleChange} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400 font-medium">Energy (1-10)</label>
              <Input type="number" name="energy_score" min="1" max="10" value={formData.energy_score ?? ""} onChange={handleChange} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400 font-medium">Soreness (1-10)</label>
              <Input type="number" name="soreness_score" min="1" max="10" value={formData.soreness_score ?? ""} onChange={handleChange} />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-neutral-800">
          <h3 className="text-sm font-medium mb-3">Activity</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400 font-medium">Steps</label>
              <Input type="number" name="steps" value={formData.steps ?? ""} onChange={handleChange} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400 font-medium">Active (min)</label>
              <Input type="number" name="active_minutes" value={formData.active_minutes ?? ""} onChange={handleChange} />
            </div>
          </div>
        </div>

        <div className="pt-6 flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? "Saving..." : "Log Check-in"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
