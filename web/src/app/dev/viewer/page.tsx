import type { Metadata } from "next";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { ViewerDev } from "./viewer-dev";

export const metadata: Metadata = { title: "Viewer bench" };

export default function ViewerDevPage() {
  return (
    <Page>
      <PageHeader
        kicker="Dev bench"
        title="The viewers"
        lead="ModelPreview for the order form, and PlateViewer with OrientPanel and PaintPanel for the admin's plate. Sample models live in /public/dev-models."
      />
      <ViewerDev />
    </Page>
  );
}
