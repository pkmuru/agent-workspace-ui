import { IconBook2, IconInbox, IconMail, IconSend, IconUserSearch } from "@tabler/icons-react";
import { GetEmailResultSchema, RecentEmailsResultSchema, SendEmailResultSchema } from "@/features/tool-ui/email/emailSchema";
import { Inbox, ReadingPane } from "@/features/tool-ui/email/Inbox";
import { SendEmailApproval } from "@/features/tool-ui/email/SendEmailApproval";
import { SentEmail } from "@/features/tool-ui/email/SentEmail";
import { KnowledgeArticles } from "@/features/tool-ui/knowledge/KnowledgeArticles";
import { KnowledgeSearchResultSchema } from "@/features/tool-ui/knowledge/knowledgeSchema";
import { PeoplePicker } from "@/features/tool-ui/people/PeoplePicker";
import type { ToolUi } from "./toolUiTypes";

/**
 * Tool name -> UI. Add an entry to give a tool a custom renderer, a widget for a tool
 * that asks the user (`input`), or a custom approval card. Tools not listed here
 * render as raw JSON.
 */
export const toolRegistry: Record<string, ToolUi> = {
  get_recent_emails: {
    runningLabel: "Checking your inbox",
    label: "Inbox",
    icon: IconInbox,
    renderResult: ({ call }) => {
      const parsed = RecentEmailsResultSchema.safeParse(call.result);
      return parsed.success ? <Inbox {...parsed.data} /> : null;
    },
  },

  get_email: {
    runningLabel: "Opening email",
    label: "Email",
    icon: IconMail,
    renderResult: ({ call }) => {
      const parsed = GetEmailResultSchema.safeParse(call.result);
      return parsed.success ? <ReadingPane mail={parsed.data.email} compact /> : null;
    },
  },

  send_email: {
    runningLabel: "Preparing email",
    label: (call) => (call.status === "complete" ? "Email sent" : "Send email"),
    icon: IconSend,
    renderResult: ({ call }) => {
      const parsed = SendEmailResultSchema.safeParse(call.result);
      return parsed.success ? <SentEmail sent={parsed.data} /> : null;
    },
    renderApproval: (props) => <SendEmailApproval {...props} />,
  },

  select_person: {
    runningLabel: "Looking up people",
    label: "Person",
    icon: IconUserSearch,
    input: { render: (props) => <PeoplePicker {...props} /> },
  },

  search_knowledge_base: {
    runningLabel: "Searching the knowledge base",
    label: "Knowledge base",
    icon: IconBook2,
    renderResult: ({ call }) => {
      const parsed = KnowledgeSearchResultSchema.safeParse(call.result);
      return parsed.success ? <KnowledgeArticles articles={parsed.data.articles} /> : null;
    },
  },
};

