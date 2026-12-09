"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/firebase";
import { getAuthToken } from "@/lib/client-auth";
import { useTeam } from "@/components/providers/team-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  SeasonHistorySection as ArchiveSection,
  SeasonScope,
  SeasonSelection,
  SeasonCandidates as Candidates,
  SeasonCatalog as Catalog,
} from "@/lib/season-contract";

type Squad = { id: string; name: string };
const groups = ["players", "coaches", "parents", "waivers", "files"] as const;
type Group = (typeof groups)[number];
type Request = <T>(body: Record<string, unknown>) => Promise<T>;
const blank = (): SeasonSelection => ({
  players: [],
  coaches: [],
  parents: [],
  waivers: [],
  files: [],
});
const titles = {
  players: "Players",
  coaches: "Coaches",
  parents: "Linked parents and guardians",
  waivers: "Blank waiver forms",
  files: "Library files",
};
const box = "min-w-0 space-y-4 rounded-xl border border-border/20 bg-card p-4 text-card-foreground shadow-sm sm:p-6";
const field = "block w-full rounded-md border bg-background px-3 py-2 text-sm";
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please try again.";
function guardians(rows: Candidates, selected: string[]) {
  const ids = new Set(
    rows.players
      .filter((p) => selected.includes(p.id))
      .flatMap((p) => [p.parentId, ...(p.guardianIds || [])]),
  );
  return rows.parents.filter((p) => ids.has(p.userId || p.id));
}
type Preview = Candidates & { archive?: ArchiveSection[] };
function HistoricalRecords({
  teamId,
  seasonId,
  section,
  request,
  lazy = false,
}: {
  lazy?: boolean;
  teamId: string;
  seasonId: string;
  section: ArchiveSection;
  request: Request;
}) {
  const [records, setRecords] = useState(section);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(!lazy);
  async function nextPage() {
    if (loading || (loaded && !records.nextCursor)) return;
    setLoading(true);
    setError("");
    try {
      const result = await request<ArchiveSection>({
        action: "history",
        teamId,
        seasonId,
        section: section.key,
        cursor: records.nextCursor,
      });
      setLoaded(true);
      setRecords((old) => ({
        ...result,
        items: [
          ...new Map(
            [...old.items, ...result.items].map((item) => [item.id, item]),
          ).values(),
        ],
      }));
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }
  return (
    <details
      className="rounded-md border p-3"
      onToggle={(event) => {
        if (event.currentTarget.open && !loaded) void nextPage();
      }}
    >
      <summary className="cursor-pointer font-semibold">
        {section.title}
        {loaded &&
          " (" + records.items.length + (records.nextCursor ? "+" : "") + ")"}
      </summary>
      <ul className="mt-2 space-y-2">
        {records.items.map((item) => (
          <li key={item.id}>
            <strong className="text-sm">{item.name}</strong>
            {item.detail && (
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {item.detail}
              </p>
            )}
            {item.section && (
              <HistoricalRecords
                lazy
                teamId={teamId}
                seasonId={seasonId}
                request={request}
                section={{ key: item.section, title: "Messages", items: [] }}
              />
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
      {(records.nextCursor || (error && !loaded)) && (
        <Button
          variant="outline"
          className="mt-2"
          disabled={loading}
          onClick={nextPage}
        >
          {loading ? "Loading…" : "Load more " + section.title.toLowerCase()}
        </Button>
      )}
    </details>
  );
}
function SeasonPage() {
  const params = useSearchParams();
  const { activeTeam, teams, user } = useTeam();
  const auth = useAuth();
  const scope: SeasonScope =
    params.get("scope") === "school"
      ? "school"
      : params.get("scope") === "club"
        ? "club"
        : "team";
  const workspaceId =
    scope === "team"
      ? activeTeam?.id
      : scope === "school"
        ? activeTeam?.schoolId || teams.find((t) => t.type === "school" || String(t.type) === "school_hub")?.id
        : user?.id;
  const request: Request = useCallback(
    async <T,>(body: Record<string, unknown>) => {
      const token = auth && (await getAuthToken(auth));
      if (!token) throw new Error("Sign in again to view seasons.");
      const response = await fetch("/api/teams/seasons", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "Unable to complete the season request.",
        );
      return result as T;
    },
    [auth],
  );
  if (!workspaceId)
    return <p>Select a squad or workspace to view its seasons.</p>;
  return (
    <Workspace
      key={[user?.id, scope, workspaceId, params.get("status")].join("/")}
      scope={scope}
      workspaceId={workspaceId}
      teamName={activeTeam?.name || "Squad"}
      create={params.get("create") === "1"}
      initialStatus={params.get("status") || ""}
      request={request}
    />
  );
}
function Workspace({
  scope,
  workspaceId,
  teamName,
  create,
  initialStatus,
  request,
}: {
  scope: SeasonScope;
  workspaceId: string;
  teamName: string;
  create: boolean;
  initialStatus: string;
  request: Request;
}) {
  const { selectedSeasonId, selectSeason, refreshSeasons } = useTeam();
  const label = scope === "school" ? "school year" : "season";
  const [status, setStatus] = useState(
    ["current", "upcoming", "past"].includes(initialStatus)
      ? initialStatus
      : "",
  );
  const [squads, setSquads] = useState<Squad[]>([]);
  const [catalogs, setCatalogs] = useState<Record<string, Catalog>>({});
  const [revision, reload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [wizard, setWizard] = useState(create);
  useEffect(() => {
    if (create) setWizard(true);
  }, [create]);
  const [notice, setNotice] = useState("");
  const [focus, setFocus] = useState<{ teamId: string; id: string } | null>(
    null,
  );
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [newName, setNewName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState("");
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    (async () => {
      const list =
        scope === "team"
          ? [{ id: workspaceId, name: teamName }]
          : (
              await request<{ teams: Squad[] }>({
                action: "teams",
                scope,
                workspaceId,
              })
            ).teams;
      const pairs = await Promise.all(
        list.map(
          async (t) =>
            [
              t.id,
              await request<Catalog>({ action: "catalog", teamId: t.id }),
            ] as const,
        ),
      );
      if (live) {
        setSquads(list);
        setCatalogs(Object.fromEntries(pairs));
      }
    })()
      .catch((e) => {
        if (live) setError(message(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [scope, workspaceId, teamName, request, revision]);
  const teamId =
    scope === "team" ? workspaceId : focus?.teamId || squads[0]?.id;
  const catalog = catalogs[teamId || ""];
  const id =
    scope === "team"
      ? selectedSeasonId || catalog?.currentSeasonId
      : focus?.id ||
        (status
          ? catalog?.seasons.find((s) => s.status === status)?.id
          : catalog?.currentSeasonId);
  const season = catalog?.seasons.find((s) => s.id === id);
  const canCreate = scope === "team" ? catalog?.canManage : squads.length > 0;
  useEffect(() => {
    let live = true;
    setPreview(null);
    setPreviewError("");
    setConfirm(false);
    setDeleting(false);
    setRenaming(false);
    if (teamId && season && !wizard)
      request<Preview>({ action: "preview", teamId, seasonId: season.id })
        .then((r) => {
          if (live) setPreview(r);
        })
        .catch((e) => {
          if (live) setPreviewError(message(e));
        });
    return () => {
      live = false;
    };
  }, [teamId, season, wizard, request]);
  const choose = (t: string, s: string) => {
    if (scope === "team") selectSeason(s);
    else setFocus({ teamId: t, id: s });
  };
  async function mutate(body: Record<string, unknown>, success: string) {
    setBusy(true);
    setError("");
    try {
      await request(body);
      setNotice(success);
      if(body.action === "delete") setFocus(null);
      setConfirm(false);
      setDeleting(false);
      setRenaming(false);
      await refreshSeasons();
      reload((n) => n + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-5 sm:px-6 sm:py-8 [&_button]:min-h-11 [&_button]:max-w-full [&_button]:whitespace-normal [&_input:not([type=checkbox]):not([type=radio])]:min-h-11">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {scope === "team"
            ? teamName
            : scope === "school"
              ? "School hub"
              : "Club hub"}
        </p>
        <h1 className="text-3xl font-bold">
          {scope === "school" ? "School years" : "Seasons"}
        </h1>
      </header>
      {notice && (
        <p role="status" className={box}>
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className={box}>
          {error}{" "}
          <Button variant="outline" onClick={() => reload((n) => n + 1)}>
            Retry
          </Button>
        </div>
      )}
      {loading ? (
        <p role="status">Loading {label} details…</p>
      ) : wizard && canCreate ? (
        <Wizard
          {...{ request, scope, workspaceId, squads, catalogs, label }}
          onCancel={() => {
            window.history.replaceState(null, "", "/seasons?scope=" + scope);
            setWizard(false);
          }}
          onCreated={async (t, s) => {
            setWizard(false);
            setNotice(
              "Created an upcoming " +
                label +
                ". The current " +
                label +
                " is unchanged.",
            );
            window.history.replaceState(null, "", "/seasons?scope=" + scope);
            if (scope === "team") {
              await refreshSeasons(s);
            } else {
              setFocus({ teamId: t, id: s });
              await refreshSeasons();
            }
            reload((n) => n + 1);
          }}
        />
      ) : (
        <>
          <section className={box}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Choose a {label}</h2>
              {canCreate && (
                <Button
                  onClick={() => {
                    setNotice("");
                    setWizard(true);
                  }}
                >
                  + Create {label}
                </Button>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Selecting a {label} changes only your view.
            </p>
            {scope !== "team" && (
              <label className="block text-sm font-medium">
                Show
                <select
                  className={field}
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setFocus(null);
                  }}
                >
                  <option value="">All {label}s</option>
                  <option value="current">Current</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="past">Past</option>
                </select>
              </label>
            )}
            {squads
              .filter(
                (t) =>
                  !status ||
                  catalogs[t.id]?.seasons.some((s) => s.status === status),
              )
              .map((t) => (
                <div key={t.id}>
                  {scope !== "team" && (
                    <h3 className="font-medium">{t.name}</h3>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {(status
                      ? [status]
                      : ["current", "upcoming", "past"]
                    ).flatMap((status) =>
                      (catalogs[t.id]?.seasons || [])
                        .filter((s) => s.status === status)
                        .map((s) => (
                          <Button
                            variant={
                              teamId === t.id && id === s.id
                                ? "default"
                                : "outline"
                            }
                            key={s.id}
                            onClick={() => choose(t.id, s.id)}
                          >
                            {s.name} · {status}
                          </Button>
                        )),
                    )}
                  </div>
                </div>
              ))}
            {status &&
              squads.length > 0 &&
              !squads.some((t) =>
                catalogs[t.id]?.seasons.some((s) => s.status === status),
              ) && (
                <p>
                  No {status} {label}s.
                </p>
              )}
            {!squads.length && !error && (
              <p>No squads available in this workspace.</p>
            )}
          </section>
          {season && (
            <section className={box}>
              <h2 className="text-xl font-semibold">{season.name}</h2>
              <p className="capitalize">
                {season.status}
                {season.startsOn && " · From " + season.startsOn}
                {season.endsOn && " · Through " + season.endsOn}
              </p>
              {season.status === "past" && <p>This {label} is read-only.</p>}
              {season.status === "upcoming" && (
                <p>This preview does not change the current {label}.</p>
              )}
              {previewError ? (
                <p role="alert">{previewError}</p>
              ) : !preview ? (
                <p>Loading preview…</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {groups
                    .filter((g) => catalog.canManage || preview[g]?.length)
                    .map((g) => (
                      <details key={g}>
                        <summary className="cursor-pointer font-medium">
                          {titles[g]} ({preview[g]?.length || 0})
                        </summary>
                        <ul className="ml-5 list-disc">
                          {preview[g]?.map((r) => <li key={r.id}>{r.name}</li>)}
                        </ul>
                      </details>
                    ))}
                </div>
              )}
              {preview?.archive?.map((section) => (
                <HistoricalRecords
                  key={JSON.stringify([teamId, id, section.key])}
                  teamId={teamId}
                  seasonId={season.id}
                  section={section}
                  request={request}
                />
              ))}
              {(season.id === "original" || (season.scope === scope && season.status !== "past")) &&
                catalog.canManage &&
                (renaming ? (
                  <form
                    className="space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void mutate(
                        {
                          ...(season.id === "original" ? {action:"rename", teamId, seasonId:season.id, name:newName.trim()} :
                            {action:"edit", seasonId:season.id, scope, workspaceId, details:{name:newName.trim(), startsOn:startDate, endsOn:endDate}}),
                        },
                        season.id === "original" ? "Original " + label + " renamed." : "Season details saved.",
                      );
                    }}
                  >
                    <label>
                      {season.id === "original" ? "Original " : ""}{label} name
                      <Input
                        required
                        maxLength={100}
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                      />
                    </label>
                    {season.id !== "original" && <div className="grid gap-3 sm:grid-cols-2">
                      <label>Start date<Input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} /></label>
                      <label>End date<Input type="date" min={startDate} value={endDate} onChange={e=>setEndDate(e.target.value)} /></label>
                    </div>}
                    <Button disabled={busy || !newName.trim()}>
                      {season.id === "original" ? "Save name" : "Save changes"}
                    </Button>{" "}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setRenaming(false)}
                    >
                      Cancel
                    </Button>
                  </form>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setNewName(season.name);
                      setStartDate(season.startsOn || ""); setEndDate(season.endsOn || "");
                      setRenaming(true);
                    }}
                  >
                    {season.id === "original" ? "Rename original" : "Edit"} {label}
                  </Button>
                ))}
              {season.status === "upcoming" &&
                catalog.canManage &&
                (!season.scope ||
                  season.scope === "team" ||
                  season.scope === scope) &&
                (confirm ? (
                  <div className="space-y-2 rounded-md border p-3">
                    <p>
                      Start {season.name}? The current {label} will move to past
                      history
                      {season.scope && season.scope !== "team"
                        ? " for every squad included in this rollover"
                        : ""}
                      .
                    </p>
                    <Button
                      disabled={busy}
                      onClick={() =>
                        mutate(
                          {
                            action: "activate",
                            seasonId: season.id,
                            teamId,
                            scope: season.scope || scope,
                            workspaceId: season.workspaceId || workspaceId,
                          },
                          season.name + " is now current.",
                        )
                      }
                    >
                      {busy ? "Starting…" : "Confirm start"}
                    </Button>{" "}
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => setConfirm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button onClick={() => {setConfirm(true); setDeleting(false);}}>
                    Start {label}
                  </Button>
                ))}
              {season.status === "upcoming" && catalog.canManage && season.scope === scope && (
                deleting ? <div className="space-y-3 rounded-lg border p-4">
                  <p>Delete {season.name}{scope === "team" ? "" : " for every included squad"}? The current {label} will stay active.</p>
                  <Button variant="destructive" disabled={busy} onClick={()=>mutate({action:"delete",scope,workspaceId,seasonId:season.id},season.name+" deleted.")}>Confirm delete</Button>{" "}
                  <Button variant="outline" disabled={busy} onClick={()=>setDeleting(false)}>Cancel</Button>
                </div> : <Button variant="outline" onClick={()=>{setDeleting(true);setConfirm(false);}}>Delete {label}</Button>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
function Wizard({
  scope,
  workspaceId,
  squads,
  catalogs,
  label,
  request,
  onCreated,
  onCancel,
}: {
  scope: SeasonScope;
  workspaceId: string;
  squads: Squad[];
  catalogs: Record<string, Catalog>;
  label: string;
  request: Request;
  onCreated: (team: string, id: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [step, setStep] = useState(1),
    [name, setName] = useState(""),
    [startsOn, setStart] = useState(""),
    [endsOn, setEnd] = useState("");
  const [mode, setMode] = useState<"blank" | "copy">("blank");
  const [teams, setTeams] = useState<string[]>(
    scope === "club" ? [] : squads.map((t) => t.id),
  );
  const [sources, setSources] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      squads.map((t) => [t.id, catalogs[t.id]?.currentSeasonId || "original"]),
    ),
  );
  const [rows, setRows] = useState<Record<string, Candidates>>({});
  const [selections, setSelections] = useState<Record<string, SeasonSelection>>(
    {},
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const key = useRef("");
  // Preserve the idempotency key when retrying an unchanged submission.
  const previousBody = useRef("");
  async function next() {
    setError("");
    if (!name.trim() || !teams.length) {
      setError("Enter a name and include at least one squad.");
      return;
    }
    if (startsOn && endsOn && endsOn < startsOn) {
      setError("Choose an end date on or after the start date.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "blank") {
        setRows({});
        setSelections(Object.fromEntries(teams.map((t) => [t, blank()])));
        setStep(3);
        return;
      }
      const entries = await Promise.all(
        teams.map(
          async (t) =>
            [
              t,
              await request<Candidates>({
                action: "candidates",
                teamId: t,
                seasonId: sources[t],
              }),
            ] as const,
        ),
      );
      setRows(Object.fromEntries(entries));
      setSelections(
        Object.fromEntries(
          entries.map(([id, r]) => {
            const players = r.players.map((p) => p.id);
            return [
              id,
              {
                players,
                coaches: r.coaches.map((p) => p.id),
                parents: guardians(r, players).map((p) => p.id),
                waivers: r.waivers.map((p) => p.id),
                files: [],
              },
            ];
          }),
        ),
      );
      setStep(2);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function toggle(team: string, g: Group, id: string) {
    setSelections((old) => {
      const next = { ...old[team] };
      next[g] = next[g].includes(id)
        ? next[g].filter((v) => v !== id)
        : [...next[g], id];
      if (g === "players") {
        const allowed = new Set(
          guardians(rows[team], next.players).map((p) => p.id),
        );
        next.parents = next.parents.filter((p) => allowed.has(p));
      }
      return { ...old, [team]: next };
    });
  }
  async function create() {
    setBusy(true);
    setError("");
    try {
      const body = {
        action: "create",
        scope,
        workspaceId,
        teamIds: teams,
        details: {
          name: name.trim(),
          ...(startsOn ? { startsOn } : {}),
          ...(endsOn ? { endsOn } : {}),
        },
        mode,
        selections,
        sourceSeasonIds: Object.fromEntries(teams.map((t) => [t, sources[t]])),
      };
      const signature = JSON.stringify(body);
      if (previousBody.current !== signature) {
        previousBody.current = signature;
        key.current = crypto.randomUUID();
      }
      const result = await request<{ seasonId: string; teamIds: string[] }>({
        ...body,
        requestId: key.current,
      });
      await onCreated(result.teamIds[0], result.seasonId);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={box}>
      <header>
        <p className="text-xs font-medium uppercase tracking-wide">
          Step {step} of 3
        </p>
        <h2 className="text-2xl font-semibold">
          {step === 1
            ? "Create " + (label === "season" ? "a season" : "a school year")
            : step === 2
              ? "Choose what to carry forward"
              : "Review " + name.trim()}
        </h2>
      </header>
      {error && (
        <p role="alert" className="rounded border border-destructive p-3">
          {error}
        </p>
      )}
      {step === 1 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void next();
          }}
          className="space-y-4"
        >
          <label className="block font-medium">
            {label === "school year" ? "School year" : "Season"} name
            <Input
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={scope === "school" ? "2027–28" : "Spring 2027"}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Start date (optional)
              <Input
                type="date"
                value={startsOn}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              End date (optional)
              <Input
                type="date"
                min={startsOn}
                value={endsOn}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
          {scope !== "team" && (
            <fieldset className="space-y-2">
              <legend className="font-medium">Included squads</legend>
              {scope === "school" && (
                <p className="text-sm">
                  This school year includes all {squads.length} squads.
                </p>
              )}
              {squads.map((t) => (
                <label className="flex gap-2" key={t.id}>
                  <input
                    type="checkbox"
                    disabled={scope === "school"}
                    checked={teams.includes(t.id)}
                    onChange={(e) =>
                      setTeams((old) =>
                        e.target.checked
                          ? [...old, t.id]
                          : old.filter((id) => id !== t.id),
                      )
                    }
                  />
                  {t.name}
                </label>
              ))}
            </fieldset>
          )}
          <fieldset>
            <legend className="mb-2 font-medium">Starting point</legend>
            {(["blank", "copy"] as const).map((m) => (
              <label key={m} className="flex min-h-11 items-center gap-2 py-1">
                <input
                  type="radio"
                  name="starting-point"
                  checked={mode === m}
                  onChange={() => setMode(m)}
                />
                {m === "blank"
                  ? "Start blank"
                  : "Copy from a previous " + label}
              </label>
            ))}
          </fieldset>
          {mode === "copy" &&
            teams.map((t) => (
              <label className="block" key={t}>
                Source {label} for {squads.find((s) => s.id === t)?.name}
                <select
                  value={sources[t]}
                  className={field}
                  onChange={(e) =>
                    setSources((old) => ({ ...old, [t]: e.target.value }))
                  }
                >
                  {catalogs[t].seasons
                    .filter((s) => ["current", "past"].includes(s.status))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.status}
                      </option>
                    ))}
                </select>
              </label>
            ))}
          <Button disabled={busy}>
            {busy
              ? "Loading…"
              : mode === "copy"
                ? "Choose people and materials"
                : "Review"}
          </Button>{" "}
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </Button>
        </form>
      )}
      {step === 2 && (
        <>
          <p className="text-sm text-muted-foreground">
            Parents and guardians can be included with a linked player. Waivers
            begin unsigned. Select any reusable library files you want to
            include.
          </p>
          {teams.map((t) => (
            <div key={t} className="space-y-4 rounded-lg border p-3">
              <h3 className="font-semibold">
                {squads.find((s) => s.id === t)?.name}
              </h3>
              {groups.map((g) => {
                const items =
                  g === "parents"
                    ? guardians(rows[t], selections[t].players)
                    : rows[t][g];
                return (
                  <fieldset key={g}>
                    <legend className="font-medium">
                      {titles[g]} ({selections[t][g].length})
                    </legend>
                    {items.length ? (
                      items.map((item) => (
                        <label
                          key={item.id}
                          className="flex min-h-11 items-center gap-2 py-1 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={selections[t][g].includes(item.id)}
                            onChange={() => toggle(t, g, item.id)}
                          />
                          {item.name}
                        </label>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        None available.
                      </p>
                    )}
                  </fieldset>
                );
              })}
            </div>
          ))}
          <Button onClick={() => setStep(3)}>Review</Button>{" "}
          <Button variant="outline" onClick={() => setStep(1)}>
            Back
          </Button>
        </>
      )}
      {step === 3 && (
        <>
          <p>
            {startsOn || endsOn
              ? [startsOn && "Starts " + startsOn, endsOn && "Ends " + endsOn]
                  .filter(Boolean)
                  .join(" · ")
              : "No dates set."}
          </p>
          <p>
            {mode === "blank"
              ? "Starting blank."
              : "Copying selected people and materials."}{" "}
            This {label} will be upcoming until you start it.
          </p>
          {teams.map((t) => (
            <div className="rounded-lg border p-3" key={t}>
              <h3 className="font-semibold">
                {squads.find((s) => s.id === t)?.name}
              </h3>
              {mode === "copy" && (
                <p className="text-sm">
                  From{" "}
                  {catalogs[t].seasons.find((s) => s.id === sources[t])?.name}
                </p>
              )}
              <ul className="mt-2 grid grid-cols-2 gap-1 text-sm">
                {groups.map((g) => (
                  <li key={g}>
                    {titles[g]} ({selections[t]?.[g].length || 0})
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-sm text-muted-foreground">
            Existing schedules, messages, payments, medical records, and
            signatures stay in their original {label}.
          </p>
          <Button disabled={busy} onClick={create}>
            {busy ? "Creating…" : "Create upcoming " + label}
          </Button>{" "}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setStep(mode === "copy" ? 2 : 1)}
          >
            Back
          </Button>
        </>
      )}
    </section>
  );
}
export default function SeasonsPage() {
  return (
    <Suspense fallback={<p>Loading seasons…</p>}>
      <SeasonPage />
    </Suspense>
  );
}
