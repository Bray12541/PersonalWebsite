import { ThemeText } from "@/components/public/ThemeText";
import { TerminalPage } from "@/components/public/TerminalPage";
import { readControlSettings } from "@/lib/control";

/**
 * Shown instead of the public pages while maintenance mode is on (switched in
 * Personal Control). The admin is unaffected.
 */
export function MaintenancePage() {
  const message =
    readControlSettings().maintenanceMessage.trim() ||
    "Doing some work on the site. Back in a bit.";

  return (
    <TerminalPage>
      <p className="term-prompt">
        <ThemeText hacker="personal@localhost:~$ ./status" bunny="🐾 the burrow" />
      </p>
      <h1 className="terminal-title mt-4 text-[30px] font-bold leading-tight sm:text-[38px]">
        <ThemeText hacker="under_maintenance" bunny="🛠️ Tidying up the burrow" />
        <span aria-hidden="true" className="terminal-caret ml-2" />
      </h1>
      <p className="mt-4 whitespace-pre-line break-words text-[12px] leading-[1.9] text-[color:var(--term-body)]">
        {message}
      </p>
    </TerminalPage>
  );
}

/** True while maintenance mode is on. */
export function maintenanceOn() {
  return readControlSettings().maintenance;
}
