"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "./icons";

const query = "(min-width: 900px)";
const subscribe = (change: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
};
const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);

/** A sheet over the garden on phones; beside it, with the garden still usable, on wide screens. */
/** `peek`: on phones, a half-height sheet, so the flower the camera glides to stays in view above it. */
export function Panel({ title, peek = false, onClose, onBack, children }: { title: string; peek?: boolean; onClose: () => void; onBack?: () => void; children: ReactNode }) {
  const wide = useWide();
  return (
    <Dialog.Root open modal={!wide} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        {!wide && <Dialog.Overlay className={`shade${peek ? " clear" : ""}`} />}
        <Dialog.Content
          className={`panel glass${peek ? " peek" : ""}`}
          aria-describedby={undefined}
          onInteractOutside={(event) => wide && event.preventDefault()}
          onOpenAutoFocus={(event) => {
            // Focus the panel, not its first field, so a phone keyboard waits to be asked.
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
        >
          <div className="panel-bar">
            {onBack && <button type="button" className="icon-btn" style={{ marginLeft: -12 }} onClick={onBack} aria-label="Back"><Icon name="back" /></button>}
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label="Close"><Icon name="close" /></Dialog.Close>
          </div>
          <div className="panel-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
