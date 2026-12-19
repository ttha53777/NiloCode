import { workspaceAreaProps } from "../lib/workspaceFocus";
import { T, useGT } from "gt-react";
import { MessageSquareDashedIcon, PlusIcon } from "lucide-react";

import { openCommandPalette } from "../commandPaletteBus";
import { isElectron } from "../env";
import { useScratchProject } from "../hooks/useScratchProject";
import { usePrimaryEnvironmentId } from "../state/environments";
import { Button } from "./ui/button";
import { NiloLandscape } from "./NiloLandscape";
import { SidebarInset } from "./ui/sidebar";
import { WorkspacePageHeader } from "./WorkspacePageHeader";

export function NoProjectsHero() {
  const gt = useGT();
  const contentArea = workspaceAreaProps("home", 1, gt`Home`);
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const { scratchEnvironmentId, startScratchThread } = useScratchProject();
  const scratchTargetEnvironmentId = scratchEnvironmentId(primaryEnvironmentId);

  return (
    <SidebarInset
      {...contentArea}
      role="main"
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        {/* The desktop window only moves where CSS opts in, so keep a titlebar strip. */}
        {isElectron ? <WorkspacePageHeader electron /> : null}
        <div className="scrollbar-gutter-both flex flex-1 flex-col items-center justify-center-safe overflow-y-auto px-6 pt-5 pb-15 text-center">
          <NiloLandscape className="mb-4 [@media(max-height:34rem)]:hidden" />
          <h1 className="text-balance text-hero font-display tracking-display text-foreground">
            <T>
              What should we <em className="nilo-accent">work on?</em>
            </T>
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            {scratchTargetEnvironmentId === null
              ? gt`Add a project to start your first thread.`
              : gt`Add a project, or start without one.`}
          </p>
          <div className="mt-7.5 flex flex-wrap justify-center gap-3">
            <Button size="lg" onClick={() => openCommandPalette({ open: "add-project" })}>
              <PlusIcon className="size-4" />
              <T>Add project</T>
            </Button>
            {scratchTargetEnvironmentId === null ? null : (
              <Button
                size="lg"
                variant="outline"
                onClick={() => void startScratchThread(scratchTargetEnvironmentId)}
              >
                <MessageSquareDashedIcon className="size-4" />
                <T>Start without a project</T>
              </Button>
            )}
          </div>
        </div>
      </div>
    </SidebarInset>
  );
}
