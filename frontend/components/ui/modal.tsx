import * as React from "react"
import { cn } from "@/lib/utils"
import { X } from "lucide-react"

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export function Modal({ isOpen, onClose, title, children }: ModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200">
      <div
        className={cn(
          "bg-neutral-900 border-neutral-800 border-t sm:border rounded-t-2xl sm:rounded-2xl",
          "w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]",
          "animate-in slide-in-from-bottom-10 sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200"
        )}
      >
        <div className="flex items-center justify-between p-6 pb-4 border-b border-neutral-800/80">
          <h2 className="text-lg font-bold text-white tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            className="p-2 text-neutral-400 hover:text-white rounded-full hover:bg-neutral-800/80 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6 sm:p-7 overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  )
}
