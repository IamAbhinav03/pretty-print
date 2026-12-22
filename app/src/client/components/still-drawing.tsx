import { Loopy } from "./loopy";
import { Page, type Area } from "./page";
import { Empty } from "./paper-card";

export function StillDrawing({ area, title }: { area: Area; title: string }) {
  return (
    <Page area={area} title={title}>
      <Empty picture={<Loopy mood="spinning" size={170} />} title="Still drawing this page">
        <p>{title} is on its way.</p>
      </Empty>
    </Page>
  );
}
