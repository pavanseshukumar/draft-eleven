"use client";

import { cn } from "cn";
import { X } from "lucide-react";
import { AlertDialog, Dialog } from "radix-ui";
import { Button } from "./button";

const OVERLAY = "fixed inset-0 z-50 bg-ink/35 duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0";

/** Rises from the bottom on phones, and sits in the middle of larger screens. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  side = 0,
  keyboard = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Whose colours to use. */
  side?: number;
  /** Has a text field: sits at the top on phones so the keyboard does not cover it. */
  keyboard?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay data-side={side} className={OVERLAY} />
        <Dialog.Content
          data-side={side}
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "fixed inset-x-0 z-50 mx-auto w-full max-w-xl overflow-y-auto overscroll-contain bg-white px-6 pt-6 text-ink duration-200 ease-out outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 sm:top-1/2 sm:bottom-auto sm:max-h-[85dvh] sm:-translate-y-1/2 sm:rounded-[28px]",
            keyboard
              ? "top-0 max-h-dvh rounded-b-[28px] pb-6 data-open:slide-in-from-top-6"
              : "bottom-0 max-h-[90dvh] rounded-t-[28px] pb-[max(1.5rem,env(safe-area-inset-bottom))] data-open:slide-in-from-bottom-8 data-closed:slide-out-to-bottom-8",
          )}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0 pt-1">
              <Dialog.Title className="text-xl">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-sm text-quiet">{description}</Dialog.Description>}
            </div>
            <Dialog.Close asChild>
              <Button variant="soft" size="icon" className="-mr-1" aria-label="Close"><X /></Button>
            </Dialog.Close>
          </div>
          {children}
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
