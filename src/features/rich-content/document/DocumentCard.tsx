import { Badge, Box, Code, Loader, Modal, Text, UnstyledButton } from "@mantine/core";
import { IconBrowser, IconEye, IconLayoutSidebarRightExpand } from "@tabler/icons-react";
import { useContext, useMemo, useState } from "react";
import { DocumentPanel } from "./DocumentPanel";
import { DocumentPreviewContext } from "./documentPreview";
import { documentInfo, draftTitle, isHtmlDocument, mayBeHtmlDocument } from "./htmlDocument";
import classes from "./document.module.css";

/** A ```html fence in an answer: a whole page is a card that opens it; a snippet stays code. */
export function HtmlFence({ body }: { body: string }) {
  return isHtmlDocument(body) ? <DocumentCard source={body} /> : <Code block>{body}</Code>;
}

/**
 * A ```html fence while it streams: a card that says the document is being written, in
 * place of its source scrolling by. A snippet shows as code, as it will once closed. A
 * fence left open when the answer ended (stopped, failed) is an unfinished document.
 */
export function HtmlDraft({ body }: { body: string }) {
  const writing = useContext(DocumentPreviewContext)?.writing ?? false;
  if (!mayBeHtmlDocument(body)) return <Code block>{body}</Code>;
  if (!writing) return isHtmlDocument(body) ? <DocumentCard source={body} unfinished /> : <Code block>{body}</Code>;
  const title = draftTitle(body);
  return (
    <Box className={classes.card} data-writing aria-busy>
      <span className={classes.tile} aria-hidden>
        <Loader size={20} color="gray" />
      </span>
      <span className={classes.text}>
        <Text component="span" size="sm" fw={600} truncate className={classes.title}>
          {title ?? "HTML document"}
        </Text>
        <Text component="span" size="xs" c="dimmed">
          Writing the document…
        </Text>
      </span>
    </Box>
  );
}

function DocumentCard({ source, unfinished = false }: { source: string; unfinished?: boolean }) {
  const preview = useContext(DocumentPreviewContext);
  const info = useMemo(() => documentInfo(source), [source]);
  const [dialog, setDialog] = useState(false);
  const shown = preview?.shown === source;
  const doc = { source, title: info.title };

  return (
    <>
      <UnstyledButton className={classes.card} data-shown={shown || undefined} aria-label={`Open the document ${info.title}`}
        onClick={() => (preview ? preview.open(doc) : setDialog(true))}>
        <span className={classes.tile} aria-hidden>
          <IconBrowser size={24} stroke={1.5} />
        </span>
        <span className={classes.text}>
          <Text component="span" size="sm" fw={600} truncate className={classes.title}>
            {info.title}
          </Text>
          {info.excerpt && (
            <Text component="span" size="xs" c="dimmed" lineClamp={2}>
              {info.excerpt}
            </Text>
          )}
          <span className={classes.meta}>
            <Text component="span" size="xs" c="dimmed">
              HTML document · {info.size}
            </Text>
            {unfinished && (
              <Badge component="span" size="xs" variant="light" radius="sm" color="orange">
                Unfinished
              </Badge>
            )}
          </span>
        </span>
        <span className={classes.action}>
          {shown ? <IconEye size={16} stroke={1.75} /> : <IconLayoutSidebarRightExpand size={16} stroke={1.75} />}
          <span className={classes.actionLabel}>{shown ? "Showing" : "Preview"}</span>
        </span>
      </UnstyledButton>
      {/* No chat around it (a skill's preview): the document opens in a dialog. */}
      {!preview && (
        <Modal opened={dialog} onClose={() => setDialog(false)} size="calc(100vw - 96px)" padding={0} withCloseButton={false} centered>
          <div className={classes.dialog}>
            <DocumentPanel doc={doc} onClose={() => setDialog(false)} />
          </div>
        </Modal>
      )}
    </>
  );
}
