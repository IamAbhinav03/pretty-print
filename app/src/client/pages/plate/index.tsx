import { Link, useNavigate, useParams } from "react-router";

import { ButtonLink } from "@client/components/button";
import { Doodle } from "@client/components/doodles";
import { Loopy } from "@client/components/loopy";
import { Mark, Page } from "@client/components/page";
import { Empty, PaperCard } from "@client/components/paper-card";
import { Sketch } from "@client/components/sketch";
import { PlateSticker } from "@client/components/status-sticker";
import { useNotes } from "@client/components/toast";
import { RequestError, usePlate, usePlateStatus } from "@client/lib/data";
import { panelFor } from "@client/lib/panel";
import type { PlateDetail } from "@shared/api";
import { relativeTime } from "@shared/format";
import type { SettablePlateStatus } from "@shared/status";

import { saidOf } from "../plates/plate-card";
import { Facts } from "./facts";
import { NextStep } from "./next-step";
import { Prints } from "./prints";
import { PlateStage } from "./stage";

/** One plate: what is on it, where it is up to, and the next thing to do. */
export default function PlatePage() {
  const { id } = useParams();
  const { data: plate, error } = usePlate(Number(id));

  if (!plate) {
    const gone = error instanceof RequestError && error.status === 404;
    return (
      <Page area="plates" title="Plate">
        {error && (
          <Empty picture={<Loopy mood="sad" size={160} />} title={gone ? "There is no such plate" : "Could not get this plate"}>
            {!gone && <p>{error.message}</p>}
            <ButtonLink to="/plates" kind="main">
              See all plates
            </ButtonLink>
          </Empty>
        )}
      </Page>
    );
  }
  return <Plate plate={plate} />;
}

function Plate({ plate }: { plate: PlateDetail }) {
  const go = useNavigate();
  const { say, oops } = useNotes();
  const change = usePlateStatus();
  const pieces = plate.items.reduce((n, i) => n + i.copies, 0);

  const setStatus = (status: SettablePlateStatus) =>
    void change.mutateAsync({ id: plate.id, status }).then(() => {
      say(saidOf(plate, status));
      if (status === "cancelled") void go("/plates");
    }, oops);

  return (
    <Page
      area="plates"
      title={plate.ref}
      heading={
        <span className="flex items-center gap-4">
          <Sketch as={Link} to="/plates" radius={9} shadow={4} aria-label="All plates" title="All plates" className="lift grid size-[48px] flex-none place-items-center text-ink">
            <Doodle name="back" size={26} weight={2.8} />
          </Sketch>
          <Mark>{plate.ref}</Mark>
        </span>
      }
      lead={`${pieces} ${pieces === 1 ? "piece" : "pieces"} on it, laid out ${relativeTime(plate.createdAt)}.`}
    >
      <div className="grid gap-x-8 gap-y-11 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-y-10">
        <Sketch seed={`stage-${plate.id}`} radius={16} shadow={6} fill={panelFor(plate.colourHex)} className="h-[clamp(290px,72vw,520px)] lg:h-full lg:max-h-[660px] lg:min-h-[500px]">
          <div className="absolute inset-2">
            <PlateStage plate={plate} />
          </div>
          <div className="absolute -bottom-[20px] left-6 z-10 -rotate-2">
            <PlateSticker status={plate.status} seed={plate.ref} canBeReady={plate.hasFile} busy={change.isPending} onChange={setStatus} />
          </div>
        </Sketch>
        <PaperCard seed={`plate-side-${plate.id}`} straight className="flex flex-col gap-6 sm:!px-8 sm:!pb-8 sm:!pt-7">
          <NextStep plate={plate} />
          <section aria-labelledby="on-it" className="border-0 border-t-2 border-dashed border-ink/20 pt-5">
            <h2 id="on-it" className="text-[1.7rem]">
              On this plate
            </h2>
            <Prints items={plate.items} />
          </section>
          {plate.notes && <p className="whitespace-pre-wrap break-words">{plate.notes}</p>}
        </PaperCard>
        <div className="lg:col-span-2">
          <Facts plate={plate} />
        </div>
      </div>
    </Page>
  );
}
