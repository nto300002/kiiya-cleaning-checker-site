"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Clock } from "lucide-react";

type TimeDrumPickerProps = {
  value: string;
  label: string;
  ariaLabel: string;
  disabled?: boolean;
  allowClear?: boolean;
  triggerText?: string;
  triggerClassName?: string;
  showIcon?: boolean;
  onChange: (value: string) => void;
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const ITEM_HEIGHT = 36;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseTimeOrDefault(value: string): { hour: number; minute: number } {
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (m) {
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return { hour: h, minute: min };
  }
  const nowParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date())
    .split(":");
  return {
    hour: Math.min(23, Math.max(0, Number(nowParts[0]) || 10)),
    minute: Math.min(59, Math.max(0, Number(nowParts[1]) || 0)),
  };
}

export default function TimeDrumPicker({
  value,
  label,
  ariaLabel,
  disabled = false,
  allowClear = true,
  triggerText,
  triggerClassName,
  showIcon = true,
  onChange,
}: TimeDrumPickerProps) {
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState(10);
  const [minute, setMinute] = useState(0);
  const hourRef = useRef<HTMLDivElement | null>(null);
  const minuteRef = useRef<HTMLDivElement | null>(null);
  const closedAtRef = useRef(0);

  function openPicker() {
    if (disabled) return;
    if (Date.now() - closedAtRef.current < 250) return;
    const initial = parseTimeOrDefault(value);
    setHour(initial.hour);
    setMinute(initial.minute);
    setOpen(true);
  }

  function closeOnly(e?: React.SyntheticEvent) {
    e?.preventDefault();
    e?.stopPropagation();
    closedAtRef.current = Date.now();
    setOpen(false);
  }

  function confirmAndClose(e?: React.SyntheticEvent) {
    e?.preventDefault();
    e?.stopPropagation();
    closedAtRef.current = Date.now();
    onChange(`${pad2(hour)}:${pad2(minute)}`);
    setOpen(false);
  }

  function clearAndClose(e?: React.SyntheticEvent) {
    e?.preventDefault();
    e?.stopPropagation();
    closedAtRef.current = Date.now();
    onChange("");
    setOpen(false);
  }

  useLayoutEffect(() => {
    if (!open) return;
    if (hourRef.current) hourRef.current.scrollTop = hour * ITEM_HEIGHT;
    if (minuteRef.current) minuteRef.current.scrollTop = minute * ITEM_HEIGHT;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function selectHour(next: number) {
    const clamped = Math.max(0, Math.min(23, next));
    setHour(clamped);
    hourRef.current?.scrollTo({ top: clamped * ITEM_HEIGHT, behavior: "smooth" });
  }

  function selectMinute(next: number) {
    const clamped = Math.max(0, Math.min(59, next));
    setMinute(clamped);
    minuteRef.current?.scrollTo({ top: clamped * ITEM_HEIGHT, behavior: "smooth" });
  }

  return (
    <>
      <button
        type="button"
        className={triggerClassName || `time-drum-trigger ${value ? "filled" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={openPicker}
      >
        <span>{triggerText ?? (value || "--:--")}</span>
        {showIcon && <Clock size={16} aria-hidden="true" className="time-drum-icon" />}
      </button>

      {open && !disabled && typeof document !== "undefined" && createPortal(
        <div
          className="modal-backdrop time-drum-backdrop"
          onClick={e => {
            e.stopPropagation();
            if (e.target === e.currentTarget) {
              confirmAndClose(e);
            }
          }}
        >
          <div
            className="modal time-drum-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${label}を選択`}
            onClick={e => e.stopPropagation()}
          >
            <div className="time-drum-head">
              <strong>{label}を選択</strong>
              <span className="time-drum-preview">{pad2(hour)}:{pad2(minute)}</span>
            </div>

            <div className="time-drum-columns">
              <div className="time-drum-col">
                <span className="time-drum-col-label">時</span>
                <button type="button" className="drum-arrow" aria-label="1時間戻す" disabled={hour <= 0} onClick={() => selectHour(hour - 1)}>▲</button>
                <div
                  className="drum-window time-drum-window"
                  ref={hourRef}
                  role="spinbutton"
                  tabIndex={0}
                  aria-label="時"
                  aria-valuemin={0}
                  aria-valuemax={23}
                  aria-valuenow={hour}
                  aria-valuetext={`${pad2(hour)}時`}
                  onScroll={e => {
                    const n = Math.max(0, Math.min(23, Math.round(e.currentTarget.scrollTop / ITEM_HEIGHT)));
                    if (n !== hour) setHour(n);
                  }}
                  onKeyDown={e => {
                    if (e.key === "ArrowUp") { e.preventDefault(); selectHour(hour - 1); }
                    if (e.key === "ArrowDown") { e.preventDefault(); selectHour(hour + 1); }
                  }}
                >
                  {HOURS.map(h => (
                    <div
                      key={h}
                      className={`drum-option ${h === hour ? "selected" : ""}`}
                      aria-selected={h === hour}
                      onClick={() => selectHour(h)}
                    >
                      {pad2(h)}
                    </div>
                  ))}
                </div>
                <button type="button" className="drum-arrow" aria-label="1時間進める" disabled={hour >= 23} onClick={() => selectHour(hour + 1)}>▼</button>
              </div>

              <div className="time-drum-colon" aria-hidden="true">:</div>

              <div className="time-drum-col">
                <span className="time-drum-col-label">分</span>
                <button type="button" className="drum-arrow" aria-label="1分戻す" disabled={minute <= 0} onClick={() => selectMinute(minute - 1)}>▲</button>
                <div
                  className="drum-window time-drum-window"
                  ref={minuteRef}
                  role="spinbutton"
                  tabIndex={0}
                  aria-label="分"
                  aria-valuemin={0}
                  aria-valuemax={59}
                  aria-valuenow={minute}
                  aria-valuetext={`${pad2(minute)}分`}
                  onScroll={e => {
                    const n = Math.max(0, Math.min(59, Math.round(e.currentTarget.scrollTop / ITEM_HEIGHT)));
                    if (n !== minute) setMinute(n);
                  }}
                  onKeyDown={e => {
                    if (e.key === "ArrowUp") { e.preventDefault(); selectMinute(minute - 1); }
                    if (e.key === "ArrowDown") { e.preventDefault(); selectMinute(minute + 1); }
                  }}
                >
                  {MINUTES.map(m => (
                    <div
                      key={m}
                      className={`drum-option ${m === minute ? "selected" : ""}`}
                      aria-selected={m === minute}
                      onClick={() => selectMinute(m)}
                    >
                      {pad2(m)}
                    </div>
                  ))}
                </div>
                <button type="button" className="drum-arrow" aria-label="1分進める" disabled={minute >= 59} onClick={() => selectMinute(minute + 1)}>▼</button>
              </div>
            </div>

            <div className={`time-drum-actions ${allowClear ? "" : "no-clear"}`}>
              {allowClear && (
                <button
                  type="button"
                  className="button text compact"
                  onClick={clearAndClose}
                >
                  クリア
                </button>
              )}
              <button type="button" className="button secondary compact" onClick={closeOnly}>
                キャンセル
              </button>
              <button
                type="button"
                className="button primary compact"
                onClick={confirmAndClose}
              >
                決定
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
