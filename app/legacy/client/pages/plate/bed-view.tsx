import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Matrix4 } from "three";
import { useThree } from "@react-three/fiber";

import { BedCanvas } from "@client/components/bed-canvas";
import { makeInkModel, makeShadow } from "@client/three/ink";
import type { PlateDetail } from "@shared/api";
import { PRINTER_BEDS } from "@shared/geometry/printers";

import { thingsOn, type Thing } from "../plates/draw-plate";

/** The plate with every copy where it prints, to turn round and look at. */
export default function BedView({ plate, onReady, onFail }: { plate: PlateDetail; onReady: () => void; onFail: (error: unknown) => void }) {
  const [things, setThings] = useState<Thing[] | null>(null);
  useEffect(() => {
    let live = true;
    thingsOn(plate).then((t) => live && setThings(t), (e: unknown) => live && onFail(e));
    return () => {
      live = false;
    };
  }, [plate.id]); // a plate's layout never changes

  if (!things) return null;
  return (
    <BedCanvas bed={PRINTER_BEDS[plate.printer.bed]} justLooking onReady={onReady}>
      {things.map((thing, i) => (
        <Copy key={i} thing={thing} colour={plate.colourHex} />
      ))}
    </BedCanvas>
  );
}

function Copy({ thing: { model, matrix }, colour }: { thing: Thing; colour: string }) {
  const invalidate = useThree((s) => s.invalidate);
  const [ink, shadow] = useMemo(() => [makeInkModel(model.geometry, "#ffffff"), makeShadow(model.geometry)] as const, [model]);
  const place = useMemo(() => new Matrix4().fromArray(matrix), [matrix]);
  useEffect(
    () => () => {
      ink.dispose();
      shadow.material.dispose();
    },
    [ink, shadow],
  );
  useLayoutEffect(() => {
    ink.setColour(colour);
    invalidate();
  }, [ink, colour, invalidate]);
  return (
    <group matrix={place} matrixAutoUpdate={false}>
      <primitive object={ink.object} dispose={null} />
      <primitive object={shadow} dispose={null} />
    </group>
  );
}
