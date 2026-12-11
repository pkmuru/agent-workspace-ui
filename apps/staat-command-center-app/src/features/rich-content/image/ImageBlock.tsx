import { Image, Modal, Text, UnstyledButton } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { memo, useMemo, useState } from "react";
import { BlockAction, BlockFrame } from "@/features/rich-content/BlockFrame";
import type { ImageBlock as ImageBlockData } from "@/features/rich-content/blockSchema";
import { downloadUrl } from "@/features/rich-content/download";
import { fileBaseName } from "@/features/rich-content/table/csv";

/** About 5 MB of image, as base64 text. */
const MAX_BASE64_CHARS = 7_000_000;
const BASE64 = /^[A-Za-z0-9+/\s]+={0,2}\s*$/;

/** The image as a `data:` URL, or null when it is too large or not base64. */
export function imageUrl(block: ImageBlockData): string | null {
  if (block.data.length > MAX_BASE64_CHARS || !BASE64.test(block.data)) return null;
  return `data:${block.mime};base64,${block.data.replace(/\s+/g, "")}`;
}

/**
 * An image a tool made (a plot, a scan). Only image data shows: an image at a URL is
 * never loaded, because a URL from a model or a tool can carry conversation data out.
 */
export const ImageBlock = memo(function ImageBlock({ block }: { block: ImageBlockData }) {
  const [opened, setOpened] = useState(false);
  const url = useMemo(() => imageUrl(block), [block]);
  const alt = block.alt ?? block.title ?? "Image";

  if (!url) {
    return (
      <BlockFrame title={block.title}>
        <Text size="sm" c="dimmed">
          This image cannot be shown: it is larger than 5 MB or not valid image data.
        </Text>
      </BlockFrame>
    );
  }

  const extension = block.mime.split("/")[1].replace("jpeg", "jpg");
  return (
    <BlockFrame
      title={block.title}
      actions={<BlockAction label="Download image" icon={IconDownload} onClick={() => downloadUrl(`${fileBaseName(block.title, "image")}.${extension}`, url)} />}
    >
      <UnstyledButton onClick={() => setOpened(true)} aria-label={`Open full size: ${alt}`} style={{ display: "block", cursor: "zoom-in" }}>
        <Image src={url} alt={alt} mah={420} w="auto" maw="100%" fit="contain" radius="sm" />
      </UnstyledButton>
      <Modal opened={opened} onClose={() => setOpened(false)} title={block.title ?? alt} size="auto" centered>
        <Image src={url} alt={alt} w="auto" maw="100%" fit="contain" />
      </Modal>
    </BlockFrame>
  );
});
