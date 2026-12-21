import fs from "node:fs";
import { unzipSync, strFromU8 } from "fflate";

function attrs(tag) {
  const out = {};
  for (const [, key, value] of tag.matchAll(/(\w+)="([^"]*)"/g)) out[key] = value;
  return out;
}

/**
 * What a sliced 3MF says about itself, from Metadata/slice_info.config:
 * per plate the predicted time (seconds) and weight (grams), and per
 * filament the metres and grams used.
 */
export function readSliceInfo(file) {
  const entries = unzipSync(new Uint8Array(fs.readFileSync(file)), {
    filter: (entry) => entry.name === "Metadata/slice_info.config",
  });
  const raw = entries["Metadata/slice_info.config"];
  if (!raw) return null;
  const xml = strFromU8(raw);

  const plates = [];
  for (const [, body] of xml.matchAll(/<plate>([\s\S]*?)<\/plate>/g)) {
    const meta = {};
    for (const [tag] of body.matchAll(/<metadata [^>]*\/>/g)) {
      const { key, value } = attrs(tag);
      if (key) meta[key] = value;
    }
    const filaments = [...body.matchAll(/<filament [^>]*\/>/g)].map(([tag]) => {
      const a = attrs(tag);
      return {
        id: Number(a.id),
        type: a.type,
        colour: a.color,
        usedMetres: Number(a.used_m),
        usedGrams: Number(a.used_g),
      };
    });
    plates.push({
      index: Number(meta.index),
      seconds: Number(meta.prediction),
      grams: Number(meta.weight),
      printerModelId: meta.printer_model_id,
      nozzle: meta.nozzle_diameters,
      supportUsed: meta.support_used === "true",
      warnings: [...body.matchAll(/<warning [^>]*\/>/g)].map(([tag]) => attrs(tag)),
      filaments,
    });
  }
  return { plates };
}
