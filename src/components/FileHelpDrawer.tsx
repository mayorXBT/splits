"use client";

import React, { useState } from "react";
import { CaretDown, CaretUp, Question } from "@phosphor-icons/react";

const EXPORT_GUIDES = [
  {
    platform: "Garmin Connect",
    format: ".zip containing .fit",
    steps:
      "Open connect.garmin.com on desktop, select your race activity, click the gear icon in the top-right corner, and choose Export File. Drop the downloaded .zip straight in—no need to unzip.",
  },
  {
    platform: "Strava (Web)",
    format: ".fit / .tcx / .gpx",
    steps:
      "Open your activity on strava.com, click the three-dot menu on the left sidebar, and pick Export Original (preferred for watch distance) or Export GPX.",
  },
  {
    platform: "COROS",
    format: ".fit",
    steps:
      "Open the COROS app or Training Hub, open your race workout, tap the export icon, and select .FIT for exact watch splits.",
  },
  {
    platform: "Polar Flow",
    format: ".tcx / .gpx",
    steps:
      "Sign in at flow.polar.com, open your training session, scroll to the bottom, and click Export session to download a TCX (recommended) or GPX file.",
  },
  {
    platform: "Apple Watch (via Strava)",
    format: ".fit / .gpx",
    steps:
      "Sync your Apple Workout to Strava from the Strava iOS app (Settings -> Manage Apps & Devices -> Health), then open that activity on strava.com and choose Export Original or Export GPX.",
  },
];

export function FileHelpDrawer() {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-stone-700 transition-colors hover:text-stone-950"
      >
        <span className="flex items-center gap-2">
          <Question size={16} weight="bold" className="text-stone-500" />
          Where do I find my race file?
        </span>
        {open ? (
          <CaretUp size={15} weight="bold" className="text-stone-500" />
        ) : (
          <CaretDown size={15} weight="bold" className="text-stone-500" />
        )}
      </button>

      {open && (
        <div className="space-y-3 border-t border-stone-200 px-3.5 py-3 text-xs leading-relaxed text-stone-600">
          {EXPORT_GUIDES.map((guide) => (
            <div key={guide.platform} className="space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-stone-900">{guide.platform}</span>
                <span className="rounded bg-stone-200/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-stone-700">
                  {guide.format}
                </span>
              </div>
              <p>{guide.steps}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
