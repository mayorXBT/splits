"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ChartBar,
  CheckCircle,
  DownloadSimple,
  FilePdf,
  Image as ImageIcon,
  LockSimple,
  Package,
  Plus,
  Rows,
  Shuffle,
  Table,
  UploadSimple,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { exportPosterPdf, exportPosterPng } from "@/lib/exportPoster";
import { parseActivityFile } from "@/lib/parsers/parseActivityFile";
import {
  CUSTOM_INK_SWATCHES,
  CUSTOM_PAPER_SWATCHES,
  DARK_THEMES,
  FASTEST_ACCENT_SWATCHES,
  LIGHT_THEMES,
  POSTER_SIZE_LIST,
  POSTER_SIZES,
  resolveEffectiveTheme,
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
  PosterStyleId,
  PosterTheme,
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

function ThemeSwatchButton({
  theme,
  selected,
  onSelect,
}: {
  theme: PosterTheme;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      title={theme.name}
      aria-label={`${theme.name} theme`}
      aria-pressed={selected}
      onClick={onSelect}
      className={`group relative flex h-12 w-12 items-center justify-center rounded-[3px] border p-1 transition ${
        selected
          ? "border-stone-950 ring-1 ring-stone-950"
          : "border-stone-300/90 hover:border-stone-500"
      }`}
    >
      <div
        className="relative flex h-full w-full flex-col items-center justify-end overflow-hidden p-1.5"
        style={{ backgroundColor: theme.paper }}
      >
        <span
          className="mb-1 ml-auto h-2 w-2 rounded-[1px]"
          style={{ backgroundColor: theme.accent }}
        />
        <span
          className="h-2 w-full rounded-[1px]"
          style={{
            background: `linear-gradient(90deg, ${theme.barStart}, ${theme.barEnd})`,
          }}
        />
      </div>
    </button>
  );
}

function ToggleRow({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className={`text-xs font-medium ${disabled ? "text-stone-400" : "text-stone-800"}`}>
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
          checked ? "bg-stone-900" : "bg-stone-300"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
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
  const [customColorsOpen, setCustomColorsOpen] = useState(false);

  const [config, setConfig] = useState<PosterConfig>({
    raceName: "Boston Marathon",
    raceDate: "April 20, 2026",
    raceLocation: "Boston, MA",
    runnerName: "Alex Mercer",
    chipTimeInput: "",
    unit: "mi",
    timeMode: "elapsed",
    styleId: "skyline",
    themeId: "forest-night",
    customColors: {
      enabled: false,
      paper: "#F2EFE6",
      ink: "#171716",
      accent: "#EE4722",
    },
    fastestAccentOverride: null,
    showDistress: true,
    showSplitPaces: true,
    highlightFastest: true,
    showCourseLine: false,
    sizeId: "18x24",
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const posterSvgRef = useRef<SVGSVGElement | null>(null);

  const summary = useMemo(
    () => computeSplits(activity, config.unit, config.timeMode),
    [activity, config.unit, config.timeMode],
  );

  const effectiveTheme = useMemo(
    () =>
      resolveEffectiveTheme(
        config.themeId,
        config.customColors,
        config.fastestAccentOverride,
      ),
    [config.themeId, config.customColors, config.fastestAccentOverride],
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

  const shuffleCustomColors = () => {
    const paper =
      CUSTOM_PAPER_SWATCHES[Math.floor(Math.random() * CUSTOM_PAPER_SWATCHES.length)];
    const validInks = CUSTOM_INK_SWATCHES.filter((i) => i.hex !== paper.hex);
    const ink = validInks[Math.floor(Math.random() * validInks.length)];
    const validAccents = FASTEST_ACCENT_SWATCHES.filter(
      (a) => a.hex !== paper.hex && a.hex !== ink.hex,
    );
    const accent = validAccents[Math.floor(Math.random() * validAccents.length)];
    setConfig((prev) => ({
      ...prev,
      fastestAccentOverride: null,
      customColors: {
        enabled: true,
        paper: paper.hex,
        ink: ink.hex,
        accent: accent.hex,
      },
    }));
  };

  const hasGpsPoints = useMemo(
    () => activity.points.some((p) => p.lat !== null && p.lon !== null),
    [activity],
  );

  return (
    <div className="min-h-[100dvh] bg-[#F7F4ED] text-stone-900">
      {/* FULL-SCREEN SPLIT WORKSPACE: 100% VIEWPORT STICKY PREVIEW (LEFT) + CONTROLS (RIGHT) */}
      <div className="grid min-h-[100dvh] grid-cols-1 lg:grid-cols-12">
        {/* LEFT STAGE: FITS 100% OF VIEWPORT HEIGHT ON DESKTOP */}
        <section
          aria-label="Live poster preview"
          className="relative flex flex-col items-center justify-between px-4 py-5 transition-colors duration-300 sm:px-8 lg:sticky lg:top-0 lg:col-span-7 lg:h-[100dvh] lg:px-10 lg:py-6"
          style={{ backgroundColor: effectiveTheme.stageBg }}
        >
          {/* Minimal top bar inside preview stage */}
          <div className="flex w-full items-center justify-between text-xs text-stone-700">
            <div className="flex items-center gap-2.5">
              <span className="font-display text-lg font-extrabold tracking-tight text-stone-950 uppercase">
                SplitPress
              </span>
              <span className="hidden rounded bg-black/5 px-2 py-0.5 font-mono text-[10px] font-semibold text-stone-700 sm:inline">
                {activeSize.label} · {activeSize.dimensionsLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowSplitsTable((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-black/15 bg-white/75 px-2.5 py-1 text-xs font-semibold text-stone-800 backdrop-blur-xs transition hover:bg-white"
            >
              <Table size={14} weight="bold" />
              {showSplitsTable ? "Back to poster" : "Splits table"}
            </button>
          </div>

          {/* CENTERED POSTER FITTING 100% OF VIEWPORT HEIGHT */}
          <div className="my-3 flex w-full flex-1 items-center justify-center overflow-hidden">
            {showSplitsTable ? (
              <div className="max-h-[calc(100dvh-7.5rem)] w-full max-w-2xl overflow-hidden rounded-xl border border-stone-300 bg-white/95 shadow-lg">
                <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3 text-xs font-bold text-stone-900">
                  <span>
                    Parsed Splits ({summary.unit.toUpperCase()} · {summary.timeMode} time)
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-normal text-stone-500">
                      {summary.totalDistanceInUnit.toFixed(2)} {summary.unit} ·{" "}
                      {formatDuration(
                        summary.activeTotalTimeSec,
                        summary.activeTotalTimeSec >= 3600,
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSplitsTable(false)}
                      aria-label="Close splits table"
                      className="rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                    >
                      <X size={15} weight="bold" />
                    </button>
                  </div>
                </div>
                <div className="max-h-[calc(100dvh-11rem)] overflow-y-auto">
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
                            {formatDuration(
                              s.cumulativeTimeSec,
                              s.cumulativeTimeSec >= 3600,
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div
                className="relative max-w-full overflow-hidden rounded-[2px] shadow-[0_28px_60px_-18px_rgba(20,16,10,0.45)] ring-1 ring-black/15 transition-all duration-300"
                style={{
                  aspectRatio: `${activeSize.widthIn} / ${activeSize.heightIn}`,
                  height: "min(calc(100dvh - 6.5rem), 840px)",
                  maxHeight: "calc(100dvh - 6.5rem)",
                }}
              >
                <SplitsPosterSvg
                  activity={activity}
                  summary={summary}
                  config={config}
                  svgRef={posterSvgRef}
                  className="block h-full w-full"
                />
              </div>
            )}
          </div>

          {/* Subtle status bar at bottom of preview stage */}
          <div className="flex w-full items-center justify-between text-[11px] text-stone-600">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <LockSimple size={13} weight="bold" />
              Parsed locally in browser
            </span>
            <span className="font-mono">
              {isSample ? "Sample data" : activity.fileName} · {summary.splits.length} splits
            </span>
          </div>
        </section>

        {/* RIGHT COLUMN: SCROLLABLE 6-STEP STUDIO PANEL */}
        <section
          aria-label="Poster builder controls"
          className="border-t border-stone-300/80 bg-[#F7F4ED] px-5 py-7 sm:px-8 lg:col-span-5 lg:border-t-0 lg:border-l lg:px-10 lg:py-9"
        >
          <div className="mx-auto max-w-lg space-y-8">
            {/* Editorial Intro */}
            <header className="space-y-2 border-b border-stone-200/90 pb-6">
              <p className="font-mono text-[11px] font-semibold tracking-widest text-stone-500 uppercase">
                Custom Archival Prints
              </p>
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-stone-950 leading-none">
                Design Your Race Splits Poster
              </h1>
              <p className="text-sm leading-relaxed text-stone-600">
                Every mile or kilometer from your watch file, set in screenprint halftone on worn stock. Preview live and export at 300 DPI.
              </p>
            </header>

            {/* STEP 1: RACE FILE */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-stone-950">
                  <span className="font-mono text-xs font-bold text-[#EE4722]">1</span>
                  Your race file
                </h2>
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
                className={`cursor-pointer rounded-lg border border-dashed px-4 py-7 text-center transition-colors ${
                  isDragging
                    ? "border-stone-950 bg-stone-200/50"
                    : "border-stone-400/80 bg-white/70 hover:border-stone-700 hover:bg-white"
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
                  size={24}
                  weight="bold"
                  className="mx-auto mb-2.5 text-stone-700"
                />
                <p className="text-sm font-semibold text-stone-900">
                  {isParsing ? "Parsing race file..." : "Drop your race file here"}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  FIT, TCX, GPX, or Garmin .zip ·{" "}
                  <span className="underline underline-offset-2 text-stone-700">
                    choose the file
                  </span>
                </p>
              </div>

              {parseError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
                >
                  <WarningCircle size={16} weight="bold" className="mt-0.5 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-stone-600">
                <span className="inline-flex items-center gap-1 rounded bg-stone-200/70 px-2 py-0.5 text-stone-800">
                  <CheckCircle size={13} weight="fill" className="text-emerald-700" />
                  {isSample ? "Sample: Boston 26.2 mi" : activity.fileName}
                </span>
                <span className="rounded bg-stone-200/70 px-2 py-0.5 uppercase">
                  {activity.sourceFormat}
                </span>
                <span className="rounded bg-stone-200/70 px-2 py-0.5">
                  {summary.distanceSource === "device"
                    ? "Watch distance"
                    : "GPS haversine"}
                </span>
              </div>

              <FileHelpDrawer />
            </div>

            {/* STEP 2: RACE & DATE */}
            <div className="space-y-3 border-t border-stone-200/80 pt-6">
              <h2 className="flex items-center gap-2 text-sm font-bold text-stone-950">
                <span className="font-mono text-xs font-bold text-[#EE4722]">2</span>
                Race & date
              </h2>
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="race-name"
                    className="mb-1 block text-xs font-medium text-stone-600"
                  >
                    Race name
                  </label>
                  <input
                    id="race-name"
                    type="text"
                    value={config.raceName}
                    onChange={(e) => updateConfig("raceName", e.target.value)}
                    placeholder="e.g. Berlin Marathon"
                    className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-stone-900"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="race-date"
                      className="mb-1 block text-xs font-medium text-stone-600"
                    >
                      Race date
                    </label>
                    <input
                      id="race-date"
                      type="text"
                      value={config.raceDate}
                      onChange={(e) => updateConfig("raceDate", e.target.value)}
                      placeholder="September 27, 2026"
                      className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-stone-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="race-location"
                      className="mb-1 block text-xs font-medium text-stone-600"
                    >
                      Location
                    </label>
                    <input
                      id="race-location"
                      type="text"
                      value={config.raceLocation}
                      onChange={(e) => updateConfig("raceLocation", e.target.value)}
                      placeholder="Auto-detected from GPS"
                      className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-stone-900"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* STEP 3: RUNNER NAME */}
            <div className="space-y-2.5 border-t border-stone-200/80 pt-6">
              <h2 className="flex items-center gap-2 text-sm font-bold text-stone-950">
                <span className="font-mono text-xs font-bold text-[#EE4722]">3</span>
                Runner name
              </h2>
              <label htmlFor="runner-name" className="sr-only">
                Runner name
              </label>
              <input
                id="runner-name"
                type="text"
                maxLength={44}
                value={config.runnerName}
                onChange={(e) => updateConfig("runnerName", e.target.value)}
                placeholder="Name as it appears on the poster"
                className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-stone-900"
              />
            </div>

            {/* STEP 4: FINISH TIME */}
            <div className="space-y-3 border-t border-stone-200/80 pt-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-stone-950">
                  <span className="font-mono text-xs font-bold text-[#EE4722]">4</span>
                  Finish time
                </h2>
                <span className="font-mono text-xs text-stone-500">
                  File: {formatDuration(summary.totalElapsedSec, summary.totalElapsedSec >= 3600)}
                </span>
              </div>

              {/* Elapsed vs Moving */}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: "elapsed",
                      label: "Elapsed time",
                      sub: formatDuration(summary.totalElapsedSec, summary.totalElapsedSec >= 3600),
                    },
                    {
                      id: "moving",
                      label: "Moving time",
                      sub: formatDuration(summary.totalMovingSec, summary.totalMovingSec >= 3600),
                    },
                  ] as Array<{ id: TimeMode; label: string; sub: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateConfig("timeMode", opt.id)}
                    className={`rounded-md border px-3 py-2 text-left transition ${
                      config.timeMode === opt.id
                        ? "border-stone-950 bg-stone-950 text-stone-50"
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
                <p className="text-[11px] text-stone-500">
                  {summary.pauseCount} {summary.pauseCount === 1 ? "pause" : "pauses"} detected (
                  {formatDuration(summary.totalPausedSec)}). The active timing basis is printed on the poster.
                </p>
              )}

              <div>
                <label
                  htmlFor="chip-time"
                  className="mb-1 block text-xs font-medium text-stone-600"
                >
                  Official chip time override{" "}
                  <span className="text-stone-400">(optional, h:mm:ss)</span>
                </label>
                <input
                  id="chip-time"
                  type="text"
                  inputMode="numeric"
                  value={config.chipTimeInput}
                  onChange={(e) => updateConfig("chipTimeInput", e.target.value)}
                  placeholder="h:mm:ss (e.g. 2:41:07)"
                  data-testid="chip-time-input"
                  className={`w-full rounded-md border bg-white px-3 py-2 font-mono text-sm text-stone-900 outline-none transition ${
                    chipTimeError
                      ? "border-red-400 focus:border-red-600"
                      : "border-stone-300 focus:border-stone-900"
                  }`}
                />
                {chipTimeError && (
                  <p className="mt-1 text-xs text-red-700">{chipTimeError}</p>
                )}
              </div>
            </div>

            {/* STEP 5: DESIGN & COLORS */}
            <div className="space-y-5 border-t border-stone-200/80 pt-6">
              <h2 className="flex items-center gap-2 text-sm font-bold text-stone-950">
                <span className="font-mono text-xs font-bold text-[#EE4722]">5</span>
                Design
              </h2>

              {/* Chart Style + Unit Toggle */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block font-mono text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
                    Chart style
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 rounded-md border border-stone-300 bg-white p-1">
                    {(
                      [
                        { id: "skyline", label: "Skyline", Icon: ChartBar },
                        { id: "splits", label: "Splits", Icon: Rows },
                      ] as Array<{
                        id: PosterStyleId;
                        label: string;
                        Icon: typeof ChartBar;
                      }>
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateConfig("styleId", id)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded py-1.5 text-xs font-semibold transition ${
                          config.styleId === id
                            ? "bg-stone-950 text-white"
                            : "text-stone-600 hover:text-stone-950"
                        }`}
                      >
                        <Icon size={14} weight="bold" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block font-mono text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
                    Units
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 rounded-md border border-stone-300 bg-white p-1">
                    {(["mi", "km"] as SplitUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => updateConfig("unit", u)}
                        className={`rounded py-1.5 font-mono text-xs font-bold uppercase transition ${
                          config.unit === u
                            ? "bg-stone-950 text-white"
                            : "text-stone-600 hover:text-stone-950"
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* LIGHT & DARK COLORWAY SWATCHES (EXACT VISUAL SWATCH PATTERN) */}
              <div className="space-y-3">
                <div className="grid grid-cols-[54px_1fr] items-start gap-3">
                  <span className="pt-3.5 font-mono text-[11px] font-medium tracking-wider text-stone-500 uppercase">
                    Light
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {LIGHT_THEMES.map((t) => (
                      <ThemeSwatchButton
                        key={t.id}
                        theme={t}
                        selected={!config.customColors.enabled && config.themeId === t.id}
                        onSelect={() =>
                          setConfig((prev) => ({
                            ...prev,
                            themeId: t.id as PosterThemeId,
                            fastestAccentOverride: null,
                            customColors: { ...prev.customColors, enabled: false },
                          }))
                        }
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-[54px_1fr] items-start gap-3">
                  <span className="pt-3.5 font-mono text-[11px] font-medium tracking-wider text-stone-500 uppercase">
                    Dark
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {DARK_THEMES.map((t) => (
                      <ThemeSwatchButton
                        key={t.id}
                        theme={t}
                        selected={!config.customColors.enabled && config.themeId === t.id}
                        onSelect={() =>
                          setConfig((prev) => ({
                            ...prev,
                            themeId: t.id as PosterThemeId,
                            fastestAccentOverride: null,
                            customColors: { ...prev.customColors, enabled: false },
                          }))
                        }
                      />
                    ))}
                  </div>
                </div>

                {/* + Custom colors expandable panel */}
                <div>
                  <button
                    type="button"
                    onClick={() => setCustomColorsOpen((v) => !v)}
                    className="inline-flex items-center gap-2 text-xs font-medium text-stone-800 hover:text-stone-950"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-[3px] border border-stone-300 bg-white text-stone-700">
                      <Plus size={13} weight="bold" />
                    </span>
                    Your own colors
                  </button>

                  {customColorsOpen && (
                    <div className="mt-3 space-y-3 rounded-lg border border-stone-300/90 bg-white/80 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-semibold tracking-wider text-stone-500 uppercase">
                          Paper stock
                        </span>
                        <button
                          type="button"
                          onClick={shuffleCustomColors}
                          className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 hover:border-stone-600"
                        >
                          <Shuffle size={12} weight="bold" />
                          Shuffle
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {CUSTOM_PAPER_SWATCHES.map((s) => (
                          <button
                            key={s.hex}
                            type="button"
                            title={s.name}
                            onClick={() =>
                              setConfig((prev) => ({
                                ...prev,
                                customColors: {
                                  ...prev.customColors,
                                  enabled: true,
                                  paper: s.hex,
                                },
                              }))
                            }
                            className={`h-6 w-6 rounded-full border transition ${
                              config.customColors.enabled &&
                              config.customColors.paper === s.hex
                                ? "scale-110 border-stone-950 ring-2 ring-stone-950/20"
                                : "border-black/20"
                            }`}
                            style={{ backgroundColor: s.hex }}
                          />
                        ))}
                      </div>

                      <div className="font-mono text-[10px] font-semibold tracking-wider text-stone-500 uppercase">
                        Bar ink
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {CUSTOM_INK_SWATCHES.map((s) => (
                          <button
                            key={s.hex}
                            type="button"
                            title={s.name}
                            onClick={() =>
                              setConfig((prev) => ({
                                ...prev,
                                customColors: {
                                  ...prev.customColors,
                                  enabled: true,
                                  ink: s.hex,
                                },
                              }))
                            }
                            className={`h-6 w-6 rounded-full border transition ${
                              config.customColors.enabled &&
                              config.customColors.ink === s.hex
                                ? "scale-110 border-stone-950 ring-2 ring-stone-950/20"
                                : "border-black/20"
                            }`}
                            style={{ backgroundColor: s.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Visual toggles */}
              <div className="divide-y divide-stone-200/80 rounded-lg border border-stone-200 bg-white/70 px-3.5 py-1">
                <ToggleRow
                  label="Worn paper texture"
                  checked={config.showDistress}
                  onChange={(v) => updateConfig("showDistress", v)}
                />
                <ToggleRow
                  label="Split paces"
                  checked={config.showSplitPaces}
                  onChange={(v) => updateConfig("showSplitPaces", v)}
                />
                <div className="py-1.5">
                  <ToggleRow
                    label="Highlight fastest split"
                    checked={config.highlightFastest}
                    onChange={(v) => updateConfig("highlightFastest", v)}
                  />
                  {config.highlightFastest && (
                    <div className="mt-1.5 flex items-center gap-2 pb-1">
                      <span className="font-mono text-[10px] text-stone-500 uppercase">
                        Accent
                      </span>
                      <div className="flex items-center gap-1.5">
                        {FASTEST_ACCENT_SWATCHES.map((s) => (
                          <button
                            key={s.hex}
                            type="button"
                            title={s.name}
                            onClick={() =>
                              updateConfig("fastestAccentOverride", s.hex)
                            }
                            className={`h-4 w-4 rounded-full border transition ${
                              effectiveTheme.accent === s.hex
                                ? "scale-110 border-stone-950 ring-2 ring-stone-950/25"
                                : "border-black/20"
                            }`}
                            style={{ backgroundColor: s.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <ToggleRow
                  label="Trace GPS course line"
                  checked={config.showCourseLine && hasGpsPoints}
                  disabled={!hasGpsPoints}
                  onChange={(v) => updateConfig("showCourseLine", v)}
                />
              </div>
            </div>

            {/* STEP 6: PRINT SIZE */}
            <div className="space-y-3 border-t border-stone-200/80 pt-6">
              <h2 className="flex items-center gap-2 text-sm font-bold text-stone-950">
                <span className="font-mono text-xs font-bold text-[#EE4722]">6</span>
                Print size
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {POSTER_SIZE_LIST.map((size) => {
                  const selected = config.sizeId === size.id;
                  return (
                    <button
                      key={size.id}
                      type="button"
                      onClick={() => updateConfig("sizeId", size.id as PosterSizeId)}
                      className={`rounded-md border px-3 py-2.5 text-left transition ${
                        selected
                          ? "border-stone-950 bg-stone-950 text-stone-50"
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
            <div className="space-y-3 border-t border-stone-200/80 pt-6">
              <div className="flex items-center justify-between text-xs text-stone-600">
                <span className="font-semibold text-stone-900">Export print-ready file</span>
                <span className="font-mono text-[11px]">
                  300 DPI · {activeSize.pxWidth300}×{activeSize.pxHeight300} px
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={() => void handleExportPng()}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-stone-950 px-4 py-3 text-sm font-bold text-white transition hover:bg-stone-800 disabled:opacity-60"
                >
                  {isExporting === "png" ? (
                    <DownloadSimple size={17} weight="bold" className="animate-bounce" />
                  ) : (
                    <ImageIcon size={17} weight="bold" />
                  )}
                  {isExporting === "png" ? "Rendering PNG..." : "Download PNG"}
                </button>
                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={() => void handleExportPdf()}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-stone-900 bg-white px-4 py-3 text-sm font-bold text-stone-950 transition hover:bg-stone-100 disabled:opacity-60"
                >
                  <FilePdf size={17} weight="bold" />
                  {isExporting === "pdf" ? "Building PDF..." : "Download PDF"}
                </button>
              </div>

              {exportStatus && (
                <p className="font-mono text-xs text-stone-600">{exportStatus}</p>
              )}

              {/* Order a physical print placeholder */}
              <div className="rounded-lg border border-stone-300/80 bg-white/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-stone-900">
                    <Package size={15} weight="bold" className="text-stone-600" />
                    Order a framed or unframed print
                  </span>
                  <span className="rounded bg-stone-200 px-2 py-0.5 font-mono text-[10px] font-semibold text-stone-700 uppercase">
                    Coming soon
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-stone-500">
                  Direct museum-grade giclée printing & oak framing will live here later. Download the 300 DPI PNG or PDF above for any print shop today.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
