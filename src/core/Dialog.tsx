import { useEffect, useRef, type ReactNode } from "react";

/** A sheet over the page; the back button, Escape or a tap beside it closes it. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()} aria-label={title}>
      <div className="sheet">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
