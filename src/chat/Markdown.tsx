import { Anchor, Code, Typography } from "@mantine/core";
import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Assistant text. Raw HTML in the markdown is not rendered (react-markdown default). */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <Typography fz="sm" style={{ wordBreak: "break-word" }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <Anchor href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </Anchor>
          ),
          code: ({ className, children }) =>
            className ? <Code block>{children}</Code> : <Code>{children}</Code>,
        }}
      >
        {text}
      </ReactMarkdown>
    </Typography>
  );
});
