'use client';

import { useEffect, useId, useRef, useState } from 'react';

export default function Dropdown({ styles, label, trigger, active, children, align, disabled }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef(null);
  const button = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function close() {
    setOpen(false);
  }

  return (
    <div
      className={styles.dropdown}
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          close();
          button.current?.focus({ preventScroll: true });
        }
      }}
    >
      <button
        type="button"
        ref={button}
        className={styles.trigger}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        disabled={disabled}
        data-active={active}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open && (
        <div id={panelId} className={styles.panel} data-align={align}>
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  );
}
