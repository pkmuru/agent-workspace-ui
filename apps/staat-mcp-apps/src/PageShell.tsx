import { MantineProvider } from "@mantine/core";
import { theme } from "@staat-app/brand/theme";
import type { ReactNode } from "react";

/** The UBS look around a page, in the host's colour scheme (the browser's when there is none). */
export function PageShell({ colorScheme, children }: { colorScheme?: "light" | "dark"; children: ReactNode }) {
  return (
    <MantineProvider theme={theme} defaultColorScheme="auto" forceColorScheme={colorScheme}>
      {children}
    </MantineProvider>
  );
}
