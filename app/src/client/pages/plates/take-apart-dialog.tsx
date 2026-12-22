import { useTakeApart } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { Dialog } from "@client/ui/overlay";
import { useToast } from "@client/ui/toast";

/** Taking apart is for plates that have not reached the printer. */
export const CAN_TAKE_APART = new Set(["draft", "slicing", "ready", "failed"]);

/** Asks before taking a plate apart: its copies go back to waiting. */
export function TakeApartDialog({
  plate,
  open,
  onClose,
  onDone,
}: {
  plate: { code: string; objectCount: number };
  open: boolean;
  onClose: () => void;
  onDone?: () => void;
}) {
  const toast = useToast();
  const takeApart = useTakeApart();
  const copies = plate.objectCount;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Take ${plate.code} apart?`}
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          <Button
            kind="danger"
            icon="trash"
            busy={takeApart.isPending && "Taking apart"}
            onClick={() =>
              // A promise, not mutate's callbacks: the caller may leave the page as soon as it is done.
              void takeApart.mutateAsync(plate.code).then(
                () => {
                  toast.say(`${plate.code} is taken apart. Its copies are waiting again.`);
                  onClose();
                  onDone?.();
                },
                (error: unknown) => toast.oops(error),
              )
            }
          >
            Take apart
          </Button>
        </>
      }
    >
      <p className="text-quiet">
        {copies === 1 ? "Its one copy goes" : `All ${copies} copies on it go`} back to waiting, at their old place in the queue. The plate stays in the list as taken apart, and its
        sliced file is no longer used.
      </p>
    </Dialog>
  );
}
