"use client";

import React, { useId } from "react";
import { buildCourseSvgPath } from "@/lib/geo";
import { POSTER_SIZES, resolveEffectiveTheme } from "@/lib/posterConfig";
import {
  estimateTextWidth,
  fitHeadlineFontSize,
  FINISH_TIME_EM_PER_CHAR,
} from "@/lib/posterLayout";
import {
  formatDuration,
  formatPace,
  formatSignedDelta,
  parseChipTimeInput,
} from "@/lib/splits";
import type { ParsedActivity, PosterConfig, SplitsSummary } from "@/lib/types";

interface SplitsPosterSvgProps {
  activity: ParsedActivity;
  summary: SplitsSummary;
  config: PosterConfig;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  className?: string;
}

function extractYearFromDate(dateStr: string): string {
  const match = /\b(19|20)\d{2}\b/.exec(dateStr);
  return match ? match[0] : "";
}

function stripTrailingYear(raceName: string, year: string): string {
  if (!year) return raceName.trim();
  const re = new RegExp(`\\s*${year}\\s*$`);
  const stripped = raceName.trim().replace(re, "").trim();
  return stripped || raceName.trim();
}

function shortRaceLabel(raceName: string, location: string, year: string): string {
  const city = location ? location.split(",")[0].trim() : "";
  const base =
    city && !city.includes("°")
      ? city
      : stripTrailingYear(raceName || "Race", year).replace(/\s+Marathon$/i, "");
  return year ? `${base} · ${year}` : base;
}

export function SplitsPosterSvg({
  activity,
  summary,
  config,
  svgRef,
  className,
}: SplitsPosterSvgProps) {
  const uid = useId().replace(/:/g, "");
  const theme = resolveEffectiveTheme(
    config.themeId,
    config.customColors,
    config.fastestAccentOverride,
  );
  const size = POSTER_SIZES[config.sizeId];

  const vbWidth = 1000;
  const vbHeight = Math.round((size.heightIn / size.widthIn) * vbWidth);
  const padX = 72;
  const contentW = vbWidth - padX * 2;

  const year = extractYearFromDate(config.raceDate);
  const raceBase = stripTrailingYear(config.raceName || "UNTITLED RACE", year);
  const displayHeadline =
    raceBase.length > 26 ? `${raceBase.slice(0, 25)}…` : raceBase;

  const chipTimeSec = parseChipTimeInput(config.chipTimeInput);
  const finalTimeSec = chipTimeSec !== null ? chipTimeSec : summary.activeTotalTimeSec;
  const finalTimeLabel =
    finalTimeSec > 0
      ? formatDuration(finalTimeSec, finalTimeSec >= 3600)
      : "--:--:--";

  // Splits layout: the headline shares its row with the right-aligned finish time,
  // so size it to the space left of the time instead of a fixed size.
  const splitsFinishTimeWidth = estimateTextWidth(finalTimeLabel, 68, FINISH_TIME_EM_PER_CHAR);
  const splitsHeadlineFontSize = fitHeadlineFontSize(
    displayHeadline.toUpperCase(),
    contentW - splitsFinishTimeWidth - 36,
  );

  const timeSourceBadge =
    chipTimeSec !== null
      ? "CHIP TIME"
      : summary.timeMode === "moving"
        ? "MOVING TIME"
        : "ELAPSED TIME";

  const pauseNote =
    chipTimeSec === null && summary.pauseCount > 0
      ? ` · ${summary.pauseCount} ${summary.pauseCount === 1 ? "PAUSE" : "PAUSES"}`
      : "";

  const splits = summary.splits;
  const splitCount = Math.max(1, splits.length);

  const validPaces = splits
    .map((s) => s.paceSecPerUnit)
    .filter((p) => Number.isFinite(p) && p > 0);
  const minPace = validPaces.length > 0 ? Math.min(...validPaces) : 300;
  const maxPace = validPaces.length > 0 ? Math.max(...validPaces) : 600;
  const paceRange = Math.max(12, maxPace - minPace);

  const fastestSplit =
    summary.fastestSplitIndex !== null
      ? splits.find((s) => s.index === summary.fastestSplitIndex) ?? null
      : null;
  const slowestSplit =
    summary.slowestSplitIndex !== null
      ? splits.find((s) => s.index === summary.slowestSplitIndex) ?? null
      : null;

  const strategyLabel =
    summary.splitStrategy === "negative"
      ? `NEGATIVE ${formatSignedDelta(summary.halfSplitDeltaSec ?? 0)}`
      : summary.splitStrategy === "positive"
        ? `POSITIVE ${formatSignedDelta(summary.halfSplitDeltaSec ?? 0)}`
        : summary.splitStrategy === "even"
          ? "EVEN SPLIT"
          : "";

  const courseBoxW = 148;
  const courseBoxH = 92;
  const courseData = config.showCourseLine
    ? buildCourseSvgPath(activity.points, courseBoxW, courseBoxH, 10, 200)
    : null;

  const displayFont =
    "var(--font-poster-display), 'Barlow Condensed', 'Arial Narrow', Impact, sans-serif";
  const grotesqueFont =
    "var(--font-poster-grotesque), 'Archivo', 'Helvetica Neue', Arial, sans-serif";
  const sansFont =
    "var(--font-ui-sans), 'Plus Jakarta Sans', system-ui, sans-serif";
  const monoFont =
    "var(--font-poster-mono), 'IBM Plex Mono', ui-monospace, monospace";

  // ── SKYLINE (VERTICAL HALFTONE BARS) GEOMETRY ──
  const skyBaselineY = vbHeight - 164;
  const skyMaxBarH = vbHeight - 485;
  const skyMinBarH = Math.max(140, skyMaxBarH * 0.36);
  const colPitch = contentW / splitCount;
  const colGap = Math.max(2.5, Math.min(9, colPitch * 0.22));
  const colW = Math.max(6, colPitch - colGap);

  // Faster pace (lower seconds/unit) -> taller bar in Skyline view
  const paceToSkyHeight = (pace: number): number => {
    if (!Number.isFinite(pace) || pace <= 0) return skyMinBarH;
    const speedNorm = (maxPace - pace) / paceRange; // 0 = slowest, 1 = fastest
    return skyMinBarH + Math.max(0, Math.min(1, speedNorm)) * (skyMaxBarH - skyMinBarH);
  };

  // ── HORIZONTAL SPLITS GEOMETRY ──
  const hChartHeaderY = 338;
  const hChartTopY = 368;
  const hFooterTopY = vbHeight - 178;
  const hChartBottomY = hFooterTopY - 26;
  const hChartAvailH = Math.max(220, hChartBottomY - hChartTopY);
  const hRowPitch = hChartAvailH / splitCount;
  const hBarH = Math.max(6, Math.min(24, hRowPitch * 0.66));
  const hRowFont = Math.max(10, Math.min(17.5, hRowPitch * 0.66));
  const hLabelW = 68;
  const hPaceW = config.showSplitPaces ? 92 : 12;
  const hBarX = padX + hLabelW;
  const hBarMaxW = contentW - hLabelW - hPaceW;

  const hScaleMin = Math.max(0, minPace - paceRange * 0.85);
  const hScaleMax = maxPace + paceRange * 0.12;
  const paceToHorizW = (pace: number): number => {
    if (!Number.isFinite(pace) || pace <= 0) return hBarMaxW * 0.3;
    const norm = (pace - hScaleMin) / Math.max(1, hScaleMax - hScaleMin);
    return Math.max(hBarMaxW * 0.22, Math.min(hBarMaxW, norm * hBarMaxW));
  };

  const avgHorizX =
    summary.averagePaceSecPerUnit > 0
      ? hBarX + paceToHorizW(summary.averagePaceSecPerUnit)
      : null;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      role="img"
      aria-label={`${config.raceName || "Race"} splits poster for ${config.runnerName || "Runner"}`}
      className={className}
      data-testid="splits-poster-svg"
      data-size={config.sizeId}
      data-theme={config.themeId}
      data-style={config.styleId}
    >
      <defs>
        {/* Subtle aged paper vignette */}
        <radialGradient id={`paper-grad-${uid}`} cx="50%" cy="40%" r="74%">
          <stop offset="0%" stopColor={theme.paper} />
          <stop offset="100%" stopColor={theme.paperEdge} />
        </radialGradient>

        {/* Left-to-right 2-stop ink gradient across bars */}
        <linearGradient
          id={`bar-grad-x-${uid}`}
          x1={padX}
          y1="0"
          x2={vbWidth - padX}
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={theme.barStart} />
          <stop offset="100%" stopColor={theme.barEnd} />
        </linearGradient>

        {/* Top-to-bottom 2-stop ink gradient for horizontal splits */}
        <linearGradient
          id={`bar-grad-y-${uid}`}
          x1="0"
          y1={hChartTopY}
          x2="0"
          y2={hChartBottomY}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={theme.barStart} />
          <stop offset="100%" stopColor={theme.barEnd} />
        </linearGradient>

        {/* Vertical solid-to-transparent fade for Skyline lower bar body */}
        <linearGradient id={`sky-solid-mask-grad-${uid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="30%" stopColor="#ffffff" stopOpacity="0.96" />
          <stop offset="58%" stopColor="#ffffff" stopOpacity="0.18" />
          <stop offset="78%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>

        {/* Vertical halftone dot dissolve fade for Skyline upper bar body */}
        <linearGradient id={`sky-dots-fade-${uid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="52%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="82%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
        </linearGradient>

        {/* Horizontal solid-to-halftone fade for Splits bars */}
        <linearGradient id={`horiz-solid-fade-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="48%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="76%" stopColor="#ffffff" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>

        <linearGradient id={`horiz-dots-fade-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="68%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="92%" stopColor="#ffffff" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.1" />
        </linearGradient>

        {/* Crisp screenprint halftone dot pattern (used inside bar masks) */}
        <pattern
          id={`bar-dots-pat-${uid}`}
          width="5.2"
          height="5.2"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="1.4" cy="1.4" r="1.18" fill="#ffffff" />
          <circle cx="4.0" cy="4.0" r="1.02" fill="#ffffff" />
        </pattern>

        {/* Mask combining solid base + halftone dot fade (Skyline vertical) */}
        <mask
          id={`sky-bar-mask-${uid}`}
          maskContentUnits="objectBoundingBox"
        >
          <rect x="0" y="0" width="1" height="1" fill={`url(#sky-solid-mask-grad-${uid})`} />
        </mask>

        <mask
          id={`sky-dots-mask-${uid}`}
          maskContentUnits="objectBoundingBox"
        >
          <rect x="0" y="0" width="1" height="1" fill={`url(#sky-dots-fade-${uid})`} />
        </mask>

        {/* Global halftone dot screen mask in userSpaceOnUse */}
        <mask id={`global-dot-screen-${uid}`} maskUnits="userSpaceOnUse" x="0" y="0" width={vbWidth} height={vbHeight}>
          <rect x="0" y="0" width={vbWidth} height={vbHeight} fill={`url(#bar-dots-pat-${uid})`} />
        </mask>

        {/* Horizontal solid & dot masks */}
        <mask
          id={`horiz-solid-mask-${uid}`}
          maskContentUnits="objectBoundingBox"
        >
          <rect x="0" y="0" width="1" height="1" fill={`url(#horiz-solid-fade-${uid})`} />
        </mask>
        <mask
          id={`horiz-dots-mask-${uid}`}
          maskContentUnits="objectBoundingBox"
        >
          <rect x="0" y="0" width="1" height="1" fill={`url(#horiz-dots-fade-${uid})`} />
        </mask>

        {/* Subtle ambient paper halftone */}
        <pattern
          id={`bg-halftone-${uid}`}
          width="11"
          height="11"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(25)"
        >
          <circle
            cx="3"
            cy="3"
            r="0.9"
            fill={theme.halftoneColor}
            fillOpacity={theme.halftoneOpacity}
          />
        </pattern>

        {/* Worn paper distress grain */}
        <filter id={`distress-${uid}`} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.68"
            numOctaves="3"
            seed="23"
            stitchTiles="stitch"
            result="noise"
          />
          <feColorMatrix type="saturate" values="0" in="noise" result="mono" />
          <feComponentTransfer in="mono" result="soft">
            <feFuncA type="linear" slope="0.09" />
          </feComponentTransfer>
          <feBlend mode="multiply" in="SourceGraphic" in2="soft" />
        </filter>
      </defs>

      {/* PAPER BACKGROUND */}
      <rect
        x="0"
        y="0"
        width={vbWidth}
        height={vbHeight}
        fill={`url(#paper-grad-${uid})`}
      />
      {config.showDistress && (
        <>
          <rect
            x="0"
            y="0"
            width={vbWidth}
            height={vbHeight}
            fill={`url(#bg-halftone-${uid})`}
          />
          <rect
            x="0"
            y="0"
            width={vbWidth}
            height={vbHeight}
            fill="transparent"
            filter={`url(#distress-${uid})`}
          />
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* STYLE 1: SKYLINE (VERTICAL HALFTONE-FADE COLUMNS)               */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {config.styleId === "skyline" ? (
        <g>
          {/* BIG TOP-LEFT FINISH TIME */}
          <text
            x={padX}
            y={176}
            fill={theme.ink}
            fontFamily={grotesqueFont}
            fontSize="112"
            fontWeight="800"
            letterSpacing="-4.5"
            data-testid="poster-final-time"
          >
            {finalTimeLabel}
          </text>

          {/* RUNNER NAME (LEFT) & RACE · YEAR (RIGHT) */}
          <text
            x={padX + 2}
            y={224}
            fill={theme.accent}
            fontFamily={sansFont}
            fontSize="26"
            fontWeight="600"
            letterSpacing="-0.2"
          >
            {config.runnerName || "Runner Name"}
          </text>

          <text
            x={vbWidth - padX}
            y={224}
            textAnchor="end"
            fill={theme.ink}
            fontFamily={sansFont}
            fontSize="24"
            fontWeight="500"
            letterSpacing="0.2"
          >
            {shortRaceLabel(config.raceName, config.raceLocation, year)}
          </text>

          {/* OPTIONAL GPS COURSE LINE (TOP-RIGHT ABOVE RACE · YEAR) */}
          {courseData && (
            <g transform={`translate(${vbWidth - padX - courseBoxW}, 84)`}>
              <path
                d={courseData.pathD}
                fill="none"
                stroke={theme.ink}
                strokeOpacity="0.65"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={courseData.start.x}
                cy={courseData.start.y}
                r="3.8"
                fill={theme.paper}
                stroke={theme.ink}
                strokeWidth="2"
              />
              <circle
                cx={courseData.end.x}
                cy={courseData.end.y}
                r="4"
                fill={theme.accent}
              />
            </g>
          )}

          {/* VERTICAL HALFTONE-FADE COLUMNS */}
          <g>
            {/* Layer A: Halftone dot-screen upper bodies (masked globally by dot screen) */}
            <g mask={`url(#global-dot-screen-${uid})`}>
              {splits.map((split, idx) => {
                const barH = paceToSkyHeight(split.paceSecPerUnit);
                const x = padX + idx * colPitch + colGap / 2;
                const y = skyBaselineY - barH;
                const isFastest =
                  config.highlightFastest && split.index === summary.fastestSplitIndex;
                return (
                  <rect
                    key={`dot-${split.index}`}
                    x={x}
                    y={y}
                    width={colW}
                    height={barH}
                    fill={isFastest ? theme.accent : `url(#bar-grad-x-${uid})`}
                    mask={`url(#sky-dots-mask-${uid})`}
                    fillOpacity={split.isPartial ? 0.78 : 1}
                  />
                );
              })}
            </g>

            {/* Layer B: Solid lower base fading smoothly into the halftone dots */}
            {splits.map((split, idx) => {
              const barH = paceToSkyHeight(split.paceSecPerUnit);
              const x = padX + idx * colPitch + colGap / 2;
              const y = skyBaselineY - barH;
              const isFastest =
                config.highlightFastest && split.index === summary.fastestSplitIndex;
              const isHalfway = split.index === summary.halfwaySplitIndex;

              return (
                <g key={`solid-${split.index}`}>
                  <rect
                    x={x}
                    y={y}
                    width={colW}
                    height={barH}
                    fill={isFastest ? theme.accent : `url(#bar-grad-x-${uid})`}
                    mask={`url(#sky-bar-mask-${uid})`}
                    fillOpacity={split.isPartial ? 0.78 : 1}
                  />

                  {/* FASTEST label floating above fastest column */}
                  {isFastest && (
                    <text
                      x={x + colW / 2}
                      y={y - 12}
                      textAnchor="middle"
                      fill={theme.accent}
                      fontFamily={monoFont}
                      fontSize="11.5"
                      fontWeight="700"
                      letterSpacing="1.6"
                    >
                      FASTEST
                    </text>
                  )}

                  {/* Subtle halfway marker tick at base */}
                  {isHalfway && (
                    <g>
                      <line
                        x1={x + colW / 2}
                        y1={skyBaselineY - barH - 6}
                        x2={x + colW / 2}
                        y2={skyBaselineY}
                        stroke={theme.ink}
                        strokeOpacity="0.28"
                        strokeWidth="1"
                        strokeDasharray="3 4"
                      />
                      <circle
                        cx={x + colW / 2}
                        cy={skyBaselineY + 1}
                        r="3"
                        fill={theme.accent}
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* BASELINE RULE */}
          <line
            x1={padX}
            y1={skyBaselineY + 10}
            x2={vbWidth - padX}
            y2={skyBaselineY + 10}
            stroke={theme.ruleColor}
            strokeWidth="1.2"
          />

          {/* SPLIT NUMBERS & PACES UNDER BASELINE */}
          {splits.map((split, idx) => {
            const cx = padX + idx * colPitch + colGap / 2 + colW / 2;
            const isFastest =
              config.highlightFastest && split.index === summary.fastestSplitIndex;
            const compactLabel = split.isPartial
              ? summary.totalDistanceInUnit.toFixed(1)
              : split.label;
            const labelSize = splitCount > 32 ? 8.5 : splitCount > 22 ? 10 : 12;
            const paceSize = splitCount > 32 ? 7.5 : splitCount > 22 ? 8.8 : 11;

            return (
              <g key={`lbl-${split.index}`}>
                <text
                  x={cx}
                  y={skyBaselineY + 30}
                  textAnchor="middle"
                  fill={isFastest ? theme.accent : theme.ink}
                  fontFamily={monoFont}
                  fontSize={labelSize}
                  fontWeight={isFastest ? "700" : "500"}
                >
                  {compactLabel}
                </text>
                {config.showSplitPaces && (
                  <text
                    x={cx}
                    y={skyBaselineY + 46}
                    textAnchor="middle"
                    fill={isFastest ? theme.accent : theme.inkMuted}
                    fontFamily={monoFont}
                    fontSize={paceSize}
                    fontWeight="400"
                  >
                    {summary.hasTimestamps || finalTimeSec > 0
                      ? formatPace(split.paceSecPerUnit)
                      : "--"}
                  </text>
                )}
              </g>
            );
          })}

          {/* FOOTER METADATA (LEFT) & ORIGINAL SPLITPRESS MARK (RIGHT) */}
          <text
            x={padX}
            y={vbHeight - 80}
            fill={theme.ink}
            fontFamily={monoFont}
            fontSize="12.5"
            fontWeight="600"
            letterSpacing="1.6"
          >
            {[
              displayHeadline.toUpperCase(),
              config.raceDate?.toUpperCase(),
              `${summary.totalDistanceInUnit.toFixed(2)} ${summary.unit.toUpperCase()}`,
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </text>
          <text
            x={padX}
            y={vbHeight - 56}
            fill={theme.inkMuted}
            fontFamily={monoFont}
            fontSize="11.5"
            fontWeight="500"
            letterSpacing="1.4"
            data-testid="poster-time-source"
          >
            {[
              `AVG PACE ${summary.averagePaceSecPerUnit > 0 ? `${formatPace(summary.averagePaceSecPerUnit)}/${summary.unit.toUpperCase()}` : "--:--"}`,
              `${timeSourceBadge}${pauseNote}`,
              strategyLabel,
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </text>

          {/* Original SplitPress 3-bar registration mark */}
          <g transform={`translate(${vbWidth - padX - 46}, ${vbHeight - 92})`}>
            <rect x="0" y="16" width="11" height="24" rx="1.5" fill={theme.ink} />
            <rect x="17" y="6" width="11" height="34" rx="1.5" fill={theme.ink} />
            <rect x="34" y="0" width="11" height="40" rx="1.5" fill={theme.accent} />
          </g>
        </g>
      ) : (
        /* ════════════════════════════════════════════════════════════════ */
        /* STYLE 2: SPLITS (HORIZONTAL HALFTONE-FADE BARS)                  */
        /* ════════════════════════════════════════════════════════════════ */
        <g>
          {/* MASTHEAD EYEBROW */}
          <text
            x={padX}
            y={72}
            fill={theme.inkMuted}
            fontFamily={monoFont}
            fontSize="13"
            fontWeight="600"
            letterSpacing="2"
          >
            {[config.raceLocation?.toUpperCase(), config.raceDate?.toUpperCase()]
              .filter(Boolean)
              .join("  ·  ") || "RACE SPLIT RECORD"}
          </text>
          <text
            x={vbWidth - padX}
            y={72}
            textAnchor="end"
            fill={theme.inkMuted}
            fontFamily={monoFont}
            fontSize="13"
            fontWeight="600"
            letterSpacing="1.8"
          >
            {`${summary.totalDistanceInUnit.toFixed(2)} ${summary.unit.toUpperCase()}  ·  ${summary.distanceSource === "device" ? "WATCH" : "GPS"}`}
          </text>

          <line
            x1={padX}
            y1={88}
            x2={vbWidth - padX}
            y2={88}
            stroke={theme.ink}
            strokeWidth="2"
          />

          {/* HEADLINE + FINISH TIME */}
          <text
            x={padX}
            y={170}
            fill={theme.ink}
            fontFamily={displayFont}
            fontSize={splitsHeadlineFontSize}
            fontWeight="800"
            letterSpacing="1"
          >
            {displayHeadline.toUpperCase()}
          </text>
          <text
            x={padX}
            y={216}
            fill={theme.accent}
            fontFamily={sansFont}
            fontSize="24"
            fontWeight="600"
          >
            {`${config.runnerName || "Runner Name"}${year ? `  ·  ${year}` : ""}`}
          </text>

          {/* RIGHT: FINISH TIME + BADGE */}
          <text
            x={vbWidth - padX}
            y={168}
            textAnchor="end"
            fill={theme.ink}
            fontFamily={grotesqueFont}
            fontSize="68"
            fontWeight="800"
            letterSpacing="-2.5"
            data-testid="poster-final-time"
          >
            {finalTimeLabel}
          </text>
          <text
            x={vbWidth - padX}
            y={202}
            textAnchor="end"
            fill={theme.inkMuted}
            fontFamily={monoFont}
            fontSize="12"
            fontWeight="600"
            letterSpacing="1.8"
            data-testid="poster-time-source"
          >
            {`${timeSourceBadge}${pauseNote}`}
          </text>

          {/* OPTIONAL COMPACT COURSE LINE */}
          {courseData && (
            <g transform={`translate(${vbWidth - padX - courseBoxW}, 220)`}>
              <path
                d={courseData.pathD}
                fill="none"
                stroke={theme.ink}
                strokeOpacity="0.6"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={courseData.start.x} cy={courseData.start.y} r="3.5" fill={theme.ink} />
              <circle cx={courseData.end.x} cy={courseData.end.y} r="3.8" fill={theme.accent} />
            </g>
          )}

          {/* CHART HEADERS */}
          <line
            x1={padX}
            y1={hChartHeaderY - 22}
            x2={vbWidth - padX}
            y2={hChartHeaderY - 22}
            stroke={theme.ruleColor}
            strokeWidth="1"
          />
          <text
            x={padX}
            y={hChartHeaderY}
            fill={theme.inkMuted}
            fontFamily={monoFont}
            fontSize="11.5"
            fontWeight="600"
            letterSpacing="1.8"
          >
            {summary.unit === "mi" ? "MILE" : "KM"}
          </text>
          <text
            x={hBarX}
            y={hChartHeaderY}
            fill={theme.inkMuted}
            fontFamily={monoFont}
            fontSize="11.5"
            fontWeight="600"
            letterSpacing="1.8"
          >
            {`PACE PROFILE (/${summary.unit.toUpperCase()})`}
          </text>
          {config.showSplitPaces && (
            <text
              x={vbWidth - padX}
              y={hChartHeaderY}
              textAnchor="end"
              fill={theme.inkMuted}
              fontFamily={monoFont}
              fontSize="11.5"
              fontWeight="600"
              letterSpacing="1.8"
            >
              PACE
            </text>
          )}

          {/* AVERAGE PACE GUIDE */}
          {avgHorizX !== null && (
            <g>
              <line
                x1={avgHorizX}
                y1={hChartTopY - 4}
                x2={avgHorizX}
                y2={hChartBottomY + 4}
                stroke={theme.accent}
                strokeWidth="1.2"
                strokeDasharray="4 4"
                strokeOpacity="0.6"
              />
              <text
                x={Math.min(hBarX + hBarMaxW - 6, avgHorizX + 6)}
                y={hChartTopY - 8}
                fill={theme.accent}
                fontFamily={monoFont}
                fontSize="10"
                fontWeight="600"
              >
                {`AVG ${formatPace(summary.averagePaceSecPerUnit)}`}
              </text>
            </g>
          )}

          {/* HORIZONTAL HALFTONE-FADE BARS */}
          <g mask={`url(#global-dot-screen-${uid})`}>
            {splits.map((split, idx) => {
              const yCenter = hChartTopY + idx * hRowPitch + hRowPitch / 2;
              const barY = yCenter - hBarH / 2;
              const barW = paceToHorizW(split.paceSecPerUnit);
              const isFastest =
                config.highlightFastest && split.index === summary.fastestSplitIndex;
              return (
                <rect
                  key={`hdot-${split.index}`}
                  x={hBarX}
                  y={barY}
                  width={barW}
                  height={hBarH}
                  rx={1.5}
                  fill={isFastest ? theme.accent : `url(#bar-grad-y-${uid})`}
                  mask={`url(#horiz-dots-mask-${uid})`}
                  fillOpacity={split.isPartial ? 0.75 : 1}
                />
              );
            })}
          </g>

          {splits.map((split, idx) => {
            const yCenter = hChartTopY + idx * hRowPitch + hRowPitch / 2;
            const barY = yCenter - hBarH / 2;
            const barW = paceToHorizW(split.paceSecPerUnit);
            const isFastest =
              config.highlightFastest && split.index === summary.fastestSplitIndex;
            const isHalfway = split.index === summary.halfwaySplitIndex;

            return (
              <g key={`hrow-${split.index}`}>
                {isHalfway && (
                  <g>
                    <line
                      x1={padX}
                      y1={yCenter - hRowPitch / 2}
                      x2={vbWidth - padX}
                      y2={yCenter - hRowPitch / 2}
                      stroke={theme.accent}
                      strokeWidth="1.1"
                      strokeDasharray="5 4"
                    />
                    <text
                      x={hBarX + hBarMaxW - 2}
                      y={yCenter - hRowPitch / 2 - 3}
                      textAnchor="end"
                      fill={theme.accent}
                      fontFamily={monoFont}
                      fontSize="9.5"
                      fontWeight="700"
                      letterSpacing="1.4"
                    >
                      HALFWAY
                    </text>
                  </g>
                )}

                <text
                  x={padX}
                  y={yCenter + hRowFont * 0.35}
                  fill={isFastest ? theme.accent : theme.ink}
                  fontFamily={monoFont}
                  fontSize={split.isPartial ? Math.max(9.5, hRowFont * 0.85) : hRowFont}
                  fontWeight={isFastest ? "700" : "500"}
                >
                  {split.label}
                </text>

                <rect
                  x={hBarX}
                  y={barY}
                  width={barW}
                  height={hBarH}
                  rx={1.5}
                  fill={isFastest ? theme.accent : `url(#bar-grad-y-${uid})`}
                  mask={`url(#horiz-solid-mask-${uid})`}
                  fillOpacity={split.isPartial ? 0.75 : 1}
                />

                {isFastest && barW < hBarMaxW - 72 && (
                  <text
                    x={hBarX + barW + 8}
                    y={yCenter + hRowFont * 0.32}
                    fill={theme.accent}
                    fontFamily={monoFont}
                    fontSize={Math.max(9, hRowFont * 0.75)}
                    fontWeight="700"
                    letterSpacing="1.4"
                  >
                    FASTEST
                  </text>
                )}

                {config.showSplitPaces && (
                  <text
                    x={vbWidth - padX}
                    y={yCenter + hRowFont * 0.35}
                    textAnchor="end"
                    fill={isFastest ? theme.accent : theme.ink}
                    fontFamily={monoFont}
                    fontSize={hRowFont}
                    fontWeight={isFastest ? "700" : "500"}
                  >
                    {summary.hasTimestamps || finalTimeSec > 0
                      ? formatPace(split.paceSecPerUnit)
                      : "--:--"}
                  </text>
                )}
              </g>
            );
          })}

          {/* FOOTER TELEMETRY */}
          <line
            x1={padX}
            y1={hFooterTopY}
            x2={vbWidth - padX}
            y2={hFooterTopY}
            stroke={theme.ink}
            strokeWidth="2"
          />

          {[
            {
              label: "AVG PACE",
              value:
                summary.averagePaceSecPerUnit > 0
                  ? `${formatPace(summary.averagePaceSecPerUnit)} /${summary.unit.toUpperCase()}`
                  : "--:--",
            },
            {
              label: "FASTEST / SLOWEST",
              value:
                fastestSplit && slowestSplit
                  ? `${formatPace(fastestSplit.paceSecPerUnit)} · ${formatPace(slowestSplit.paceSecPerUnit)}`
                  : "--:--",
            },
            {
              label: "1ST / 2ND HALF",
              value:
                summary.firstHalfTimeSec !== null && summary.secondHalfTimeSec !== null
                  ? `${formatDuration(summary.firstHalfTimeSec)} · ${formatDuration(summary.secondHalfTimeSec)}`
                  : "--:--",
            },
            {
              label: "SPLIT STRATEGY",
              value: strategyLabel || "—",
            },
          ].map((stat, idx) => {
            const col = contentW / 4;
            const x = padX + idx * col;
            return (
              <g key={stat.label}>
                <text
                  x={x}
                  y={hFooterTopY + 34}
                  fill={theme.inkMuted}
                  fontFamily={monoFont}
                  fontSize="11"
                  fontWeight="600"
                  letterSpacing="1.6"
                >
                  {stat.label}
                </text>
                <text
                  x={x}
                  y={hFooterTopY + 68}
                  fill={
                    idx === 3 && summary.splitStrategy === "negative"
                      ? theme.accent
                      : theme.ink
                  }
                  fontFamily={displayFont}
                  fontSize="28"
                  fontWeight="700"
                >
                  {stat.value}
                </text>
              </g>
            );
          })}

          <text
            x={padX}
            y={vbHeight - 44}
            fill={theme.inkMuted}
            fontFamily={monoFont}
            fontSize="11"
            letterSpacing="1.5"
          >
            {`SPLITPRESS ARCHIVAL EDITION  ·  ${size.label} (${size.dimensionsLabel})`}
          </text>
          <g transform={`translate(${vbWidth - padX - 36}, ${vbHeight - 64})`}>
            <rect x="0" y="10" width="8" height="16" rx="1" fill={theme.ink} />
            <rect x="12" y="4" width="8" height="22" rx="1" fill={theme.ink} />
            <rect x="24" y="0" width="8" height="26" rx="1" fill={theme.accent} />
          </g>
        </g>
      )}
    </svg>
  );
}
