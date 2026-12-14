import { Loader, Text, UnstyledButton } from "@mantine/core";
import { ApiError } from "@staat-app/api-client/http";
import { type Icon, IconDownload, IconFileTypeDocx, IconFileTypeXls, IconPresentation } from "@tabler/icons-react";
import { memo, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import type { FileBlock as FileBlockData } from "@/features/rich-content/blockSchema";
import { downloadBlob } from "@/features/rich-content/download";
import { downloadFile } from "./filesApi";
import classes from "./FileBlock.module.css";

interface OfficeApp {
  /** For the card's colour (FileBlock.module.css). */
  key: "powerpoint" | "excel" | "word";
  app: string;
  kind: string;
  extension: string;
  icon: Icon;
}

const APPS: Record<FileBlockData["mime"], OfficeApp> = {
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": {
    key: "powerpoint",
    app: "PowerPoint",
    kind: "PowerPoint presentation",
    extension: ".pptx",
    icon: IconPresentation,
  },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {
    key: "excel",
    app: "Excel",
    kind: "Excel workbook",
    extension: ".xlsx",
    icon: IconFileTypeXls,
  },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    key: "word",
    app: "Word",
    kind: "Word document",
    extension: ".docx",
    icon: IconFileTypeDocx,
  },
};

/** The name to save it under: the tool's name, with the type's extension if it has none. */
export function downloadName(block: FileBlockData): string {
  const { extension } = APPS[block.mime];
  return block.name.toLowerCase().endsWith(extension) ? block.name : `${block.name}${extension}`;
}

/** "84 KB" */
function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  const kb = bytes / 1024;
  return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

function problem(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "This file has expired or is not yours. Ask the agent to create it again.";
  }
  if (error instanceof ApiError) return `The file could not be downloaded: ${error.message}`;
  return "The file could not be downloaded. Check your connection and try again.";
}

type Status = { state: "idle" } | { state: "downloading" } | { state: "done" } | { state: "failed"; message: string };

/**
 * A file a tool made for the user (a PowerPoint deck). Our API keeps it; a click downloads it
 * with the user's token, and the user opens it in the Office app from the browser's downloads.
 * Office cannot open it from our API directly: it cannot send the user's token.
 */
export const FileBlock = memo(function FileBlock({ block }: { block: FileBlockData }) {
  const { getApiToken } = useAuth();
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const office = APPS[block.mime];
  const busy = status.state === "downloading";
  const meta = [office.kind, block.summary, block.size === undefined ? undefined : fileSize(block.size)].filter(Boolean).join(" · ");

  const download = async () => {
    if (busy) return;
    setStatus({ state: "downloading" });
    try {
      downloadBlob(downloadName(block), await downloadFile(block.id, getApiToken));
      setStatus({ state: "done" });
    } catch (error) {
      setStatus({ state: "failed", message: problem(error) });
    }
  };

  return (
    <UnstyledButton className={classes.card} data-app={office.key} data-busy={busy || undefined} aria-busy={busy}
      aria-label={`Download ${block.name}`} onClick={download}>
      <span className={classes.tile} aria-hidden>
        <office.icon size={24} stroke={1.5} />
      </span>
      <span className={classes.text}>
        <Text component="span" size="sm" fw={600} truncate className={classes.title}>
          {block.name}
        </Text>
        <Text component="span" size="xs" c="dimmed" truncate>
          {meta}
        </Text>
        {status.state === "failed" ? (
          <Text component="span" size="xs" c="red" role="alert">
            {status.message}
          </Text>
        ) : (
          <Text component="span" size="xs" c="dimmed">
            {status.state === "done"
              ? `Downloaded. Open it in ${office.app} from your browser's downloads.`
              : `Opens in ${office.app} from your browser's downloads.`}
          </Text>
        )}
      </span>
      <span className={classes.action}>
        {busy ? <Loader size={14} color="gray" /> : <IconDownload size={16} stroke={1.75} />}
        <span className={classes.actionLabel}>{busy ? "Downloading" : "Download"}</span>
      </span>
    </UnstyledButton>
  );
});
