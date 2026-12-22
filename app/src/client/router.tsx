import { Suspense, lazy, type ReactNode } from "react";
import { Navigate, Outlet, createBrowserRouter } from "react-router";

import { ButtonLink } from "@client/components/button";
import { Loopy } from "@client/components/loopy";
import { Page } from "@client/components/page";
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
      <Page area="member" title="Not answering">
        <Empty picture={<Loopy mood="sad" size={150} />} title="Pretty Print is not answering">
          <p>Give it a moment, then reload the page.</p>
        </Empty>
      </Page>
    );
  }
  if (!me) return null;
  return me.role === role ? children : <Navigate to={HOME[me.role]} replace />;
}

function Lost() {
  const { data: me } = useMe();
  return (
    <Page area="member" title="Not here">
      <Empty picture={<Loopy mood="sad" size={170} watching />} title="There is nothing here">
        <ButtonLink to={HOME[me?.role ?? "user"]} kind="main">
          Go to the start
        </ButtonLink>
      </Empty>
    </Page>
  );
}

const NewPrint = lazy(() => import("@client/pages/new-print"));
const MyPrints = lazy(() => import("@client/pages/my-prints"));
const Queue = lazy(() => import("@client/pages/queue"));
const Plates = lazy(() => import("@client/pages/plates"));
const PlatePage = lazy(() => import("@client/pages/plate"));
const MakePlate = lazy(() => import("@client/pages/make-plate"));
const Printers = lazy(() => import("@client/pages/printers"));

/** Every drawn part on one page, while developing. Not in the built site. */
const Kit = import.meta.env.DEV ? lazy(() => import("@client/pages/kit")) : null;

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: "/", element: <For role="user"><NewPrint /></For> },
      { path: "/prints", element: <For role="user"><MyPrints /></For> },
      { path: "/queue", element: <For role="admin"><Queue /></For> },
      { path: "/plates", element: <For role="admin"><Plates /></For> },
      { path: "/plates/new", element: <For role="admin"><MakePlate /></For> },
      { path: "/plates/:id", element: <For role="admin"><PlatePage /></For> },
      { path: "/printers", element: <For role="admin"><Printers /></For> },
      ...(Kit ? [{ path: "/kit", element: <Kit /> }] : []),
      { path: "*", element: <Lost /> },
    ],
  },
]);
