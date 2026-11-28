import { Avatar, type AvatarProps } from "@mantine/core";
import { avatarColor, initials } from "@/lib/format";

export function PersonAvatar({ name, ...props }: { name: string } & AvatarProps) {
  return (
    <Avatar color={avatarColor(name)} radius="xl" variant="light" {...props}>
      {initials(name)}
    </Avatar>
  );
}
