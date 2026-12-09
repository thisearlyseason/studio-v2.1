"use client";

import { TeamInvitationTracking } from "@/components/team-invitation-tracking";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { WelcomeMessageEditor } from "@/components/welcome-message-editor";
import { welcomeHtml, type WelcomeToken } from "@/lib/welcome-format";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { useFirestore, useUser } from "@/firebase";
import { useState, useEffect, useRef } from "react";
import { shareNativeDataURL,shareNativeFile } from "@/lib/native-documents";
import { hasStaffRole } from "@/lib/staff-position";
import { renderTeamWelcomeEmail, instructions } from "@/lib/team-welcome-email";
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";


type Recipient = {
  id: string;
  playerId?: string;
  name: string;
  email?: string;
  parentEmail?: string;
  userId?: string;
  parentId?: string;
  enrollmentRole?: string;
  role?:string;
  position?: string;
  status?: string;
};
type Props = {
  color?: string;
  season?: string;
  teamId: string;
  roster: Recipient[];
  logo?: string;
  name: string;
  contact: string;
  invitation: string;
  sport: string;
};
function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TeamWelcomeBuilder({
  color,
  season,
  teamId,
  roster,
  logo,
  name,
  contact,
  invitation,
  sport,
}: Props) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [additional, setAdditional] = useState("");
  const [dates, setDates] = useState("");
  const [deadline, setDeadline] = useState("");
  const [subject, setSubject] = useState(`Welcome to ${name}`);
  const [headline, setHeadline] = useState(`Welcome to ${name}`);
  const [tokens, setTokens] = useState<WelcomeToken[]>([]);
  const [message, setMessage] = useState(
    `Welcome, players and families! This season we’ll use The Squad for schedules, attendance, team communication and important updates. Please join ${name} before our next practice.`,
  );
  const fullMessage = [
    message,
    additional,
    dates && "Important dates: " + dates,
    deadline && "Register by " + deadline,
  ]
    .filter(Boolean)
    .join("\n\n");
  const [reply, setReply] = useState(contact);
  const [style, setStyle] = useState("Sports Bold");
  const [guardianMember, setGuardianMember] = useState("");
  const [addresses, setAddresses] = useState("");
  const [group, setGroup] = useState("");
  const [notice, setNotice] = useState("");
  const guardianOptions = roster.filter(m => m.playerId && m.parentEmail && m.status !== "removed");
  function go(next: number) {
    setNotice("");
    setStep(next);
  }
  function editAddresses(value: string) {
    setGuardianMember("");
    setNotice("");
    setAddresses(value);
  }
  const base = new URL(invitation).origin;
  const parsed = new URL(invitation);
  const code =
    new URLSearchParams(parsed.hash.slice(1)).get("code") ||
    parsed.searchParams.get("code") ||
    "";
  const templateKey = `squad-welcome-template-${teamId}`;
  const {user} = useUser();
  const draftKey = user?.uid ? templateKey + "-draft-" + user.uid : "";
  const db = useFirestore();
  const [syncStatus, setSyncStatus] = useState("Loading draft…");
  const [readyKey, setReadyKey] = useState("");
  const draft = {subject,headline,message,tokens,reply,style,additional,dates,deadline,addresses,group,guardianMember};
  type Draft = typeof draft;
  const established = useRef(false);
  const baseline = useRef<Partial<Draft>>({});
  const initialDraft = useRef(draft);
  const renderedDraft = useRef(draft);
  renderedDraft.current = draft;
  const [editorVersion, setEditorVersion] = useState(0);
  useEffect(() => {
    if (!draftKey || !user) return;
    const ref = doc(db, "welcomeDrafts", user.uid, "teams", teamId);
    let first = true, active = true;
    const stop = onSnapshot(ref, {includeMetadataChanges:true}, snapshot => {
      if (first && !snapshot.exists() && snapshot.metadata.fromCache) return;
      if (snapshot.metadata.hasPendingWrites) return;
      established.current = snapshot.exists();
      let incoming = snapshot.data();
      let migrate = false;
      if (first && !incoming) {
        try { incoming = JSON.parse(localStorage.getItem(draftKey) || localStorage.getItem(templateKey) || "null"); } catch {}
        migrate = !!incoming;
      }
      const next = {...initialDraft.current};
      if (incoming) {
        for (const key of Object.keys(next) as (keyof Draft)[]) {
          if (key === "tokens") next.tokens = welcomeHtml(incoming.tokens) ? incoming.tokens : [];
          else if (typeof incoming[key] === "string") next[key] = incoming[key];
        }
      }
      if (first || JSON.stringify(next) !== JSON.stringify(baseline.current)) {
        if (JSON.stringify(next.tokens) !== JSON.stringify(renderedDraft.current.tokens) || next.message !== renderedDraft.current.message) setEditorVersion(v => v + 1);
        baseline.current = next;
        setSubject(next.subject); setHeadline(next.headline); setMessage(next.message); setTokens(next.tokens);
        setReply(next.reply); setStyle(next.style); setAdditional(next.additional); setDates(next.dates);
        setDeadline(next.deadline); setAddresses(next.addresses); setGroup(next.group); setGuardianMember(next.guardianMember);
      }
      first = false;
      setReadyKey(draftKey);
      setSyncStatus(snapshot.metadata.fromCache ? "Offline · showing cached draft" : "Draft synced");
      if (migrate) {
        setSyncStatus("Syncing draft…");
        void setDoc(ref,next,{merge:true}).catch(() => {if(active) setSyncStatus("Draft could not sync. Reopen when connected.");});
      }
    }, () => {if(active) setSyncStatus("Draft unavailable. Check your connection and team access.");});
    return () => { active = false; stop(); };
  }, [db,draftKey,teamId,templateKey,user]);
  useEffect(() => {
    if (!user || !draftKey || readyKey !== draftKey) return;
    const next = renderedDraft.current;
    const delta = Object.fromEntries(Object.entries(next).filter(([key,value]) =>
      JSON.stringify(value) !== JSON.stringify(baseline.current[key as keyof Draft])));
    if (!Object.keys(delta).length) return;
    // The message text and its formatting always travel in the same write.
    if ("message" in delta || "tokens" in delta) Object.assign(delta,{message:next.message,tokens:next.tokens});
    const patch = established.current ? delta : next;
    established.current = true;
    baseline.current = next;
    try { localStorage.setItem(draftKey,JSON.stringify(next)); } catch {}
    setSyncStatus("Syncing draft…");
    void setDoc(doc(db,"welcomeDrafts",user.uid,"teams",teamId),patch,{merge:true})
      .catch(() => setSyncStatus("Draft could not sync. Check your connection before switching devices."));
  }, [db,user,draftKey,readyKey,teamId,subject,headline,message,tokens,reply,style,additional,dates,deadline,addresses,group,guardianMember]);
  const formattedMessage = tokens.length ? [...tokens, fullMessage.slice(message.length)] : undefined;
  const manual = [
    ...new Set(
      addresses
        .split(/[,;\s]+/)
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  function rosterEmails(kind: string) {
    const roles: Record<string, string> = Object.create(null);
    function add(value: string | undefined, role: string) {
      const email = value?.trim().toLowerCase();
      if (email) roles[email] = roles[email] && roles[email] !== role ? "either" : role;
    }
    for (const member of roster) {
      if (member.status === "removed") continue;
      const guardian = member.enrollmentRole === "parent" || ["parent", "guardian"].includes((member.position || "").toLowerCase());
      if (kind !== "players") {
        if (kind !== "unconnected" || !(member.parentId || (guardian && member.userId))) add(member.parentEmail, "parent");
        if (guardian && (kind !== "unconnected" || !member.userId)) add(member.email, "parent");
      }
      if (kind !== "parents" && !guardian && !hasStaffRole(member) && (kind !== "unconnected" || !member.userId)) add(member.email, "player");
    }
    return roles;
  }
  const roles = group ? rosterEmails(group) : {};
  const recipients = [...new Set([...manual, ...Object.keys(roles)])];
  const invalidRecipient = recipients.some(email => !/^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/.test(email));
  const publicLogo = logo?.startsWith("/api/media?path=")
    ? base + logo
    : logo?.startsWith("https://")
      ? logo
      : "";
  const guide = base + "/getting-started";
  const { html, plain } = renderTeamWelcomeEmail({
    name,
    subject,
    headline,
    sport,
    message: fullMessage,
    formattedMessage,
    reply,
    invitation,
    base,
    code,
    style,
    publicLogo,
    color,
    season,
  });
  async function exportKit(pdf: boolean) {
    try {
      const { default: qr } = await import("qrcode-generator");
      const matrix = qr(0, "M");
      matrix.addData(invitation);
      matrix.make();
      const image = matrix.createDataURL(8, 32);
      const bitmap = new Image();
      bitmap.src = image;
      await bitmap.decode();
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      if (!pdf) {
        if (shareNativeDataURL("team-invitation.png",canvas.toDataURL("image/png"))) return;
        canvas.toBlob((blob) => {
          if (blob) download(blob, "team-invitation.png");
        });
        return;
      }
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF();
      const { addSquadBranding, addSquadFooter } = await import("@/lib/pdf-utils");
      const subtitle = [name, sport, season].filter(Boolean).join(" · ");
      addSquadBranding(doc, "Team welcome kit", subtitle);
      if (publicLogo) {
        try {
          const mark = new Image();
          mark.crossOrigin = "anonymous";
          mark.src = publicLogo;
          await mark.decode();
          const surface = document.createElement("canvas");
          surface.width = surface.height = 256;
          const scale = Math.min(256 / mark.width, 256 / mark.height);
          surface
            .getContext("2d")!
            .drawImage(mark, 0, 0, mark.width * scale, mark.height * scale);
          doc.addImage(surface.toDataURL(), "PNG", 164, 53, 23, 23);
        } catch {
          /* The text identity also works for teams with a private logo. */
        }
      }
      doc.setFillColor(193, 24, 29);
      doc.rect(20, 50, 1.5, 40, "F");
      doc.addImage(canvas.toDataURL(), "PNG", 23, 49, 42, 42);
      doc.setTextColor(18);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text("Join your team", 70, 61);
      doc.setFontSize(11);
      if (code) doc.text("Team code  " + code, 70, 71);
      doc.setTextColor(193, 24, 29);
      doc.textWithLink("Open the invitation", 70, 82, { url: invitation });
      let y = 103;
      function paragraph(value: string, bold = false) {
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.setFontSize(bold ? 13 : 11);
        const lines: string[] = doc.splitTextToSize(value, 170);
        for (const line of lines) {
          if (y > (bold ? 257 : 270)) {
            doc.addPage();
            addSquadBranding(doc, "Team welcome kit", subtitle, true, true);
            y = 39;
          }
          doc.setFont("helvetica", bold ? "bold" : "normal");
          doc.setFontSize(bold ? 13 : 11);
          doc.setTextColor(24);
          doc.text(line, 20, y);
          y += 5.5;
        }
        y += 2;
      }
      paragraph(headline.trim() || `Welcome to ${name}`, true);
      paragraph(fullMessage);
      for (const [title, detail] of instructions) {
        paragraph(title, true);
        paragraph(detail);
      }
      if (reply) paragraph("Team contact: " + reply);
      if (y > 270) { doc.addPage(); addSquadBranding(doc, "Team welcome kit", subtitle, true, true); y = 39; }
      doc.setFontSize(11);
      doc.setTextColor(193, 24, 29);
      doc.textWithLink("Read the Getting Started guide", 20, y, { url: guide });
      for (let page = 1; page <= doc.getNumberOfPages(); page++) {
        doc.setPage(page);
        addSquadFooter(doc, "THE SQUAD  /  TEAM WELCOME KIT     ·     www.thesquad.pro");
      }
      if (!shareNativeFile("team-welcome-kit.pdf",new Uint8Array(doc.output("arraybuffer")))) doc.save("team-welcome-kit.pdf");
    } catch {
      setNotice("Download failed. Please try again.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() => go(1)}
        >
          Create Welcome Email
        </Button>
      </DialogTrigger>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() => go(4)}
        >
          Manage invitations
        </Button>
      </DialogTrigger>
      <DialogContent hideClose className="[&_button:active]:!bg-red-800 [&_button:active]:!text-white [&_button[aria-pressed=true]]:!bg-primary [&_button[aria-pressed=true]]:!text-white left-1/2 top-1/2 h-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border-border bg-card sm:max-w-2xl sm:rounded-3xl [&>div]:h-auto [&>div]:flex-initial [&>div]:overflow-hidden">
        <DialogHeader className="relative shrink-0 space-y-0 border-t-4 border-primary bg-[#111118] px-5 py-4 text-left text-white sm:px-7">
          <img src="/logo-light.png" alt="The Squad" className="mb-2 h-7 w-auto self-start" />
          <DialogTitle className="pr-10 text-xl font-black tracking-tight sm:text-2xl">{step === 4 ? "Manage invitations" : "Create welcome email"}</DialogTitle>
          <DialogClose aria-label="Close" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-white hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white">
            <X aria-hidden="true" className="h-5 w-5" />
          </DialogClose>
        </DialogHeader>
        {step < 4 && <div className="shrink-0 border-b px-5 py-3 sm:px-7">
          <div className="flex items-baseline justify-between">
            <h3 className="font-semibold">{["Choose recipients", "Write your email", "Review and send"][step - 1]}</h3>
            <span className="text-xs text-muted-foreground">Step {step} of 3</span>
          </div>
          <p role="status" className="mt-1 text-xs text-muted-foreground">{syncStatus}</p>
          <div aria-hidden="true" className="mt-2 flex gap-1">{[1,2,3].map(i => <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />)}</div>
        </div>}
        <div key={step} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain [&_summary]:cursor-pointer [&_summary]:py-3 [&_summary]:text-sm [&_summary]:font-semibold [&_details]:border-t px-5 py-5 sm:px-7 [&_label]:text-sm [&_label]:font-semibold [&_select]:block [&_select]:min-h-11 [&_select]:w-full [&_select]:min-w-0 [&_select]:rounded-xl [&_select]:border [&_select]:border-input [&_select]:bg-background [&_select]:px-3 [&_select]:text-base [&_select]:font-normal [&_textarea]:rounded-xl [&_textarea]:bg-background [&_textarea]:p-3 [&_textarea]:text-base [&_textarea]:font-normal [&_label>select]:mt-1.5 [&_label>input]:mt-1.5 [&_label>textarea]:mt-1.5 [&>label]:block">
        {readyKey === draftKey && step === 1 && (
          <>
            <fieldset className="grid min-w-0 gap-3">
              <legend className="sr-only">Recipients</legend>
              <label>
                Additional email addresses
                <textarea
                  placeholder="name@example.com"
                  rows={2}
                  value={addresses}
                  onChange={(e) => editAddresses(e.target.value)}
                  className="block w-full rounded border p-2"
                />
              </label>
              <p className="text-sm text-muted-foreground">Enter addresses separated by commas, or choose a roster group below.</p>
              <details open><summary>Add from the team roster</summary><p className="mb-3 text-sm text-muted-foreground">Roster contacts can be listed before they activate an account. Choose Unconnected roster members to invite people who still need team access.</p><div className="mb-2 grid grid-cols-2 gap-2">
                {[
                  ["parents", "Parents and guardians"],
                  ["players", "Players"],
                  ["both", "Both groups"],
                  ["unconnected", "Unconnected roster members"],
                ].map(([kind, label]) => {
                  const count = Object.keys(rosterEmails(kind)).length;
                  return (
                  <Button
                    key={kind}
                    className="h-auto min-h-11 whitespace-normal rounded-xl px-2 py-2 text-sm leading-tight"
                    aria-label={label}
                    aria-pressed={group === kind}
                    disabled={!count}
                    variant={group === kind ? "default" : "outline"}
                    onClick={() => { setGuardianMember(""); setGroup(group === kind ? "" : kind); setNotice(""); }}
                  >
                    {group === kind && "✓ "}{label} ({count})
                  </Button>
                ); })}
              </div>
              <select
                aria-label="Add an individual roster contact"
                value=""
                onChange={(e) =>
                  editAddresses(
                    [...new Set([...manual, e.target.value])].join(", "),
                  )
                }
              >
                <option value="">Add an individual roster contact</option>
                {roster
                  .filter((m) => m.status !== "removed")
                  .flatMap((m, i) =>
                    [m.email, m.parentEmail].map(
                      (email, j) =>
                        email && (
                          <option key={`${i}-${j}`} value={email}>
                            {m.name} · {j ? "Guardian" : "Member"} · {email}
                          </option>
                        ),
                    ),
                  )}
              </select>
              </details>
              <p role="status" className="text-sm font-semibold">{recipients.length} {recipients.length === 1 ? "recipient" : "recipients"} selected</p>
              {invalidRecipient && (
                <p role="alert">
                  Enter a complete email address for each recipient.
                </p>
              )}
            </fieldset>
            {guardianOptions.length > 0 && <details open={guardianMember ? true : undefined}><summary>Invite a player’s guardian</summary><label>
              Connect a guardian to an existing player (optional)
              <select
                value={guardianMember}
                onChange={(e) => {
                  setGroup("");
                  setGuardianMember(e.target.value);
                  const member = roster.find((m) => m.id === e.target.value);
                  if (member?.parentEmail) setAddresses(member.parentEmail);
                }}
              >
                <option value="">No player association</option>
                {guardianOptions
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </label></details>}
            {notice && <p role="status" className="text-sm">{notice}</p>}
          </>
        )}
        {step === 2 && (
          <>
            <label>
              Email subject
              <Input
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </label>
            <label>
              Welcome headline
              <Input
                value={headline}
                maxLength={140}
                placeholder={`Welcome to ${name}`}
                onChange={(e) => setHeadline(e.target.value)}
              />
            </label>
            <WelcomeMessageEditor key={editorVersion} message={message} tokens={tokens} change={(text, format) => {setMessage(text); setTokens(format);}} />
            <label>
              Coach contact
              <Input
                value={reply}
                maxLength={160}
                onChange={(e) => setReply(e.target.value)}
              />
            </label>
            <details><summary>Dates and extra team information</summary><div className="grid gap-3"><label>
              Additional team information
              <Input
                maxLength={300}
                value={additional}
                onChange={(e) => setAdditional(e.target.value)}
              />
            </label>
            <label>
              Important dates
              <Input
                maxLength={150}
                value={dates}
                onChange={(e) => setDates(e.target.value)}
              />
            </label>
            <label>
              Registration deadline
              <Input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </label>
          </div></details>
</>
        )}
        {step === 3 && (
          <>
            <dl className="grid gap-2 rounded-xl bg-muted/60 p-4 text-sm">
              <div><dt className="text-muted-foreground">Private recipients</dt><dd className="break-words font-medium">{recipients.join(", ") || "No recipients selected"}</dd></div>
              <div><dt className="text-muted-foreground">Subject</dt><dd className="font-medium">{subject || "Team invitation"}</dd></div>
            </dl>
          <label>
            Template style
            <select
              aria-label="Template"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
            >
              {["Sports Bold", "Modern", "Classic"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
            <div>
            <iframe
              title="Welcome email preview"
              sandbox=""
              srcDoc={html}
              className="mx-auto h-80 w-full border"

            />
            </div>
            <details><summary>Share, export or reuse this email</summary><div className="grid gap-2 pb-3 sm:grid-cols-2">
              <Button variant="outline"
                onClick={() =>
                  shareNativeFile("team-welcome.html",html) || download(
                    new Blob([html], { type: "text/html" }),
                    "team-welcome.html",
                  )
                }
              >
                Export HTML
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(plain);
                    setNotice("Invitation message copied");
                  } catch {
                    setNotice("Clipboard unavailable. Use Export HTML.");
                  }
                }}
              >
                Copy message
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.write([
                      new ClipboardItem({
                        "text/html": new Blob([html], { type: "text/html" }),
                        "text/plain": new Blob([plain], { type: "text/plain" }),
                      }),
                    ]);
                    setNotice("Formatted email copied");
                  } catch {
                    setNotice("Use Export HTML in this browser");
                  }
                }}
              >
                Copy formatted email
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  try {
                    localStorage.setItem(
                      templateKey,
                      JSON.stringify({
                        subject,
                        headline,
                        tokens,
                        message,
                        reply,
                        style,
                        additional,
                        dates,
                        deadline,
                      }),
                    );
                    setNotice("Template saved on this device");
                  } catch {
                    setNotice("Template could not be saved");
                  }
                }}
              >
                Save template
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  try {
                    const saved = JSON.parse(
                      localStorage.getItem(templateKey) || "null",
                    );
                    if (
                      !saved ||
                      ![
                        saved.subject,
                        saved.message,
                        saved.reply,
                        saved.style,
                      ].every((v) => typeof v === "string")
                    ) {
                      setNotice("No saved template for this team");
                      return;
                    }
                    setSubject(saved.subject);
                    setHeadline(saved.headline || "");
                    setMessage(saved.message);
                    setTokens(welcomeHtml(saved.tokens) ? saved.tokens : []);
                    setReply(saved.reply);
                    setAdditional(saved.additional || "");
                    setDates(saved.dates || "");
                    setDeadline(saved.deadline || "");
                    setStyle(saved.style);
                    setNotice("Saved template loaded.");
                  } catch {
                    setNotice("Template could not be loaded");
                  }
                }}
              >
                Load template
              </Button>
              {!invalidRecipient && (
                <Button variant="outline" asChild>
                  <a
                    href={`mailto:?bcc=${encodeURIComponent(recipients.join(","))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plain)}`}
                  >
                    Open email app (plain text)
                  </a>
                </Button>
              )}
              <Button variant="outline" onClick={() => void exportKit(false)}>
                Download QR code
              </Button>
              <Button variant="outline" onClick={() => void exportKit(true)}>
                Download welcome kit
              </Button>
            </div>
            </details>
            {notice && <p role="status" className="text-sm">{notice}</p>}
          </>
        )}
        {step >= 3 && <TeamInvitationTracking
              closeBuilder={() => setOpen(false)}
              rosterRoles={roles}
              manage={step === 4}
              roster={roster}
              guardianMember={guardianMember}
              teamId={teamId}
              recipients={invalidRecipient ? [] : recipients}
              subject={subject}
              headline={headline}
              message={fullMessage}
              formattedMessage={formattedMessage}
              style={style}
              contact={reply}
            />}
        </div>
        {step < 4 && (
          <div className="flex shrink-0 justify-end gap-3 border-t border-border bg-card px-5 py-3 sm:px-7">
            {step > 1 && <Button variant="ghost" onClick={() => go(step - 1)}><ArrowLeft aria-hidden="true" /> Back</Button>}
            {step < 3 && <Button disabled={readyKey !== draftKey || (step === 1 && invalidRecipient) || (step === 2 && message.length > 1500)} className="min-h-11 rounded-full font-bold" onClick={() => go(step + 1)}>{step === 1 ? "Continue" : "Review email"} <ArrowRight aria-hidden="true" /></Button>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
