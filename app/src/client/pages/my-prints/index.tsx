import { ButtonLink } from "@client/components/button";
import { Splat } from "@client/components/doodles";
import { JobPicture } from "@client/components/job-picture";
import { Loopy } from "@client/components/loopy";
import { Page } from "@client/components/page";
import { Empty, PaperCard } from "@client/components/paper-card";
import { Sketch } from "@client/components/sketch";
import { JobSticker } from "@client/components/status-sticker";
import { useJobs } from "@client/lib/data";
import type { JobView } from "@shared/api";
import { copies, placeInLine } from "@shared/format";
import { STATUS_HINT } from "@shared/status";


export default function MyPrints() {
  const { data: jobs, error } = useJobs();
  const none = jobs?.length === 0;
  return (
    <Page area="sky" title="My prints" heading={none || error ? undefined : "My prints"}>
      {error && !jobs ? (
        <Empty picture={<Loopy mood="sad" size={160} />} title="Could not get your prints">
          <p>{error.message}</p>
        </Empty>
      ) : none ? (
        <Empty picture={<Loopy mood="hungry" size={190} watching />} title="Nothing printed yet">
          <p>Got a 3D model? Send it in and watch it from here.</p>
          <ButtonLink to="/" kind="main" size="l">
            Print something
          </ButtonLink>
        </Empty>
      ) : (
        <ul className="m-0 grid list-none gap-6 p-0 lg:grid-cols-2">
          {jobs?.map((job, i) => (
            <li key={job.id} className="min-w-0">
              <PrintCard job={job} index={i} />
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

function PrintCard({ job, index }: { job: JobView; index: number }) {
  return (
    <PaperCard seed={`print ${job.id}`} index={index} className="flex h-full flex-col gap-4 p-5">
      <div className="flex items-start gap-4 sm:gap-6">
        <JobPicture job={job} className="h-[92px] w-[112px] flex-none sm:h-[136px] sm:w-[172px]" />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5">
          <h2 className="max-w-full break-words text-[1.45rem]">{job.title}</h2>
          <JobSticker status={job.status} seed={job.id} size="s" />
          <p className="font-bold">{job.place ? placeInLine(job.place) : STATUS_HINT[job.status]}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-pencil">
            {copies(job.quantity)}
            {job.filament && ` in ${job.filament}`}
            {job.colourName && (
              <span className="inline-flex items-center gap-1.5">
                <Splat colour={job.colourHex} size={20} />
                {job.colourName}
              </span>
            )}
          </p>
        </div>
        {job.status === "printing" && <Loopy mood="spinning" size={64} thread={job.colourHex ?? undefined} className="hidden flex-none sm:block" />}
      </div>
      {job.status === "rejected" && (
        <Sketch seed={job.id} radius={16} fill="#ffd3e8" slip={0} streaky={false} lineWidth={2.4} boil="never" className="flex flex-col items-start gap-3 px-4 py-3">
          <p className="whitespace-pre-wrap break-words">
            <strong className="block">Note from the admin</strong>
            {job.remarks}
          </p>
          <ButtonLink to="/">Send a fixed one</ButtonLink>
        </Sketch>
      )}
    </PaperCard>
  );
}
