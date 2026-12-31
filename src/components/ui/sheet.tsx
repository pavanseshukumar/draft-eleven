"use client";

import { cn } from "cn";
import { X } from "lucide-react";
import { AlertDialog, Dialog } from "radix-ui";
import { Button } from "./button";
import { useSideColor } from "./side-colors";

const OVERLAY = "fixed inset-0 z-50 bg-ink/35 duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0";

/** Rises from the bottom on phones, and sits in the middle of larger screens. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  side = null,
  keyboard = false,
  clock,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Whose colours to use. Null is nobody's. */
  side?: number | null;
  /** Has a text field: sits at the top on phones so the keyboard does not cover it. */
  keyboard?: boolean;
  /** Time left in the turn, so an open sheet never hides it. */
  clock?: React.ReactNode;
  children: React.ReactNode;
}) {
  const color = useSideColor(side);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay data-side={color} className={OVERLAY} />
        <Dialog.Content
          data-side={color}
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "fixed inset-x-0 z-50 mx-auto flex w-full max-w-xl flex-col overflow-hidden bg-white text-ink duration-200 ease-out outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 sm:top-1/2 sm:bottom-auto sm:max-h-[85dvh] sm:-translate-y-1/2 sm:rounded-[28px]",
            keyboard
              ? "top-0 max-h-dvh rounded-b-[28px] data-open:slide-in-from-top-6"
              : "bottom-0 max-h-[90dvh] rounded-t-[28px] data-open:slide-in-from-bottom-8 data-closed:slide-out-to-bottom-8",
          )}
        >
          <div className="flex shrink-0 items-start justify-between gap-4 px-6 pt-6 pb-4">
            <div className="min-w-0 pt-1">
              <Dialog.Title className="text-xl">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-sm text-quiet">{description}</Dialog.Description>}
            </div>
            <div className="-mr-1 flex shrink-0 items-center gap-2">
              {clock}
              <Dialog.Close asChild>
                <Button variant="soft" size="icon" aria-label="Close"><X /></Button>
              </Dialog.Close>
            </div>
          </div>
          {/* Only this part scrolls, so the scrollbar stays inside the rounded corners. `relative` keeps hidden radio buttons in it: focusing one would otherwise push the title out of view. */}
          <div className={cn("relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin]", keyboard ? "pb-6" : "pb-[max(1.5rem,env(safe-area-inset-bottom))]")}>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Asks before something that cannot be undone. */
export function Confirm({
  trigger,
  title,
  description,
  action,
  cancel = "Cancel",
  onConfirm,
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  action: string;
  cancel?: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={cn(OVERLAY, "z-[60]")} />
        <AlertDialog.Content className="fixed inset-x-4 top-1/2 z-[60] mx-auto max-w-sm -translate-y-1/2 rounded-[28px] bg-white p-6 text-ink duration-200 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95">
          <AlertDialog.Title className="text-xl">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-quiet">{description}</AlertDialog.Description>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <AlertDialog.Cancel asChild><Button variant="soft">{cancel}</Button></AlertDialog.Cancel>
            <AlertDialog.Action asChild><Button variant="danger" onClick={onConfirm}>{action}</Button></AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
