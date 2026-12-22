import { useCallback, useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "@client/ui/button";
import { Dialog } from "@client/ui/overlay";
import type { Thumbable } from "@client/ui/part-thumb";
import { filamentKey } from "@shared/progress";

import { thumbOf, useDrawPart } from "../all-prints/thumbs";
import { JobSearch, useJobOffers } from "../plate-builder/job-search";
import type { PartOffer } from "../plate-builder/offers";

/**
 * Start a plate from the Plates page: find prints, tick their parts, and go
 * to the plate builder with them, one tab per filament. Parts with copies
 * waiting bring all of them; any other part goes on as one extra copy.
 */
export function NewPlateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="New plate" wide>
      <p className="mb-4 text-[0.92rem] text-quiet">Tick the parts to print. Each filament gets its own plate, and a part with nothing waiting goes on as one extra copy.</p>
      <Choose onClose={onClose} />
    </Dialog>
  );
}

function Choose({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const { offers, query, more } = useJobOffers({ q });
  const [picked, setPicked] = useState<ReadonlyMap<string, PartOffer>>(new Map());

  const drawPart = useDrawPart();
  const draw = useCallback(
    (thumb: Thumbable) => {
      const part = offers.flatMap((j) => j.parts).find((o) => o.part.id === thumb.id)?.part;
      if (part) drawPart(part);
    },
    [offers, drawPart],
  );

  const pick = (parts: PartOffer[], on: boolean) =>
    setPicked((before) => {
      const next = new Map(before);
      for (const offer of parts) {
        if (on) next.set(offer.part.id, offer);
        else next.delete(offer.part.id);
      }
      return next;
    });

  const list = [...picked.values()];
  const plates = new Set(list.map((o) => filamentKey(o.part))).size;
  const extras = list.filter((o) => o.free.length === 0).length;

  return (
    <>
      <JobSearch
        q={q}
        onQ={setQ}
        query={query}
        offers={offers}
        more={more}
        empty={{ title: "Nothing to print", text: "Approved prints show up here, and finished ones to print again." }}
        picked={(id) => picked.has(id)}
        onPick={pick}
        trail={(offer) => <span className="tnum">{offer.standing}</span>}
        filaments
        thumbOf={thumbOf}
        draw={draw}
      />
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
        <span className="mr-auto text-[0.88rem] text-quiet">
          {list.length
            ? `${list.length} ${list.length === 1 ? "part" : "parts"}${extras ? `, ${extras === list.length ? (extras === 1 ? "as an extra copy" : "each as an extra copy") : `${extras} as extra copies`}` : ""}`
            : "Tick the parts to print"}
        </span>
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="main" icon="plate" disabled={!list.length} onClick={() => navigate(`/plates/new?parts=${list.map((o) => o.part.code).join(",")}`)}>
          {plates > 1 ? `Make ${plates} plates` : "Make the plate"}
        </Button>
      </div>
    </>
  );
}
