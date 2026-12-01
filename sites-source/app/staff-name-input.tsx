"use client";
import { useEffect, useRef, useState } from "react";

type StaffNameInputProps = {
  value: string;
  history: string[];
  placeholder?: string;
  disabled?: boolean;
  label: string;
  onFocus?: (currentValue: string) => void;
  onChange: (value: string) => void;
  onBlur?: (currentValue: string) => void;
  onSelectHistory?: (value: string) => void;
};

export default function StaffNameInput({
  value,
  history,
  placeholder = "氏名を入力",
  disabled = false,
  label,
  onFocus,
  onChange,
  onBlur,
  onSelectHistory,
}: StaffNameInputProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  return (
    <div className="staff-name-combobox" ref={containerRef}>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={e => onFocus?.(e.currentTarget.value)}
        onChange={e => onChange(e.target.value)}
        onBlur={e => onBlur?.(e.currentTarget.value)}
      />
      <button
        type="button"
        className="staff-name-toggle"
        aria-label={`${label}の過去履歴を表示`}
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onMouseDown={e => e.preventDefault()}
        onClick={() => setOpen(prev => !prev)}
      >
        ▼
      </button>
      {open && !disabled && (
        <div className="staff-name-menu" role="listbox" aria-label={`${label}の過去履歴`}>
          {history.length > 0 ? (
            history.map(name => (
              <button
                key={name}
                type="button"
                role="option"
                className={`staff-name-option ${value.trim() === name ? "selected" : ""}`}
                aria-selected={value.trim() === name}
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  if (onSelectHistory) onSelectHistory(name);
                  else onChange(name);
                  setOpen(false);
                }}
              >
                {name}
              </button>
            ))
          ) : (
            <div className="staff-name-empty">過去の入力履歴はありません</div>
          )}
        </div>
      )}
    </div>
  );
}
