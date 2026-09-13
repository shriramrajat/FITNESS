"use client"

import * as React from "react"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { workoutApi, WorkoutTemplate } from "@/lib/api/workout"
import { Flame, Sparkles, Clock, Repeat, Info } from "lucide-react"

interface TemplateDetailModalProps {
  isOpen: boolean
  onClose: () => void
  templateId: number | null
}

export function TemplateDetailModal({
  isOpen,
  onClose,
  templateId,
}: TemplateDetailModalProps) {
  const [template, setTemplate] = React.useState<WorkoutTemplate | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!isOpen || !templateId) return
    let isMounted = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    setError(null)

    workoutApi
      .getTemplate(templateId)
      .then((data) => {
        if (isMounted) {
          setTemplate(data)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err instanceof Error ? err.message : "Failed to load template details.")
          setLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, templateId])

  if (!isOpen) return null

  const isWarmup = template?.template_type === "warmup"

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={template ? template.name : "Template Details"}
    >
      <div className="space-y-4">
        {loading && (
          <div className="py-8 text-center text-xs text-neutral-400">
            Loading template details...
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-950/50 border border-red-800 text-red-300 text-xs rounded-md">
            {error}
          </div>
        )}

        {!loading && template && (
          <>
            {template.description && (
              <p className="text-xs text-neutral-400 bg-neutral-900/60 p-3 rounded-lg border border-neutral-800">
                {template.description}
              </p>
            )}

            {!template.items || template.items.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-neutral-800 rounded-lg">
                No items in this template.
              </div>
            ) : (
              <div className="space-y-2.5">
                {template.items.map((item, idx) => {
                  const exName = item.exercise?.name || `Exercise #${item.exercise_id}`
                  return (
                    <div
                      key={item.id}
                      className="flex items-start gap-3 p-3 bg-neutral-900 border border-neutral-800/80 rounded-lg text-xs"
                    >
                      <div className="flex items-center justify-center h-6 w-6 rounded-full bg-neutral-800 text-neutral-300 font-mono text-[11px] font-bold shrink-0 mt-0.5">
                        {idx + 1}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="font-semibold text-white truncate">{exName}</div>

                        <div className="flex flex-wrap items-center gap-2 text-neutral-300 text-[11px]">
                          {item.sets && item.sets > 1 && (
                            <span className="bg-neutral-800 px-2 py-0.5 rounded text-neutral-300">
                              {item.sets} sets
                            </span>
                          )}

                          {item.duration_seconds ? (
                            <span className="inline-flex items-center gap-1 bg-amber-950/40 text-amber-300 border border-amber-800/50 px-2 py-0.5 rounded font-mono font-medium">
                              <Clock className="h-3 w-3" /> {item.duration_seconds} sec
                            </span>
                          ) : item.reps ? (
                            <span className="inline-flex items-center gap-1 bg-emerald-950/40 text-emerald-300 border border-emerald-800/50 px-2 py-0.5 rounded font-mono font-medium">
                              <Repeat className="h-3 w-3" /> {item.reps} reps
                            </span>
                          ) : null}

                          {item.instruction && (
                            <span className="inline-flex items-center gap-1 text-neutral-400 bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800 italic">
                              <Info className="h-3 w-3 text-neutral-500 shrink-0" /> {item.instruction}
                            </span>
                          )}
                        </div>

                        {item.notes && (
                          <div className="text-[11px] text-neutral-500 italic pt-0.5">
                            {item.notes}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <Button size="sm" variant="ghost" onClick={onClose} className="text-xs">
                Close
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
