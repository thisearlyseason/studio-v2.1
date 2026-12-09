"use client";

import { Fragment, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTeam } from "@/components/providers/team-provider";
import { useUser } from "@/firebase";
import { confirmPageContextSwitch } from "@/components/squad-pages/entity-context";
import {
  useNavigationRouter,
  useNavigationAllowed,
} from "@/components/layout/navigation-feedback";

export function SeasonSwitcher({
  scope = "team",
}: {
  scope?: "team" | "school" | "club";
}) {
  const {
    activeTeam,
    seasons,
    selectedSeasonId,
    selectSeason,
    canManageSeasons,
    seasonsLoading,
    seasonsError,
    refreshSeasons,
  } = useTeam();
  const router = useNavigationRouter();
  const allowed = useNavigationAllowed();
  const { user } = useUser();
  const [renameTeam, setRenameTeam] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inputId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const original = seasons.find(season => season.id === "original");
  if (user?.isAnonymous) return null;
  const label = scope === "school" ? "School year" : "Season";
  const path = "/seasons?scope=" + scope;
  if (seasonsError && scope === "team")
    return (
      <div role="alert" className="space-y-1 text-xs">
        <p>{seasonsError}</p>
        <button className="underline" onClick={() => void refreshSeasons()}>
          Retry loading seasons
        </button>
      </div>
    );
  if (!activeTeam && scope === "team") return null;
  if (scope !== "team")
    return (
      <label className="flex items-center gap-2 rounded-md border px-2 py-1 text-xs font-semibold">
        {label}
        <select
          aria-label={label}
          className="min-h-8 min-w-0 flex-1 bg-transparent"
          value=""
          onChange={(event) => {
            if (!allowed() || !confirmPageContextSwitch()) return;
            const action = event.target.value;
            router.push(
              path +
                (action === "create"
                  ? "&create=1"
                  : action
                    ? "&status=" + action
                    : ""),
            );
          }}
        >
          <option value="" hidden>Current {label.toLowerCase()}</option>
          <option value="current">View current {label.toLowerCase()}</option>
          <option value="create">+ Create {label.toLowerCase()}</option>
          <option value="upcoming">Upcoming</option>
          <option value="past">Past</option>
        </select>
      </label>
    );
  return (
    <>
    <label className="flex min-w-0 items-center gap-2 rounded-md border px-2 py-1 text-xs font-semibold">
      {label}
      <select
        aria-label={label}
        className="min-h-8 min-w-0 flex-1 bg-transparent"
        ref={selectRef}
        value={selectedSeasonId || ""}
        onChange={(event) => {
          const id = event.target.value;
          if (id === "rename-original" && canManageSeasons && original && activeTeam) {
            setName(original.name);
            setError("");
            setRenameTeam(activeTeam.id);
            return;
          }
          if (!allowed() || !confirmPageContextSwitch()) return;
          if (id === "+") return router.push(path + "&create=1");
          if (id !== "manage") selectSeason(id);
          router.push(path);
        }}
      >
        {!seasons.length && (
          <option value="">
            {seasonsLoading
              ? "Loading…"
              : seasonsError
                ? "Unavailable"
                : "Choose season"}
          </option>
        )}
        {(["current", "upcoming", "past"] as const).map((status) => (
          <Fragment key={status}><optgroup
            label={status[0].toUpperCase() + status.slice(1)}
          >
            {seasons
              .filter((s) => s.status === status)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </optgroup>
          {status === "current" && canManageSeasons && original && <option value="rename-original">Rename original season…</option>}
          {status === "current" && canManageSeasons && <option value="+">+ Create season</option>}
          </Fragment>
        ))}
        <option value="manage">View seasons…</option>
      </select>
    </label>
    <Dialog open={!!renameTeam && renameTeam === activeTeam?.id && canManageSeasons}
      onOpenChange={open => { if (!open && !saving) setRenameTeam(null); }}>
      <DialogContent className="left-1/2 top-1/2 h-auto w-[calc(100%_-_2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl p-0 sm:max-w-md sm:rounded-2xl"
        onCloseAutoFocus={event => { event.preventDefault(); selectRef.current?.focus(); }}>
        <DialogHeader className="border-b px-5 py-4 pr-14 text-left sm:px-6 sm:pr-16">
          <DialogTitle>Rename original season</DialogTitle>
          <DialogDescription>Choose a season name for {activeTeam?.name}.</DialogDescription>
        </DialogHeader>
        <form className="space-y-5 px-5 py-5 sm:px-6" onSubmit={async event => {
          event.preventDefault();
          if (!user || !renameTeam || !name.trim() || saving) return;
          setSaving(true);
          setError("");
          try {
            const response = await fetch("/api/teams/seasons", {
              method: "POST",
              headers: { Authorization: "Bearer " + await user.getIdToken(), "Content-Type": "application/json" },
              body: JSON.stringify({ action: "rename", teamId: renameTeam, seasonId: "original", name: name.trim() }),
            });
            if (!response.ok) throw new Error((await response.json()).error || "Unable to rename season.");
            await refreshSeasons();
            setRenameTeam(null);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to rename season.");
          } finally {
            setSaving(false);
          }
        }}>
          <div className="space-y-2">
            <label htmlFor={inputId} className="text-sm font-medium">Season name</label>
            <Input id={inputId} className="h-11" required maxLength={100} value={name} disabled={saving}
              onFocus={event => event.target.select()} onChange={event => setName(event.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="grid grid-cols-2 gap-3 sm:flex sm:space-x-0">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setRenameTeam(null)}>Cancel</Button>
            <Button type="submit" disabled={saving || !name.trim()}>{saving ? "Saving…" : "Save name"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    </>
  );
}
