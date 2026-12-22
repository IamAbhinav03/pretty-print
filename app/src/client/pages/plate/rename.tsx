import { useState } from "react";

import { useRenamePlate } from "@client/lib/api";
import { Button, IconButton } from "@client/ui/button";
import { boxClass } from "@client/ui/fields";
import { useToast } from "@client/ui/toast";
import type { PlateDetail } from "@shared/api";
import { DEFAULT_PLATE_NAME, PLATE_NAME_MAX, tidyPlateName } from "@shared/plate-name";

import { useOffer } from "./actions";

/**
 * Under the plate's name in its page header: its code, and a pencil to
 * rename it in place. The server keeps names unique, so a name in use comes
 * back numbered, and the toast says so. Phrasing content only: it sits in
 * the header's lead line.
 */
export function PlateName({ plate }: { plate: Pick<PlateDetail, "code" | "name"> }) {
  const toast = useToast();
  const rename = useRenamePlate();
  const [draft, setDraft] = useState<string | null>(null);
  useOffer("rename", { label: "Rename", run: () => setDraft(plate.name) });

  const save = () => {
    if (draft === null) return;
    const wanted = tidyPlateName(draft);
    if (wanted === plate.name) {
      setDraft(null);
      return;
    }
    rename.mutate(
      { code: plate.code, name: wanted },
      {
        onSuccess: (after) => {
          setDraft(null);
          toast.say(after.name === wanted ? `Renamed to ${after.name}.` : `Another plate is called ${wanted}, so this one is ${after.name}.`);
        },
        onError: (error) => toast.oops(error),
      },
    );
  };

  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-2">
      <span className="font-mono text-[0.9rem] text-text">{plate.code}</span>
      {draft === null ? (
        <IconButton size="s" icon="pencil" label="Rename" onClick={() => setDraft(plate.name)} className="-my-1" />
      ) : (
        <span className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Plate name"
            autoFocus
            value={draft}
            maxLength={PLATE_NAME_MAX}
            placeholder={DEFAULT_PLATE_NAME}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") setDraft(null);
            }}
            className={`${boxClass()} h-9 w-[min(18rem,70vw)] px-3`}
          />
          <Button size="s" icon="check" busy={rename.isPending && "Saving"} onClick={save}>
            Save
          </Button>
          <Button size="s" kind="ghost" onClick={() => setDraft(null)}>
            Cancel
          </Button>
        </span>
      )}
    </span>
  );
}
