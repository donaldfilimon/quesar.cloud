import { Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Item, ItemActions } from "@/components/ui/item";

/** One saved thing in a side list: its title opens it, and its actions sit beside it. */
export function RecordRow({
  title,
  detail,
  current,
  disabled,
  onOpen,
  children,
}: {
  title: string;
  detail: ReactNode;
  current: boolean;
  disabled: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <Item
      role="listitem"
      size="xs"
      variant={current ? "muted" : "default"}
      className="flex-nowrap gap-0 p-0 pr-1 hover:bg-muted"
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
        aria-current={current ? "true" : undefined}
        disabled={disabled}
        onClick={onOpen}
      >
        <span className="truncate text-sm font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </button>
      <ItemActions className="gap-0">{children}</ItemActions>
    </Item>
  );
}

export function DeleteRecord({
  label,
  disabled,
  title,
  description,
  onDelete,
}: {
  label: string;
  disabled: boolean;
  title: string;
  description: ReactNode;
  onDelete: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} disabled={disabled}>
          <Trash2Icon aria-hidden />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onDelete}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
