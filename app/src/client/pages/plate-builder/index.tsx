import { Page } from "@client/ui/shell";
import { EmptyState } from "@client/ui/scene";

/** Placeholder while the v2 screen is built. */
export default function Screen() {
  return (
    <Page title="Plate builder" scene="plates">
      <EmptyState art="loading" title="This screen is being rebuilt">
        It will be back in a moment.
      </EmptyState>
    </Page>
  );
}
