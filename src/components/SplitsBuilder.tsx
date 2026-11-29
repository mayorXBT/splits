"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  CheckCircle,
  DownloadSimple,
  FilePdf,
  FileText,
  Image as ImageIcon,
  LockSimple,
  MapTrifold,
  Package,
  Table,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import { exportPosterPdf, exportPosterPng } from "@/lib/exportPoster";
import { parseActivityFile } from "@/lib/parsers/parseActivityFile";
import {
  POSTER_SIZE_LIST,
  POSTER_SIZES,
  POSTER_THEME_LIST,
} from "@/lib/posterConfig";
import { createSampleMarathonActivity } from "@/lib/sampleRace";
import {
  computeSplits,
  formatDuration,
  formatPace,
  inferRaceDistanceLabel,
  parseChipTimeInput,
} from "@/lib/splits";
import type {
  ParsedActivity,
  PosterConfig,
  PosterSizeId,
  PosterThemeId,
  SplitUnit,
  TimeMode,
} from "@/lib/types";
import { FileHelpDrawer } from "./FileHelpDrawer";
import { SplitsPosterSvg } from "./SplitsPosterSvg";

function formatIsoToReadableDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function deriveRaceName(activity: ParsedActivity): string {
  if (activity.activityName && activity.activityName.trim().length > 0) {
    return activity.activityName.trim();
  }
  const distM =
    activity.deviceTotalDistanceM ??
    activity.points[activity.points.length - 1]?.distanceM ??
    0;
  const distLabel = inferRaceDistanceLabel(distM);
  if (activity.detectedLocation) {
    const cityOnly = activity.detectedLocation.split(",")[0].trim();
    if (!cityOnly.includes("°")) {
      return `${cityOnly} ${distLabel}`;
    }
  }
  return distLabel;
}

export function SplitsBuilder() {
  const sampleActivity = useMemo(() => createSampleMarathonActivity(), []);
  const [activity, setActivity] = useState<ParsedActivity>(sampleActivity);
  const [isSample, setIsSample] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<"png" | "pdf" | null>(null);
  const [showSplitsTable, setShowSplitsTable] = useState(false);

  const [config, setConfig] = useState<PosterConfig>({
    raceName: "Boston Marathon",
    raceDate: "April 20, 2026",
    raceLocation: "Boston, MA",
    runnerName: "Alex Mercer",
    chipTimeInput: "",
    unit: "mi",
    timeMode: "elapsed",
    themeId: "newsprint",
    sizeId: "18x24",
    showCourseLine: true,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const posterSvgRef = useRef<SVGSVGElement | null>(null);

  const summary = useMemo(
    () => computeSplits(activity, config.unit, config.timeMode),
    [activity, config.unit, config.timeMode],
  );

  const chipTimeError = useMemo(() => {
    const trimmed = config.chipTimeInput.trim();
    if (!trimmed) return null;
    return parseChipTimeInput(trimmed) === null
      ? "Enter h:mm:ss (e.g. 3:14:22) or mm:ss (e.g. 42:15)"
      : null;
  }, [config.chipTimeInput]);

  const activeSize = POSTER_SIZES[config.sizeId];

  const handleFile = async (file: File) => {
    setIsParsing(true);
    setParseError(null);
    setExportStatus(null);
    try {
      const parsed = await parseActivityFile(file);
      setActivity(parsed);
      setIsSample(false);
      setConfig((prev) => ({
        ...prev,
        raceName: deriveRaceName(parsed),
        raceDate: formatIsoToReadableDate(parsed.startTimeIso) || prev.raceDate,
        raceLocation: parsed.detectedLocation || "",
        chipTimeInput: "",
      }));
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Could not read that race file. Try a FIT, TCX, GPX, or Garmin ZIP export.",
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleExportPng = async () => {
    if (!posterSvgRef.current) return;
    setIsExporting("png");
    setExportStatus(null);
    try {
      const result = await exportPosterPng(
        posterSvgRef.current,
        activeSize,
        config.raceName,
      );
      setExportStatus(
        `Downloaded ${result.filename} (${result.width} × ${result.height} px)`,
      );
    } catch (err) {
      setExportStatus(
        err instanceof Error ? err.message : "PNG export failed.",
      );
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportPdf = async () => {
    if (!posterSvgRef.current) return;
    setIsExporting("pdf");
    setExportStatus(null);
    try {
      const result = await exportPosterPdf(
        posterSvgRef.current,
        activeSize,
        config.raceName,
      );
      setExportStatus(
        `Downloaded ${result.filename} (${activeSize.dimensionsLabel})`,
      );
    } catch (err) {
      setExportStatus(
        err instanceof Error ? err.message : "PDF export failed.",
      );
    } finally {
      setIsExporting(null);
    }
  };

  const updateConfig = <K extends keyof PosterConfig>(
    key: K,
    value: PosterConfig[K],
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const hasGpsPoints = useMemo(
    () => activity.points.some((p) => p.lat !== null && p.lon !== null),
    [activity],
  );

  return (
    <div className="min-h-[100dvh] bg-[#F5F2EB] text-stone-900">
      {/* Top Studio Header */}
      <header className="border-b border-stone-300/80 bg-[#F5F2EB]/90 backdrop-blur-sm sticky top-0 z-20">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-2xl font-extrabold tracking-tight text-stone-950 uppercase">
              SplitPress
            </span>
            <span className="hidden text-xs font-medium tracking-wide text-stone-500 uppercase sm:inline">
              Archival Race Split Prints
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-stone-600">
            <LockSimple size={15} weight="bold" className="text-stone-500" />
            <span>100% browser-parsed · files never leave your device</span>
          </div>
        </div>
      </header>

      {/* Main Split Studio Grid */}
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN: 6-STEP BUILDER */}
          <section
            aria-label="Poster builder controls"
            className="space-y-6 lg:col-span-5"
          >
            {/* STEP 1: RACE FILE */}
            <div className="rounded-xl border border-stone-300/90 bg-white/85 p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 font-mono text-xs font-bold text-stone-50">
                    1
                  </span>
                  <h2 className="text-sm font-bold tracking-wide text-stone-900 uppercase">
                    Race File
                  </h2>
                </div>
                {!isSample && (
                  <button
                    type="button"
                    onClick={() => {
                      setActivity(sampleActivity);
                      setIsSample(true);
                      setParseError(null);
                      setConfig((prev) => ({
                        ...prev,
                        raceName: "Boston Marathon",
                        raceDate: "April 20, 2026",
                        raceLocation: "Boston, MA",
                        chipTimeInput: "",
                      }));
                    }}
                    className="text-xs font-medium text-stone-500 underline underline-offset-2 hover:text-stone-900"
                  >
                    Reset to sample
                  </button>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`cursor-pointer rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  isDragging
                    ? "border-stone-900 bg-stone-100"
                    : "border-stone-300 bg-stone-50/60 hover:border-stone-500 hover:bg-stone-50"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".fit,.tcx,.gpx,.zip"
                  className="hidden"
                  data-testid="race-file-input"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFile(f);
                    e.target.value = "";
                  }}
                />
                <UploadSimple
                  size={26}
                  weight="bold"
                  className="mx-auto mb-2 text-stone-700"
                />
                <p className="text-sm font-semibold text-stone-900">
                  {isParsing
                    ? "Parsing race file..."
                    : "Drop your FIT, TCX, GPX, or Garmin .zip"}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  or click to choose from your computer · parsed locally
                </p>
              </div>

              {parseError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
                >
                  <WarningCircle size={16} weight="bold" className="mt-0.5 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-stone-100 px-2.5 py-1 font-mono text-[11px] font-medium text-stone-800">
                  <CheckCircle size={14} weight="fill" className="text-emerald-700" />
                  {isSample ? "Sample: Boston 26.2 mi" : activity.fileName}
                </span>
                <span className="rounded-md bg-stone-100 px-2 py-1 font-mono text-[11px] text-stone-700 uppercase">
                  {activity.sourceFormat}
                </span>
                <span className="rounded-md bg-stone-100 px-2 py-1 font-mono text-[11px] text-stone-700">
                  {summary.distanceSource === "device"
                    ? "Watch distance"
                    : "GPS haversine"}
                </span>
                <span className="rounded-md bg-stone-100 px-2 py-1 font-mono text-[11px] text-stone-700">
                  {summary.splits.length} splits
                </span>
              </div>

              {!summary.hasTimestamps && (
                <p className="mt-2 text-xs text-amber-800">
                  This file has no timestamps. Enter your finish time in Step 4 to label the poster.
                </p>
              )}

              <FileHelpDrawer />
            </div>

            {/* STEP 2: RACE DETAILS */}
            <div className="rounded-xl border border-stone-300/90 bg-white/85 p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 font-mono text-xs font-bold text-stone-50">
                  2
                </span>
                <h2 className="text-sm font-bold tracking-wide text-stone-900 uppercase">
                  Race Details
                </h2>
              </div>
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="race-name"
                    className="mb-1 block text-xs font-semibold text-stone-700"
                  >
                    Race Name
                  </label>
                  <input
                    id="race-name"
                    type="text"
                    value={config.raceName}
                    onChange={(e) => updateConfig("raceName", e.target.value)}
                    placeholder="e.g. Chicago Marathon"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-stone-900"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="race-date"
                      className="mb-1 block text-xs font-semibold text-stone-700"
                    >
                      Date
                    </label>
                    <input
                      id="race-date"
                      type="text"
                      value={config.raceDate}
                      onChange={(e) => updateConfig("raceDate", e.target.value)}
                      placeholder="e.g. October 12, 2026"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-stone-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="race-location"
                      className="mb-1 block text-xs font-semibold text-stone-700"
                    >
                      Location
                    </label>
                    <input
                      id="race-location"
                      type="text"
                      value={config.raceLocation}
                      onChange={(e) => updateConfig("raceLocation", e.target.value)}
                      placeholder="Auto-detected from GPS"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-stone-900"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* STEP 3: RUNNER NAME */}
            <div className="rounded-xl border border-stone-300/90 bg-white/85 p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 font-mono text-xs font-bold text-stone-50">
                  3
                </span>
                <h2 className="text-sm font-bold tracking-wide text-stone-900 uppercase">
                  Runner Name
                </h2>
              </div>
              <label htmlFor="runner-name" className="sr-only">
                Runner Name
              </label>
              <input
                id="runner-name"
                type="text"
                value={config.runnerName}
                onChange={(e) => updateConfig("runnerName", e.target.value)}
                placeholder="Name as it appears on the poster"
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-stone-900"
              />
            </div>

            {/* STEP 4: FINISH TIME & CHIP OVERRIDE */}
            <div className="rounded-xl border border-stone-300/90 bg-white/85 p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 font-mono text-xs font-bold text-stone-50">
                    4
                  </span>
                  <h2 className="text-sm font-bold tracking-wide text-stone-900 uppercase">
                    Time
                  </h2>
                </div>
                <span className="font-mono text-xs text-stone-600">
                  File: {formatDuration(summary.totalElapsedSec, summary.totalElapsedSec >= 3600)}
                </span>
              </div>

              {/* Elapsed vs Moving toggle */}
              <div className="mb-3">
                <span className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Split Timing Basis
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: "elapsed",
                        label: "Elapsed Time",
                        sub: formatDuration(summary.totalElapsedSec, summary.totalElapsedSec >= 3600),
                      },
                      {
                        id: "moving",
                        label: "Moving Time",
                        sub: formatDuration(summary.totalMovingSec, summary.totalMovingSec >= 3600),
                      },
                    ] as Array<{ id: TimeMode; label: string; sub: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateConfig("timeMode", opt.id)}
                      className={`rounded-lg border px-3 py-2 text-left transition ${
                        config.timeMode === opt.id
                          ? "border-stone-900 bg-stone-900 text-stone-50"
                          : "border-stone-300 bg-white text-stone-800 hover:border-stone-500"
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div
                        className={`font-mono text-[11px] ${
                          config.timeMode === opt.id ? "text-stone-300" : "text-stone-500"
                        }`}
                      >
                        {opt.sub}
                      </div>
                    </button>
                  ))}
                </div>
                {summary.pauseCount > 0 && (
                  <p className="mt-1.5 text-[11px] text-stone-500">
                    Detected {summary.pauseCount}{" "}
                    {summary.pauseCount === 1 ? "pause" : "pauses"} totaling{" "}
                    {formatDuration(summary.totalPausedSec)}. The active mode is printed on the poster.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="chip-time"
                  className="mb-1 block text-xs font-semibold text-stone-700"
                >
                  Official Chip Time Override{" "}
                  <span className="font-normal text-stone-500">(optional, h:mm:ss)</span>
                </label>
                <input
                  id="chip-time"
                  type="text"
                  value={config.chipTimeInput}
                  onChange={(e) => updateConfig("chipTimeInput", e.target.value)}
                  placeholder="e.g. 3:12:04"
                  data-testid="chip-time-input"
                  className={`w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-stone-900 outline-none transition ${
                    chipTimeError
                      ? "border-red-400 focus:border-red-600"
                      : "border-stone-300 focus:border-stone-900"
                  }`}
                />
                {chipTimeError ? (
                  <p className="mt-1 text-xs text-red-700">{chipTimeError}</p>
                ) : (
                  <p className="mt-1 text-[11px] text-stone-500">
                    Leave blank to display your watch&apos;s {config.timeMode} time.
                  </p>
                )}
              </div>
            </div>

            {/* STEP 5: DESIGN & UNITS */}
            <div className="rounded-xl border border-stone-300/90 bg-white/85 p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 font-mono text-xs font-bold text-stone-50">
                  5
                </span>
                <h2 className="text-sm font-bold tracking-wide text-stone-900 uppercase">
                  Design & Units
                </h2>
              </div>

              {/* Unit Toggle */}
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-stone-700">Split Units</div>
                  <div className="text-[11px] text-stone-500">
                    Switch between mile and kilometer bars
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-stone-300 bg-stone-100 p-0.5">
                  {(["mi", "km"] as SplitUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => updateConfig("unit", u)}
                      className={`rounded-md px-3.5 py-1.5 font-mono text-xs font-bold uppercase transition ${
                        config.unit === u
                          ? "bg-stone-900 text-stone-50 shadow-xs"
                          : "text-stone-600 hover:text-stone-900"
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Themes */}
              <div className="mb-4">
                <div className="mb-2 text-xs font-semibold text-stone-700">
                  Paper & Ink Theme
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {POSTER_THEME_LIST.map((theme) => {
                    const selected = config.themeId === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => updateConfig("themeId", theme.id as PosterThemeId)}
                        className={`flex flex-col gap-1.5 rounded-lg border p-2.5 text-left transition ${
                          selected
                            ? "border-stone-950 ring-2 ring-stone-950/15 bg-stone-50"
                            : "border-stone-200 bg-white hover:border-stone-400"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-4 w-4 rounded-full border border-black/15"
                            style={{ backgroundColor: theme.paper }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-black/15"
                            style={{ backgroundColor: theme.ink }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-black/15"
                            style={{ backgroundColor: theme.accent }}
                          />
                        </div>
                        <span className="text-xs font-bold text-stone-900">
                          {theme.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Course Line Toggle */}
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2.5">
                <span className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                  <MapTrifold size={16} weight="bold" className="text-stone-600" />
                  Trace GPS course line
                </span>
                <input
                  type="checkbox"
                  checked={config.showCourseLine && hasGpsPoints}
                  disabled={!hasGpsPoints}
                  onChange={(e) => updateConfig("showCourseLine", e.target.checked)}
                  className="h-4 w-4 accent-stone-900"
                />
              </label>
            </div>

            {/* STEP 6: PRINT SIZE */}
            <div className="rounded-xl border border-stone-300/90 bg-white/85 p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 font-mono text-xs font-bold text-stone-50">
                  6
                </span>
                <h2 className="text-sm font-bold tracking-wide text-stone-900 uppercase">
                  Print Size
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {POSTER_SIZE_LIST.map((size) => {
                  const selected = config.sizeId === size.id;
                  return (
                    <button
                      key={size.id}
                      type="button"
                      onClick={() => updateConfig("sizeId", size.id as PosterSizeId)}
                      className={`rounded-lg border px-3 py-2.5 text-left transition ${
                        selected
                          ? "border-stone-900 bg-stone-900 text-stone-50"
                          : "border-stone-300 bg-white text-stone-800 hover:border-stone-500"
                      }`}
                    >
                      <div className="text-sm font-bold">{size.label}</div>
                      <div
                        className={`font-mono text-[11px] ${
                          selected ? "text-stone-300" : "text-stone-500"
                        }`}
                      >
                        {size.dimensionsLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* DOWNLOAD & PRINT PLACEHOLDER */}
            <div className="rounded-xl border border-stone-900/20 bg-stone-900 p-5 text-stone-50 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold tracking-wide uppercase">
                  Export Print-Ready File
                </h2>
                <span className="font-mono text-[11px] text-stone-400">
                  300 DPI · {activeSize.pxWidth300}×{activeSize.pxHeight300} px
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={() => void handleExportPng()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E3643B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#cf5630] disabled:opacity-60"
                >
                  {isExporting === "png" ? (
                    <DownloadSimple size={18} weight="bold" className="animate-bounce" />
                  ) : (
                    <ImageIcon size={18} weight="bold" />
                  )}
                  {isExporting === "png" ? "Rendering PNG..." : "Download PNG"}
                </button>
                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={() => void handleExportPdf()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-600 bg-stone-800 px-4 py-3 text-sm font-bold text-stone-100 transition hover:bg-stone-700 disabled:opacity-60"
                >
                  <FilePdf size={18} weight="bold" />
                  {isExporting === "pdf" ? "Building PDF..." : "Download PDF"}
                </button>
              </div>

              {exportStatus && (
                <p className="mt-2.5 font-mono text-xs text-stone-300">
                  {exportStatus}
                </p>
              )}

              {/* Order a physical print placeholder */}
              <div className="mt-4 rounded-lg border border-stone-700/80 bg-stone-800/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-stone-200">
                    <Package size={16} weight="bold" className="text-stone-400" />
                    Order a museum-grade giclée print
                  </span>
                  <span className="rounded bg-stone-700 px-2 py-0.5 font-mono text-[10px] font-semibold text-stone-300 uppercase">
                    Coming soon
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-stone-400">
                  Direct framed & unframed archival paper fulfillment will connect here. For now, download the 300 DPI PNG or PDF above for any local or online print shop.
                </p>
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN: STICKY LIVE POSTER PREVIEW */}
          <section
            aria-label="Live poster preview"
            className="lg:col-span-7 lg:sticky lg:top-20"
          >
            <div className="rounded-2xl border border-stone-300/80 bg-[#E6E0D3] p-4 shadow-inner sm:p-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
                <div className="flex items-center gap-2 font-mono">
                  <FileText size={15} weight="bold" />
                  <span>
                    LIVE PREVIEW · {activeSize.label} ({activeSize.widthIn}×{activeSize.heightIn} in)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSplitsTable((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-stone-400/70 bg-white/70 px-2.5 py-1 text-xs font-semibold text-stone-800 transition hover:bg-white"
                >
                  <Table size={14} weight="bold" />
                  {showSplitsTable ? "Hide splits table" : "Inspect splits table"}
                </button>
              </div>

              {/* Exact Aspect-Ratio Poster Frame */}
              <div className="mx-auto max-w-[640px]">
                <div
                  className="w-full overflow-hidden rounded-[2px] shadow-[0_24px_55px_-16px_rgba(24,20,14,0.45)] ring-1 ring-black/15 transition-all duration-300"
                  style={{
                    aspectRatio: `${activeSize.widthIn} / ${activeSize.heightIn}`,
                  }}
                >
                  <SplitsPosterSvg
                    activity={activity}
                    summary={summary}
                    config={config}
                    svgRef={posterSvgRef}
                    className="h-full w-full block"
                  />
                </div>
              </div>

              {/* Optional Collapsible Split Table for Strava cross-checking */}
              {showSplitsTable && (
                <div className="mt-6 overflow-hidden rounded-xl border border-stone-300 bg-white/95">
                  <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5 text-xs font-bold text-stone-800">
                    <span>
                      Parsed Splits ({summary.unit.toUpperCase()} · {summary.timeMode} time)
                    </span>
                    <span className="font-mono font-normal text-stone-500">
                      Total: {summary.totalDistanceInUnit.toFixed(2)} {summary.unit} ·{" "}
                      {formatDuration(summary.activeTotalTimeSec, summary.activeTotalTimeSec >= 3600)}
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    <table className="w-full text-left font-mono text-xs">
                      <thead className="sticky top-0 bg-stone-100 text-[11px] text-stone-600 uppercase">
                        <tr>
                          <th className="px-4 py-2">Split</th>
                          <th className="px-4 py-2">Time</th>
                          <th className="px-4 py-2">Pace /{summary.unit}</th>
                          <th className="px-4 py-2 text-right">Cumulative</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {summary.splits.map((s) => (
                          <tr
                            key={s.index}
                            className={
                              s.index === summary.fastestSplitIndex
                                ? "bg-orange-50/80 font-bold text-orange-950"
                                : "text-stone-800"
                            }
                          >
                            <td className="px-4 py-1.5">
                              {s.label}
                              {s.index === summary.fastestSplitIndex && " (Fastest)"}
                              {s.index === summary.halfwaySplitIndex && " (Halfway)"}
                            </td>
                            <td className="px-4 py-1.5">{formatDuration(s.splitTimeSec)}</td>
                            <td className="px-4 py-1.5">{formatPace(s.paceSecPerUnit)}</td>
                            <td className="px-4 py-1.5 text-right">
                              {formatDuration(s.cumulativeTimeSec, s.cumulativeTimeSec >= 3600)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
