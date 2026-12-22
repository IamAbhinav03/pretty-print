import { Suspense, lazy, type ReactNode } from "react";
import { Navigate, Outlet, createBrowserRouter } from "react-router";

import { ButtonLink } from "@client/components/button";
import { Loopy } from "@client/components/loopy";
import { Page, type Area } from "@client/components/page";
import { Empty } from "@client/components/paper-card";
import { HOME, useLiveUpdates, useMe } from "@client/lib/data";
import type { Role } from "@shared/api";

function Root() {
  useLiveUpdates();
  return (
    <Suspense>
      <Outlet />
    </Suspense>
  );
}

/** Pages belong to one side. Coming to the other side's page takes you to your own start. */
function For({ role, children }: { role: Role; children: ReactNode }) {
  const { data: me, isError } = useMe();
  if (isError) {
    return (
      <Page area="sky" title="Not answering">
        <Empty picture={<Loopy mood="sad" size={150} />} title="Pretty Print is not answering">
          <p>Give it a moment, then reload the page.</p>
        </Empty>
      </Page>
    );
  }
  if (!me) return null;
  return me.role === role ? children : <Navigate to={HOME[me.role]} replace />;
}

function StillDrawing({ area, title }: { area: Area; title: string }) {
  return (
    <Page area={area} title={title}>
      <Empty picture={<Loopy mood="spinning" size={170} />} title="Still drawing this page">
        <p>{title} is on its way.</p>
      </Empty>
    </Page>
  );
}

function Lost() {
  const { data: me } = useMe();
  return (
    <Page area="sky" title="Not here">
      <Empty picture={<Loopy mood="sad" size={170} watching />} title="There is nothing here">
        <ButtonLink to={HOME[me?.role ?? "user"]} kind="main">
          Go to the start
        </ButtonLink>
      </Empty>
    </Page>
  );
}

/** Every drawn part on one page, while developing. Not in the built site. */
const Kit = import.meta.env.DEV ? lazy(() => import("@client/pages/kit")) : null;

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: "/", element: <For role="user"><StillDrawing area="sky" title="New print" /></For> },
      { path: "/prints", element: <For role="user"><StillDrawing area="sky" title="My prints" /></For> },
      { path: "/queue", element: <For role="admin"><StillDrawing area="sun" title="Queue" /></For> },
      { path: "/plates", element: <For role="admin"><StillDrawing area="gum" title="Plates" /></For> },
      { path: "/plates/new", element: <For role="admin"><StillDrawing area="gum" title="Make a plate" /></For> },
      { path: "/plates/:id", element: <For role="admin"><StillDrawing area="gum" title="Plate" /></For> },
      { path: "/printers", element: <For role="admin"><StillDrawing area="mint" title="Printers" /></For> },
      ...(Kit ? [{ path: "/kit", element: <Kit /> }] : []),
      { path: "*", element: <Lost /> },
    ],
  },
]);
