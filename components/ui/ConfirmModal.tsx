import React, { useEffect } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
  isBusy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  isBusy = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy) onCancel();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, isBusy, onCancel]);

  if (!isOpen) return null;

  const confirmClass =
    tone === "danger"
      ? "bg-[#DE350B] hover:bg-[#BF2600] text-white"
      : tone === "warning"
      ? "bg-[#D97706] hover:bg-[#B45309] text-white"
      : "bg-[#0052CC] hover:bg-[#0043A8] text-white";

  const iconClass =
    tone === "danger"
      ? "text-[#DE350B] bg-[#FFEBE6] dark:bg-red-950/40 dark:text-red-400"
      : tone === "warning"
      ? "text-[#D97706] bg-[#FFFAE6] dark:bg-amber-950/40 dark:text-amber-400"
      : "text-[#0052CC] bg-[#DEEBFF] dark:bg-blue-950/40 dark:text-[#4C9AFF]";

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="bg-white dark:bg-[#161C26] border border-[#DFE3E8] dark:border-[#242E40] rounded shadow-xl max-w-md w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EBECF0] dark:border-[#242E40] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`p-1.5 rounded shrink-0 ${iconClass}`}>
              <AlertTriangle size={16} />
            </span>
            <h3
              id="confirm-modal-title"
              className="text-[15px] font-semibold text-[#172B4D] dark:text-[#E6EDF5] truncate"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="Close confirmation dialog"
            className="p-1 rounded text-[#6B778C] hover:text-[#172B4D] dark:hover:text-white hover:bg-[#F4F5F7] dark:hover:bg-[#1D2534] transition-colors disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 text-[13px] text-[#42526E] dark:text-[#CBD5E1] leading-relaxed">
          {message}
        </div>

        <div className="px-5 py-3.5 bg-[#F9FAFB] dark:bg-[#1B2230] border-t border-[#EBECF0] dark:border-[#242E40] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="px-3.5 py-1.5 rounded border border-[#C1C7D0] dark:border-[#2E3A4D] bg-white dark:bg-[#0F141C] text-[13px] font-medium text-[#172B4D] dark:text-[#E6EDF5] hover:bg-[#F4F5F7] dark:hover:bg-[#1D2534] transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className={`px-3.5 py-1.5 rounded text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${confirmClass}`}
          >
            {isBusy && <Loader2 size={14} className="animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmModal;
