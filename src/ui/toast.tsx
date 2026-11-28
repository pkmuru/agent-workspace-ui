import { Notification, Portal, Stack } from "@mantine/core";
import { IconAlertCircle, IconCheck, IconInfoCircle } from "@tabler/icons-react";
import { type ReactNode, useSyncExternalStore } from "react";

/*
 * Short confirmations in the corner ("Draft saved", "Published"), built on Mantine's
 * Notification so no extra package is needed. Errors that need reading stay next to what
 * failed; a toast only repeats them.
 */

export interface Toast {
  id: number;
  kind: "success" | "error" | "info";
  title: string;
  message?: ReactNode;
}

let toasts: Toast[] = [];
let nextId = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

function show(kind: Toast["kind"], title: string, message?: ReactNode, ms = kind === "error" ? 8000 : 3500) {
  const id = ++nextId;
  toasts = [...toasts.slice(-3), { id, kind, title, message }];
  emit();
  window.setTimeout(() => dismiss(id), ms);
}

export const toast = {
  success: (title: string, message?: ReactNode) => show("success", title, message),
  error: (title: string, message?: ReactNode) => show("error", title, message),
  info: (title: string, message?: ReactNode) => show("info", title, message),
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const ICON = { success: <IconCheck size={18} />, error: <IconAlertCircle size={18} />, info: <IconInfoCircle size={18} /> };
const COLOR = { success: "teal", error: "red", info: "gray" } as const;

/** Render once, near the root. */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => toasts);
  if (list.length === 0) return null;
  return (
    <Portal>
      <Stack gap="xs" pos="fixed" bottom={16} right={16} w={360} maw="calc(100vw - 32px)" style={{ zIndex: 400 }} role="status" aria-live="polite">
        {list.map((t) => (
          <Notification key={t.id} icon={ICON[t.kind]} color={COLOR[t.kind]} title={t.title} onClose={() => dismiss(t.id)} withBorder closeButtonProps={{ "aria-label": "Dismiss" }}>
            {t.message}
          </Notification>
        ))}
      </Stack>
    </Portal>
  );
}
