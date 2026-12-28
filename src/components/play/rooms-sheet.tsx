"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Ball } from "@/components/ui/ball";
import { Button } from "@/components/ui/button";
import { RowText, TAP_ROW } from "@/components/ui/row";
import { Confirm, Sheet } from "@/components/ui/sheet";
import { FORMATS } from "@/domain/config/formats";
import { PARTY } from "@/domain/config/game-config";
import { GAMES } from "@/domain/match/match";
import { deleteRoom } from "@/persistence/party-api";
import { forgetRoom, type SavedRoom } from "@/persistence/saves";

const when = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** The rooms this account has been in on this device, to go back to or delete. */
export function RoomsSheet({ uid, rooms, onClose }: { uid: string; rooms: SavedRoom[]; onClose: () => void }) {
  const [deleting, setDeleting] = useState<string[]>([]);

  const remove = async (list: SavedRoom[]) => {
    setDeleting(list.map((r) => r.code));
    const results = await Promise.allSettled(
      list.map(async ({ code }) => {
        await deleteRoom(code);
        forgetRoom(uid, code);
      }),
    );
    setDeleting([]);
    const failed = results.flatMap((r, i) => (r.status === "rejected" ? [`Room ${list[i].code}: ${(r.reason as Error).message}`] : []));
    if (failed.length > 0) toast(failed.join(" "));
    else if (list.length === rooms.length) onClose();
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()} title="My rooms" description={`Rooms also delete themselves about ${PARTY.keepDays} days after they open. Your match history stays.`}>
      <ul>
        {rooms.map((room) => {
          const busy = deleting.includes(room.code);
          return (
            <li key={room.code} className="flex items-center gap-4">
              <Link href={`/party/${room.code}`} onClick={onClose} className={TAP_ROW}>
                <RowText
                  name={`Room ${room.code}`}
                  note={[room.game && GAMES[room.game].name, room.format && FORMATS[room.format].label, room.at && when.format(new Date(room.at))].filter(Boolean).join(", ") || "Party"}
                />
              </Link>
              <Confirm
                trigger={
                  <Button variant="soft" size="icon" disabled={deleting.length > 0} aria-label={`Delete room ${room.code}`}>
                    {busy ? <Ball className="size-6!" /> : <Trash2 aria-hidden="true" />}
                  </Button>
                }
                title={`Delete room ${room.code}?`}
                description="If you're the host, it closes for everyone and can't be reopened. If not, it only leaves your list."
                action="Delete"
                onConfirm={() => remove([room])}
              />
            </li>
          );
        })}
      </ul>
      {rooms.length > 1 && (
        <Confirm
          trigger={<Button variant="soft" className="mt-4 text-bad" disabled={deleting.length > 0}>Delete all {rooms.length} rooms</Button>}
          title={`Delete all ${rooms.length} rooms?`}
          description="Rooms you host close for everyone and can't be reopened. The others only leave your list."
          action="Delete all"
          onConfirm={() => remove(rooms)}
        />
      )}
    </Sheet>
  );
}
