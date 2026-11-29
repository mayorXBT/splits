"use client";

import React, { useId } from "react";
import { buildCourseSvgPath } from "@/lib/geo";
import { POSTER_SIZES, POSTER_THEMES } from "@/lib/posterConfig";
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

export function SplitsPosterSvg({
  activity,
  summary,
  config,
  svgRef,
  className,
}: SplitsPosterSvgProps) {
  const uid = useId().replace(/:/g, "");
  const theme = POSTER_THEMES[config.themeId];
  const size = POSTER_SIZES[config.sizeId];

  // Canonical SVG width = 1000; height matches the exact physical aspect ratio
  const vbWidth = 1000;
  const vbHeight = Math.round((size.heightIn / size.widthIn) * vbWidth);

  const padX = 64;
  const contentW = vbWidth - padX * 2;

  const year = extractYearFromDate(config.raceDate);
  const headlineBase = stripTrailingYear(config.raceName || "UNTITLED RACE", year).toUpperCase();
  const displayHeadline = headlineBase.length > 26 ? `${headlineBase.slice(0, 25)}…` : headlineBase;

  const chipTimeSec = parseChipTimeInput(config.chipTimeInput);
  const finalTimeSec = chipTimeSec !== null ? chipTimeSec : summary.activeTotalTimeSec;
  const finalTimeLabel =
    finalTimeSec > 0
      ? formatDuration(finalTimeSec, finalTimeSec >= 3600)
      : "--:--:--";

  const timeSourceBadge =
    chipTimeSec !== null
      ? "CHIP TIME"
      : summary.timeMode === "moving"
        ? "MOVING TIME"
        : "ELAPSED TIME";

  const pauseNote =
    chipTimeSec === null && summary.pauseCount > 0
      ? ` · ${summary.pauseCount} ${summary.pauseCount === 1 ? "PAUSE" : "PAUSES"} (${formatDuration(summary.totalPausedSec)})`
      : "";

  const distanceText = `${summary.totalDistanceInUnit.toFixed(2)} ${summary.unit.toUpperCase()}`;
  const distanceSourceText =
    summary.distanceSource === "device" ? "WATCH DISTANCE" : "GPS DISTANCE";

  // Course line projection
  const courseBoxW = 196;
  const courseBoxH = 128;
  const courseData = config.showCourseLine
    ? buildCourseSvgPath(activity.points, courseBoxW, courseBoxH, 12, 220)
    : null;

  // Vertical layout coordinates
  const mastheadY = 66;
  const headlineTopY = 102;
  const runnerBandY = 264;
  const chartHeaderY = 368;
  const chartTopY = 398;
  const footerHeight = 148;
  const footerTopY = vbHeight - footerHeight - 36;
  const chartBottomY = footerTopY - 26;
  const chartAvailH = Math.max(200, chartBottomY - chartTopY);

  const splits = summary.splits;
  const splitCount = Math.max(1, splits.length);
  const rowPitch = chartAvailH / splitCount;
  const barHeight = Math.max(5, Math.min(24, rowPitch * 0.64));
  const rowFontSize = Math.max(10.5, Math.min(18, rowPitch * 0.68));

  // Scale bar lengths by pace so differences are clearly visible
  const validPaces = splits
    .map((s) => s.paceSecPerUnit)
    .filter((p) => Number.isFinite(p) && p > 0);
  const minPace = validPaces.length > 0 ? Math.min(...validPaces) : 300;
  const maxPace = validPaces.length > 0 ? Math.max(...validPaces) : 600;
  const paceRange = Math.max(15, maxPace - minPace);
  // Anchor baseline below fastest split so even the fastest split has a bold readable bar (~42% width)
  const scaleMin = Math.max(0, minPace - paceRange * 0.85);
  const scaleMax = maxPace + paceRange * 0.1;

  const labelColW = 78;
  const paceColW = 106;
  const barAreaX = padX + labelColW;
  const barAreaW = contentW - labelColW - paceColW;

  const paceToBarWidth = (pace: number): number => {
    if (!Number.isFinite(pace) || pace <= 0) return barAreaW * 0.25;
    const norm = (pace - scaleMin) / Math.max(1, scaleMax - scaleMin);
    return Math.max(barAreaW * 0.18, Math.min(barAreaW, norm * barAreaW));
  };

  const avgBarX =
    summary.averagePaceSecPerUnit > 0
      ? barAreaX + paceToBarWidth(summary.averagePaceSecPerUnit)
      : null;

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
          : "—";

  const displayFont = "var(--font-poster-display), 'Barlow Condensed', 'Arial Narrow', Impact, sans-serif";
  const monoFont = "var(--font-poster-mono), 'IBM Plex Mono', ui-monospace, monospace";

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
    >
      <defs>
        {/* Aged paper vignette */}
        <radialGradient id={`paper-grad-${uid}`} cx="50%" cy="42%" r="72%">
          <stop offset="0%" stopColor={theme.paper} />
          <stop offset="100%" stopColor={theme.paperEdge} />
        </radialGradient>

        {/* Original 45-degree screenprint halftone dot pattern */}
        <pattern
          id={`halftone-${uid}`}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(28)"
        >
          <circle
            cx="2.5"
            cy="2.5"
            r="1.15"
            fill={theme.halftoneColor}
            fillOpacity={theme.halftoneOpacity}
          />
          <circle
            cx="7.5"
            cy="7.5"
            r="0.85"
            fill={theme.halftoneColor}
            fillOpacity={theme.halftoneOpacity * 0.72}
          />
        </pattern>

        {/* Denser halftone accent band for header backdrop */}
        <pattern
          id={`halftone-dense-${uid}`}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(28)"
        >
          <circle
            cx="3.5"
            cy="3.5"
            r="1.35"
            fill={theme.accent}
            fillOpacity={0.14}
          />
        </pattern>

        {/* Subtle tactile paper grain */}
        <filter id={`grain-${uid}`} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.72"
            numOctaves="3"
            seed="17"
            stitchTiles="stitch"
            result="noise"
          />
          <feColorMatrix
            type="saturate"
            values="0"
            in="noise"
            result="monoNoise"
          />
          <feComponentTransfer in="monoNoise" result="faintNoise">
            <feFuncA type="linear" slope="0.06" />
          </feComponentTransfer>
          <feBlend mode="multiply" in="SourceGraphic" in2="faintNoise" />
        </filter>
      </defs>

      {/* Base paper + halftone + archival frame */}
      <rect
        x="0"
        y="0"
        width={vbWidth}
        height={vbHeight}
        fill={`url(#paper-grad-${uid})`}
      />
      <rect
        x="0"
        y="0"
        width={vbWidth}
        height={vbHeight}
        fill={`url(#halftone-${uid})`}
      />
      <rect
        x="0"
        y="0"
        width={vbWidth}
        height={vbHeight}
        fill="transparent"
        filter={`url(#grain-${uid})`}
      />

      {/* Subtle decorative halftone accent band behind masthead */}
      <rect
        x={padX}
        y={headlineTopY - 6}
        width={contentW}
        height={146}
        fill={`url(#halftone-dense-${uid})`}
      />

      {/* Outer archival print border */}
      <rect
        x="26"
        y="26"
        width={vbWidth - 52}
        height={vbHeight - 52}
        fill="none"
        stroke={theme.ruleColor}
        strokeWidth="1.5"
      />

      {/* MASTHEAD EYEBROW */}
      <text
        x={padX}
        y={mastheadY}
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="14"
        fontWeight="600"
        letterSpacing="2.2"
      >
        {[config.raceLocation?.toUpperCase(), config.raceDate?.toUpperCase()]
          .filter(Boolean)
          .join("  ·  ") || "RACE SPLIT RECORD"}
      </text>
      <text
        x={vbWidth - padX}
        y={mastheadY}
        textAnchor="end"
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="14"
        fontWeight="600"
        letterSpacing="2"
      >
        {`${distanceText}  ·  ${distanceSourceText}`}
      </text>

      <line
        x1={padX}
        y1={mastheadY + 14}
        x2={vbWidth - padX}
        y2={mastheadY + 14}
        stroke={theme.ink}
        strokeWidth="2.5"
      />
      <line
        x1={padX}
        y1={mastheadY + 20}
        x2={vbWidth - padX}
        y2={mastheadY + 20}
        stroke={theme.ruleColor}
        strokeWidth="1"
      />

      {/* BIG HEADLINE: RACE NAME + YEAR */}
      <text
        x={padX}
        y={headlineTopY + 74}
        fill={theme.ink}
        fontFamily={displayFont}
        fontSize={displayHeadline.length > 18 ? "66" : "80"}
        fontWeight="800"
        letterSpacing="1.5"
      >
        {displayHeadline}
      </text>
      {year && (
        <text
          x={padX}
          y={headlineTopY + 132}
          fill={theme.accent}
          fontFamily={displayFont}
          fontSize="54"
          fontWeight="800"
          letterSpacing="3"
        >
          {year}
        </text>
      )}
      {!year && (
        <text
          x={padX}
          y={headlineTopY + 124}
          fill={theme.accent}
          fontFamily={monoFont}
          fontSize="16"
          fontWeight="600"
          letterSpacing="2.5"
        >
          OFFICIAL SPLIT SHEET
        </text>
      )}

      {/* OPTIONAL GPS COURSE LINE */}
      {courseData && (
        <g transform={`translate(${vbWidth - padX - courseBoxW}, ${headlineTopY + 4})`}>
          <rect
            x="0"
            y="0"
            width={courseBoxW}
            height={courseBoxH}
            fill={theme.paper}
            fillOpacity="0.65"
            stroke={theme.ruleColor}
            strokeWidth="1.2"
          />
          <path
            d={courseData.pathD}
            fill="none"
            stroke={theme.ink}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx={courseData.start.x}
            cy={courseData.start.y}
            r="4.2"
            fill={theme.paper}
            stroke={theme.ink}
            strokeWidth="2.2"
          />
          <circle
            cx={courseData.end.x}
            cy={courseData.end.y}
            r="4.5"
            fill={theme.accent}
          />
          <text
            x={courseBoxW - 8}
            y={courseBoxH - 7}
            textAnchor="end"
            fill={theme.inkMuted}
            fontFamily={monoFont}
            fontSize="9.5"
            fontWeight="600"
            letterSpacing="1.4"
          >
            GPS COURSE
          </text>
        </g>
      )}

      {/* RUNNER NAME & FINAL TIME BAND */}
      <line
        x1={padX}
        y1={runnerBandY - 12}
        x2={vbWidth - padX}
        y2={runnerBandY - 12}
        stroke={theme.ruleColor}
        strokeWidth="1.2"
      />
      <text
        x={padX}
        y={runnerBandY + 12}
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="12"
        fontWeight="600"
        letterSpacing="2"
      >
        ATHLETE
      </text>
      <text
        x={padX}
        y={runnerBandY + 56}
        fill={theme.ink}
        fontFamily={displayFont}
        fontSize="44"
        fontWeight="700"
        letterSpacing="1.5"
      >
        {(config.runnerName || "RUNNER NAME").toUpperCase()}
      </text>

      <text
        x={vbWidth - padX}
        y={runnerBandY + 12}
        textAnchor="end"
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="12"
        fontWeight="600"
        letterSpacing="2"
        data-testid="poster-time-source"
      >
        {`${timeSourceBadge}${pauseNote}`}
      </text>
      <text
        x={vbWidth - padX}
        y={runnerBandY + 60}
        textAnchor="end"
        fill={theme.ink}
        fontFamily={displayFont}
        fontSize="54"
        fontWeight="800"
        letterSpacing="1.5"
        data-testid="poster-final-time"
      >
        {finalTimeLabel}
      </text>

      <line
        x1={padX}
        y1={runnerBandY + 78}
        x2={vbWidth - padX}
        y2={runnerBandY + 78}
        stroke={theme.ink}
        strokeWidth="2"
      />

      {/* SPLITS CHART COLUMN HEADERS */}
      <text
        x={padX}
        y={chartHeaderY}
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="12"
        fontWeight="600"
        letterSpacing="1.8"
      >
        {summary.unit === "mi" ? "MILE" : "KM"}
      </text>
      <text
        x={barAreaX}
        y={chartHeaderY}
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="12"
        fontWeight="600"
        letterSpacing="1.8"
      >
        {`SPLIT PACE BAR (LENGTH = PACE PER ${summary.unit.toUpperCase()})`}
      </text>
      <text
        x={vbWidth - padX}
        y={chartHeaderY}
        textAnchor="end"
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="12"
        fontWeight="600"
        letterSpacing="1.8"
      >
        {`PACE /${summary.unit.toUpperCase()}`}
      </text>

      <line
        x1={padX}
        y1={chartHeaderY + 12}
        x2={vbWidth - padX}
        y2={chartHeaderY + 12}
        stroke={theme.ruleColor}
        strokeWidth="1"
      />

      {/* AVERAGE PACE VERTICAL GUIDE LINE */}
      {avgBarX !== null && (
        <g>
          <line
            x1={avgBarX}
            y1={chartTopY - 4}
            x2={avgBarX}
            y2={chartBottomY + 4}
            stroke={theme.accent}
            strokeWidth="1.2"
            strokeDasharray="4 4"
            strokeOpacity="0.65"
          />
          <text
            x={Math.min(barAreaX + barAreaW - 8, avgBarX + 6)}
            y={chartTopY - 8}
            fill={theme.accent}
            fontFamily={monoFont}
            fontSize="10"
            fontWeight="600"
            letterSpacing="1.2"
          >
            {`AVG ${formatPace(summary.averagePaceSecPerUnit)}`}
          </text>
        </g>
      )}

      {/* SPLITS BARS */}
      {splits.map((split, idx) => {
        const yCenter = chartTopY + idx * rowPitch + rowPitch / 2;
        const barY = yCenter - barHeight / 2;
        const barW = paceToBarWidth(split.paceSecPerUnit);
        const isFastest = split.index === summary.fastestSplitIndex;
        const isHalfway = split.index === summary.halfwaySplitIndex;

        const fill = isFastest
          ? theme.barFastest
          : isHalfway
            ? theme.barHalfway
            : theme.barFill;

        return (
          <g key={split.index}>
            {/* Subtle halfway divider right above the halfway split */}
            {isHalfway && (
              <g>
                <line
                  x1={padX}
                  y1={yCenter - rowPitch / 2}
                  x2={vbWidth - padX}
                  y2={yCenter - rowPitch / 2}
                  stroke={theme.accent}
                  strokeWidth="1.2"
                  strokeDasharray="6 4"
                />
                <text
                  x={barAreaX + barAreaW - 4}
                  y={yCenter - rowPitch / 2 - 3}
                  textAnchor="end"
                  fill={theme.accent}
                  fontFamily={monoFont}
                  fontSize="9.5"
                  fontWeight="700"
                  letterSpacing="1.5"
                >
                  HALFWAY
                </text>
              </g>
            )}

            {/* Split label */}
            <text
              x={padX}
              y={yCenter + rowFontSize * 0.35}
              fill={isFastest ? theme.accent : theme.ink}
              fontFamily={monoFont}
              fontSize={split.isPartial ? Math.max(9.5, rowFontSize * 0.84) : rowFontSize}
              fontWeight={isFastest || isHalfway ? "700" : "500"}
            >
              {split.label}
            </text>

            {/* Pace bar */}
            <rect
              x={barAreaX}
              y={barY}
              width={barW}
              height={barHeight}
              rx={1.5}
              fill={fill}
              fillOpacity={split.isPartial ? 0.72 : 0.94}
            />

            {/* Fastest badge inline at end of bar */}
            {isFastest && barW < barAreaW - 74 && (
              <text
                x={barAreaX + barW + 8}
                y={yCenter + rowFontSize * 0.32}
                fill={theme.accent}
                fontFamily={monoFont}
                fontSize={Math.max(9, rowFontSize * 0.76)}
                fontWeight="700"
                letterSpacing="1.4"
              >
                FASTEST
              </text>
            )}

            {/* Pace value */}
            <text
              x={vbWidth - padX}
              y={yCenter + rowFontSize * 0.35}
              textAnchor="end"
              fill={isFastest ? theme.accent : theme.ink}
              fontFamily={monoFont}
              fontSize={rowFontSize}
              fontWeight={isFastest ? "700" : "500"}
            >
              {summary.hasTimestamps || finalTimeSec > 0
                ? formatPace(split.paceSecPerUnit)
                : "--:--"}
            </text>
          </g>
        );
      })}

      {/* FOOTER TELEMETRY BLOCK */}
      <line
        x1={padX}
        y1={footerTopY}
        x2={vbWidth - padX}
        y2={footerTopY}
        stroke={theme.ink}
        strokeWidth="2.5"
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
          value: strategyLabel,
        },
      ].map((stat, idx) => {
        const colW = contentW / 4;
        const x = padX + idx * colW;
        return (
          <g key={stat.label}>
            <text
              x={x}
              y={footerTopY + 34}
              fill={theme.inkMuted}
              fontFamily={monoFont}
              fontSize="11.5"
              fontWeight="600"
              letterSpacing="1.8"
            >
              {stat.label}
            </text>
            <text
              x={x}
              y={footerTopY + 68}
              fill={idx === 3 && summary.splitStrategy === "negative" ? theme.accent : theme.ink}
              fontFamily={displayFont}
              fontSize="28"
              fontWeight="700"
              letterSpacing="0.8"
            >
              {stat.value}
            </text>
          </g>
        );
      })}

      <line
        x1={padX}
        y1={footerTopY + 96}
        x2={vbWidth - padX}
        y2={footerTopY + 96}
        stroke={theme.ruleColor}
        strokeWidth="1"
      />

      {/* ARCHIVAL COLOPHON */}
      <text
        x={padX}
        y={footerTopY + 124}
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="11"
        fontWeight="500"
        letterSpacing="1.6"
      >
        {`SPLITPRESS ARCHIVAL EDITION  ·  ${size.label} (${size.dimensionsLabel})`}
      </text>
      <text
        x={vbWidth - padX}
        y={footerTopY + 124}
        textAnchor="end"
        fill={theme.inkMuted}
        fontFamily={monoFont}
        fontSize="11"
        fontWeight="500"
        letterSpacing="1.6"
      >
        {`${splits.length} SPLITS  ·  ${timeSourceBadge}`}
      </text>
    </svg>
  );
}
