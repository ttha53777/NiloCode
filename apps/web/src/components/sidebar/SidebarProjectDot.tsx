import { deriveProjectIdentity } from "~/projectIdentity";
import { groupIconColor, PROJECT_ICON_COLORS } from "~/projectIconColors";
import { cn } from "~/lib/utils";
import type { ProjectFaviconProject } from "../ProjectFavicon";

export function SidebarProjectDot({
  project,
  chip,
}: {
  project: Pick<ProjectFaviconProject, "projectIcon" | "title">;
  chip?: boolean;
}) {
  const color =
    groupIconColor(project.projectIcon ?? undefined) ?? deriveProjectIdentity(project.title).color;
  return (
    <span
      aria-hidden
      className={cn(
        "shrink-0 rounded-xs",
        chip ? "size-1.75" : "size-1.5",
        PROJECT_ICON_COLORS.find((entry) => entry.value === color)?.swatchClassName,
      )}
    />
  );
}
