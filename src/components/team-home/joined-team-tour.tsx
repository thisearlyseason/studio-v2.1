"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

const stops = [
  [
    '[data-onboarding-schedule], [aria-label="Next Up"]',
    "Your next activity",
    "Check the time and place of the next game or practice.",
  ],
  [
    'a[href="/calendar"]',
    "Team calendar",
    "Open an activity to review details and update your availability. Calendar synchronization options are in the calendar.",
  ],
  [
    '.modern-announcements, a[href="/feed"]',
    "Announcements",
    "Check here for updates from your coach.",
  ],
  [
    'a[href="/chats"]',
    "Messages",
    "Open a team conversation to talk with your coach.",
  ],
  [
    'a[href="/settings"]',
    "Notifications",
    "Choose how you receive team updates in Settings.",
  ],
  [
    'a[href="/family"]',
    "Your family",
    "Review your children and their team schedules here.",
  ],
  [
    'a[href="/roster"]',
    "Team roster",
    "Open the roster to view the player information available to you.",
  ],
];

export function JoinedTeamTour({
  uid,
  parent,
}: {
  uid: string;
  parent: boolean;
}) {
  const path = usePathname();
  const query = useSearchParams();
  const [index, setIndex] = useState(-1);
  const [visible, setVisible] = useState<typeof stops>([]);
  useEffect(() => {
    if (!["/dashboard", "/family"].includes(path)) {
      setIndex(-1);
      return;
    }
    const restart = query.get("tour") === "start";
    if (
      !restart &&
      (!sessionStorage.getItem("squad-joined-tour-" + uid) ||
        localStorage.getItem("squad-tour-done-" + uid))
    )
      return;
    sessionStorage.removeItem("squad-joined-tour-" + uid);
    if (restart) {
      const url = new URL(location.href);
      url.searchParams.delete("tour");
      window.history.replaceState(window.history.state, "", url);
    }
    setIndex(0);
  }, [path, query, uid]);
  useEffect(() => {
    if (index < 1) return;
    const target = Array.from(
      document.querySelectorAll<HTMLElement>(visible[index - 1][0]),
    ).find((el) => el.getClientRects().length);
    if (!target) return;
    target.classList.add("ring-4", "ring-primary");
    target.scrollIntoView({ block: "center" });
    return () => target.classList.remove("ring-4", "ring-primary");
  }, [index, visible]);
  if (index < 0) return null;
  function finish() {
    localStorage.setItem("squad-tour-done-" + uid, "1");
    setIndex(-1);
  }
  function begin() {
    const available = stops.filter(
      ([selector]) =>
        (parent || selector !== 'a[href="/family"]') &&
        Array.from(document.querySelectorAll(selector)).some(
          (el) => el.getClientRects().length,
        ),
    );
    setVisible(available);
    if (available.length) setIndex(1);
    else finish();
  }
  return (
    <aside
      aria-label="Dashboard walkthrough"
      aria-live="polite"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-md rounded-xl border bg-card p-5 text-card-foreground shadow-xl md:bottom-5"
    >
      <h2 className="text-xl font-bold">
        {index ? visible[index - 1][1] : "Welcome to your team"}
      </h2>
      <p className="my-2">
        {index
          ? visible[index - 1][2]
          : parent
            ? "Take a short tour of the tools available to your family."
            : "Take a short tour before your first practice."}
      </p>
      {index > 0 && (
        <p className="text-sm">
          Step {index} of {visible.length}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="ghost" onClick={finish}>
          Skip
        </Button>
        {index > 0 && (
          <Button variant="outline" onClick={() => setIndex(index - 1)}>
            Back
          </Button>
        )}
        <Button
          onClick={
            !index
              ? begin
              : index === visible.length
                ? finish
                : () => setIndex(index + 1)
          }
        >
          {!index ? "Start tour" : index === visible.length ? "Finish" : "Next"}
        </Button>
      </div>
    </aside>
  );
}
