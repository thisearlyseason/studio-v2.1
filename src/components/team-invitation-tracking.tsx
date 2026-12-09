"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/firebase";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { getAuthToken } from "@/lib/client-auth";

type Row = {
  id: string;
  email: string;
  role: string;
  state: string;
  delivery: string;
  invitedAt: number;
  lastSentAt: number | null;
  recipientName: string;
  lastReminderAt: number | null;
  playerMember: string;
  guardianMember: string;
};
export function TeamInvitationTracking({
  closeBuilder,
  rosterRoles,
  manage,
  roster,
  guardianMember,
  teamId,
  recipients,
  subject,
  headline,
  message,
  formattedMessage,
  style,
  contact,
}: {
  closeBuilder: () => void;
  rosterRoles: Record<string,string>;
  manage: boolean;
  roster: {
    id: string;
    name: string;
    userId?: string;
    parentId?: string;
    position?: string;
    enrollmentRole?: string;
    status?: string;
    email?: string;
    parentEmail?: string;
  }[];
  guardianMember: string;
  teamId: string;
  recipients: string[];
  subject: string;
  headline: string;
  message: string;
  formattedMessage?: (string | number)[];
  style: string;
  contact: string;
}) {
  const auth = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [confirmation, setConfirmation] = useState<{ sent: number; total: number; test: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [reminderDays, setReminderDays] = useState(0);
  const [role, setRole] = useState("auto");
  const [status, setStatus] = useState("");
  const refresh = useCallback(async () => {
    const result = await fetch(
      "/api/teams/invitations?teamId=" + encodeURIComponent(teamId),
      {
        headers: { Authorization: "Bearer " + (await getAuthToken(auth)) },
        cache: "no-store",
      },
    );
    if (!result.ok) throw new Error("Could not load invitations.");
    setRows((await result.json()).invitations);
  }, [teamId, auth]);
  useEffect(() => {
    if (manage) void refresh().catch(() => setStatus("Could not load invitation history."));
  }, [refresh, manage]);
  async function perform(
    action: string,
    targets: { email: string; id?: string }[],
  ) {
    if (busy) return;
    setBusy(true);
    let complete = 0;
    try {
      const token = await getAuthToken(auth);
      const failures: string[] = [];
      for (const target of targets) {
        const response = await fetch("/api/teams/invitations", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            teamId,
            action,
            guardianMember,
            role: guardianMember ? "parent" : role === "auto" ? rosterRoles[target.email] || "either" : role,
            requiresApproval,
            reminderDays,
            ...target,
            subject,
            headline,
            message,
            formattedMessage,
            contact,
            style,
          }),
        });
        if (response.ok) complete++;
        else
          failures.push(
            (target.email || "Preview") +
              " — " +
              ((await response.json()).error || "Request failed"),
          );
      }
      const result = action === "test" ? "Test email sent to your account." : action === "invite" ? `${complete} ${complete === 1 ? "invitation" : "invitations"} sent.` : action === "resend" ? `${complete} ${complete === 1 ? "reminder" : "reminders"} sent.` : action === "approve" ? "Request approved." : "Invitation revoked.";
      setStatus([complete ? result : "", ...failures].filter(Boolean).join(" "));
      if (complete && manage) setSelected([]);
      if (manage) await refresh();
    } catch {
      setStatus(
        `${complete} completed. Check invitation history before retrying.`,
      );
    } finally {
      if (!manage && complete > 0 && (action === "invite" || action === "test")) {
        setConfirmation({sent: complete, total: targets.length, test: action === "test"});
      }
      setBusy(false);
    }
  }
  const activeRoster = roster.filter((member) => member.status !== "removed");
  const parentIds = new Set(
    activeRoster.flatMap((member) =>
      [
        member.parentId,
        member.enrollmentRole === "parent" || member.position === "Parent"
          ? member.userId
          : "",
      ].filter(Boolean),
    ),
  );
  const playerIds = new Set(
    activeRoster
      .filter(
        (member) =>
          member.enrollmentRole === "player" || member.position === "Player",
      )
      .map((member) => member.userId)
      .filter(Boolean),
  );
  const knownEmails = new Set(rows.map((row) => row.email));
  const notInvited = activeRoster.filter(
    (member) =>
      !member.userId &&
      member.email &&
      !knownEmails.has(member.email.toLowerCase()),
  );
  const [selected, setSelected] = useState<string[]>([]);
  const outstanding = rows.filter((row) => row.state === "outstanding");
  return (
    <section className="grid gap-3 border-t pt-4">
      <AlertDialog open={!!confirmation} onOpenChange={open => {if (!open) setConfirmation(null);}}>
        {confirmation && <AlertDialogContent className="w-[calc(100%_-_2rem)] max-w-md rounded-2xl border-t-4 border-t-primary">
          <AlertDialogTitle>{confirmation.test ? "Test Email Sent" : "Emails Sent Confirmation"}</AlertDialogTitle>
          <AlertDialogDescription>
            {confirmation.test ? "Your test email was sent to your account." :
              confirmation.sent === confirmation.total
                ? `Sent ${confirmation.sent} welcome ${confirmation.sent === 1 ? "email" : "emails"}.`
                : `Confirmed ${confirmation.sent} of ${confirmation.total} welcome emails sent. Review the send details before retrying.`}
          </AlertDialogDescription>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>Back to email</AlertDialogCancel>
            <AlertDialogAction onClick={closeBuilder}>Close Create Welcome Email</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>}
      </AlertDialog>
      {!manage && <>
      <details><summary>Joining and reminder settings</summary><div className="grid gap-4 pb-3">
      <label>
        Intended role{" "}
        <select
          disabled={!!guardianMember}
          value={guardianMember ? "parent" : role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="auto">Use roster role when available</option>
          <option value="either">Recipient chooses</option>
          <option value="parent">Parent or guardian</option>
          <option value="player">Player</option>
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={requiresApproval}
          onChange={(e) => setRequiresApproval(e.target.checked)}
        />{" "}
        Require coach approval before joining
      </label>
      <label>
        Send a reminder
        <select value={reminderDays} onChange={e => setReminderDays(Number(e.target.value))}>
          <option value="0">No automatic reminder</option>
          {Array.from({length: 13}, (_, i) => i + 1).map(n => <option key={n} value={n}>After {n} {n === 1 ? "day" : "days"}</option>)}
        </select>
      </label>
      <small>Invitations expire after 14 days.</small></div></details>
      {!recipients.length && <p className="text-sm text-muted-foreground">Add recipients to send invitations, or send yourself a test.</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || !recipients.length}
          onClick={() =>
            void perform(
              "invite",
              recipients.map((email) => ({ email })),
            )
          }
        >
          {busy ? "Sending…" : `Send ${recipients.length} ${recipients.length === 1 ? "invitation" : "invitations"}`}
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void perform("test", [{ email: "" }])}
        >
          Send test to myself
        </Button>
      </div>
      </>}
      {status && <p role="status" className="rounded-xl bg-muted p-3 text-sm">{status}</p>}
      {manage && <>
      <h4 className="text-lg font-bold tracking-tight">Invitation history</h4>
      <div className="grid grid-cols-3 gap-2">
        {[["Awaiting reply", outstanding.length], ["To approve", rows.filter(r => r.state === "pending approval").length], ["Joined", rows.filter(r => r.state === "joined").length]].map(([label,count]) =>
          <div key={label} className="rounded-xl border bg-muted/40 px-2 py-3 text-center">
            <strong className="block text-xl leading-tight">{count}</strong><span className="text-xs">{label}</span>
          </div>)}
      </div>
      <details><summary>Roster connections</summary><p className="pb-2 text-sm">{activeRoster.length} roster members · {playerIds.size} linked players · {parentIds.size} linked parents</p>
      {notInvited.length > 0 && <ul className="pb-2 text-sm">{notInvited.map(member => <li key={member.id}>{member.name} · No invitation sent</li>)}</ul>}</details>
      <Input
        aria-label="Search invitations"
        placeholder="Search by email, role or status"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <Button
        variant="outline"
        disabled={busy || !outstanding.length}
        onClick={() => void perform("resend", outstanding)}
      >
        Remind all outstanding recipients
      </Button>
      {selected.length > 0 && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            void perform(
              "resend",
              outstanding.filter((row) => selected.includes(row.id)),
            )
          }
        >
          Remind selected recipients
        </Button>
      )}
      <ul className="grid gap-3">
        {rows
          .filter((row) =>
            [row.email, row.role, row.state, row.delivery]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((row) => (
            <li className="space-y-2 break-words rounded-xl border border-l-4 border-l-primary bg-card p-4 text-sm" key={row.id}>
              {row.state === "outstanding" && (
                <input
                  aria-label={"Select " + row.email}
                  type="checkbox"
                  checked={selected.includes(row.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, row.id]
                        : selected.filter((id) => id !== row.id),
                    )
                  }
                />
              )}{" "}
              <strong>
                {row.recipientName ? row.recipientName + " · " : ""}
                {row.email}
              </strong>
              {(row.guardianMember || row.playerMember) && (
                <p>
                  Player:{" "}
                  {roster.find(
                    (member) =>
                      member.id === (row.guardianMember || row.playerMember),
                  )?.name || "Roster profile"}
                </p>
              )}
              {row.state === "joined" && (
                <p>Verified account · Membership joined</p>
              )}
              {row.lastReminderAt && (
                <p>
                  Last reminder{" "}
                  {new Date(row.lastReminderAt).toLocaleDateString()}
                </p>
              )}
              <p>
                <span className="rounded-full bg-muted px-2 py-1 font-semibold">{row.state === "outstanding" ? "Awaiting reply" : row.state}</span> <span className="capitalize">{row.delivery}</span>
              </p>
              <small className="block text-muted-foreground">
                {row.role === "either" ? "Recipient chooses role" : row.role === "parent" ? "Parent or guardian" : "Player"} · Invited {new Date(row.invitedAt).toLocaleDateString()}
                {row.lastSentAt && new Date(row.lastSentAt).toDateString() !== new Date(row.invitedAt).toDateString() &&
                  " · Last submitted " +
                    new Date(row.lastSentAt).toLocaleDateString()}
              </small>
              {row.state === "pending approval" && (
                <div>
                  <Button
                    disabled={busy}
                    onClick={() => void perform("approve", [row])}
                  >
                    Approve request
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void perform("revoke", [row])}
                  >
                    Revoke
                  </Button>
                </div>
              )}
              {row.state === "outstanding" && (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void perform("resend", [row])}
                  >
                    Resend
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void perform("revoke", [row])}
                  >
                    Revoke
                  </Button>
                </div>
              )}
            </li>
          ))}
      </ul>
      {!rows.length && <p className="text-sm">No invitations to show.</p>}
      </>}
    </section>
  );
}
