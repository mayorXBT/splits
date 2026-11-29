import type {
  ParsedActivity,
  SplitItem,
  SplitsSummary,
  SplitStrategy,
  SplitUnit,
  TimeMode,
} from "./types";

export const METERS_PER_MILE = 1609.344;
export const METERS_PER_KM = 1000;

/** Minimum fraction of a unit to display as a final partial split (e.g., 0.05 mi = ~80 m) */
const MIN_PARTIAL_FRACTION = 0.05;

/** Pause detection thresholds */
const PAUSE_GAP_SECONDS = 12;
const PAUSE_MIN_SPEED_MPS = 0.45;
const PAUSE_SPEED_WINDOW_SECONDS = 6;

export function unitLengthMeters(unit: SplitUnit): number {
  return unit === "mi" ? METERS_PER_MILE : METERS_PER_KM;
}

export function formatDuration(totalSeconds: number, forceHours = false): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "--:--";
  const rounded = Math.round(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  if (hours > 0 || forceHours) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}

export function formatPace(secPerUnit: number): string {
  if (!Number.isFinite(secPerUnit) || secPerUnit <= 0) return "--:--";
  const rounded = Math.round(secPerUnit);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatSignedDelta(deltaSeconds: number): string {
  if (!Number.isFinite(deltaSeconds)) return "0:00";
  const sign = deltaSeconds < 0 ? "-" : "+";
  return `${sign}${formatDuration(Math.abs(deltaSeconds))}`;
}

/**
 * Parses a user-entered chip time string in h:mm:ss or mm:ss format.
 * Returns total seconds, or null if empty/invalid.
 */
export function parseChipTimeInput(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const hmsMatch = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(trimmed);
  if (hmsMatch) {
    const h = Number(hmsMatch[1]);
    const m = Number(hmsMatch[2]);
    const s = Number(hmsMatch[3]);
    const total = h * 3600 + m * 60 + s;
    return total > 0 ? total : null;
  }

  const msMatch = /^(\d{1,3}):([0-5]\d)$/.exec(trimmed);
  if (msMatch) {
    const m = Number(msMatch[1]);
    const s = Number(msMatch[2]);
    const total = m * 60 + s;
    return total > 0 ? total : null;
  }

  return null;
}

/**
 * Suggests a friendly default race label based on total distance in meters.
 */
export function inferRaceDistanceLabel(distanceM: number): string {
  if (distanceM >= 41200 && distanceM <= 44000) return "Marathon";
  if (distanceM >= 20400 && distanceM <= 22000) return "Half Marathon";
  if (distanceM >= 14500 && distanceM <= 15600) return "15K";
  if (distanceM >= 9500 && distanceM <= 10600) return "10K";
  if (distanceM >= 4700 && distanceM <= 5400) return "5K";
  if (distanceM >= 49000) return `${(distanceM / 1000).toFixed(0)}K Ultra`;
  return `${(distanceM / METERS_PER_MILE).toFixed(1)} mi Run`;
}

interface TimelineSample {
  distanceM: number;
  elapsedSec: number;
  movingSec: number;
}

/**
 * Builds a monotonically non-decreasing timeline of (distanceM, elapsedSec, movingSec)
 * while detecting pauses consistently across FIT, TCX, and GPX tracks.
 */
function buildTimeline(activity: ParsedActivity): {
  samples: TimelineSample[];
  pauseCount: number;
  totalPausedSec: number;
  hasTimestamps: boolean;
} {
  const pts = activity.points;
  const firstValidTs = pts.find((p) => p.timestampMs !== null)?.timestampMs ?? null;
  const hasTimestamps = activity.hasTimestamps && firstValidTs !== null;

  if (pts.length === 0) {
    return { samples: [], pauseCount: 0, totalPausedSec: 0, hasTimestamps: false };
  }

  const samples: TimelineSample[] = [];
  let prevDist = pts[0].distanceM ?? 0;
  let prevTs = firstValidTs;
  let elapsedSec = 0;
  let movingSec = 0;
  let pauseCount = 0;
  let totalPausedSec = 0;
  let inPause = false;

  samples.push({ distanceM: prevDist, elapsedSec: 0, movingSec: 0 });

  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const dist = Math.max(prevDist, p.distanceM ?? prevDist);
    const dd = dist - prevDist;

    let dt = 0;
    if (hasTimestamps && p.timestampMs !== null && prevTs !== null) {
      dt = Math.max(0, (p.timestampMs - prevTs) / 1000);
      prevTs = p.timestampMs;
    }

    elapsedSec += dt;

    if (hasTimestamps && dt > 0) {
      const speedMps = dd / dt;
      const isPausedStep =
        (dt >= PAUSE_GAP_SECONDS && dd < 5) ||
        (dt >= PAUSE_SPEED_WINDOW_SECONDS && speedMps < PAUSE_MIN_SPEED_MPS);

      if (isPausedStep) {
        totalPausedSec += dt;
        if (!inPause) {
          pauseCount += 1;
          inPause = true;
        }
      } else {
        movingSec += dt;
        inPause = false;
      }
    }

    samples.push({ distanceM: dist, elapsedSec, movingSec });
    prevDist = dist;
  }

  // If timestamps were missing but device reported elapsed time, synthesize a linear timeline
  if (!hasTimestamps && activity.deviceElapsedTimeSec && activity.deviceElapsedTimeSec > 0) {
    const totalD = samples[samples.length - 1]?.distanceM ?? 0;
    if (totalD > 0) {
      const totalT = activity.deviceElapsedTimeSec;
      const totalM = activity.deviceMovingTimeSec ?? totalT;
      for (const s of samples) {
        const frac = s.distanceM / totalD;
        s.elapsedSec = frac * totalT;
        s.movingSec = frac * totalM;
      }
    }
  }

  return { samples, pauseCount, totalPausedSec, hasTimestamps };
}

/**
 * Linearly interpolates elapsed & moving time at an exact target cumulative distance.
 */
function interpolateAtDistance(
  samples: TimelineSample[],
  targetDistanceM: number,
  startIdx: number,
): { elapsedSec: number; movingSec: number; nextIdx: number } {
  let idx = Math.max(0, Math.min(startIdx, samples.length - 1));
  while (idx < samples.length - 1 && samples[idx + 1].distanceM < targetDistanceM) {
    idx++;
  }

  const curr = samples[idx];
  const next = samples[idx + 1];
  if (!next || next.distanceM <= curr.distanceM) {
    return { elapsedSec: curr.elapsedSec, movingSec: curr.movingSec, nextIdx: idx };
  }

  const ratio = Math.max(
    0,
    Math.min(1, (targetDistanceM - curr.distanceM) / (next.distanceM - curr.distanceM)),
  );
  return {
    elapsedSec: curr.elapsedSec + ratio * (next.elapsedSec - curr.elapsedSec),
    movingSec: curr.movingSec + ratio * (next.movingSec - curr.movingSec),
    nextIdx: idx,
  };
}

/**
 * Computes full splits, optional final partial split, fastest/slowest splits,
 * halfway mark, and negative/positive split metrics.
 */
export function computeSplits(
  activity: ParsedActivity,
  unit: SplitUnit,
  timeMode: TimeMode = "elapsed",
): SplitsSummary {
  const unitM = unitLengthMeters(unit);
  const { samples, pauseCount, totalPausedSec, hasTimestamps } = buildTimeline(activity);

  const lastSample = samples[samples.length - 1] ?? {
    distanceM: 0,
    elapsedSec: 0,
    movingSec: 0,
  };

  const totalDistanceM = lastSample.distanceM;
  const totalDistanceInUnit = totalDistanceM / unitM;
  const totalElapsedSec = lastSample.elapsedSec;
  const totalMovingSec = lastSample.movingSec;
  const activeTotalTimeSec = timeMode === "moving" ? totalMovingSec : totalElapsedSec;

  const fullCount = Math.floor(totalDistanceM / unitM);
  const remainderM = totalDistanceM - fullCount * unitM;
  const remainderFraction = remainderM / unitM;
  const includePartial =
    (fullCount === 0 && totalDistanceM > 1) || remainderFraction >= MIN_PARTIAL_FRACTION;

  const splits: SplitItem[] = [];
  let prevElapsed = 0;
  let prevMoving = 0;
  let prevDist = 0;
  let cursorIdx = 0;

  for (let i = 1; i <= fullCount; i++) {
    const targetDist = i * unitM;
    const interp = interpolateAtDistance(samples, targetDist, cursorIdx);
    cursorIdx = interp.nextIdx;

    const splitElapsed = Math.max(0, interp.elapsedSec - prevElapsed);
    const splitMoving = Math.max(0, interp.movingSec - prevMoving);
    const splitTime = timeMode === "moving" ? splitMoving : splitElapsed;
    const cumTime = timeMode === "moving" ? interp.movingSec : interp.elapsedSec;

    splits.push({
      index: i,
      label: String(i),
      distanceM: unitM,
      distanceInUnit: 1,
      isPartial: false,
      elapsedSec: splitElapsed,
      movingSec: splitMoving,
      splitTimeSec: splitTime,
      paceSecPerUnit: splitTime,
      cumulativeTimeSec: cumTime,
      cumulativeDistanceM: targetDist,
    });

    prevElapsed = interp.elapsedSec;
    prevMoving = interp.movingSec;
    prevDist = targetDist;
  }

  if (includePartial && totalDistanceM > prevDist) {
    const partialM = totalDistanceM - prevDist;
    const partialFraction = partialM / unitM;
    const splitElapsed = Math.max(0, totalElapsedSec - prevElapsed);
    const splitMoving = Math.max(0, totalMovingSec - prevMoving);
    const splitTime = timeMode === "moving" ? splitMoving : splitElapsed;
    const normalizedPace = partialFraction > 0 ? splitTime / partialFraction : 0;

    const formattedPartial =
      partialFraction < 0.1
        ? partialFraction.toFixed(2)
        : partialFraction.toFixed(1);

    splits.push({
      index: splits.length + 1,
      label: `${formattedPartial} ${unit}`,
      distanceM: partialM,
      distanceInUnit: partialFraction,
      isPartial: true,
      elapsedSec: splitElapsed,
      movingSec: splitMoving,
      splitTimeSec: splitTime,
      paceSecPerUnit: normalizedPace,
      cumulativeTimeSec: activeTotalTimeSec,
      cumulativeDistanceM: totalDistanceM,
    });
  }

  // Fastest & slowest split: compare full splits when available so a tiny 0.06 kick doesn't skew extremes
  const fullSplits = splits.filter((s) => !s.isPartial && s.paceSecPerUnit > 0);
  const comparable =
    fullSplits.length > 0
      ? fullSplits
      : splits.filter((s) => s.paceSecPerUnit > 0);

  let fastestSplitIndex: number | null = null;
  let slowestSplitIndex: number | null = null;

  if (comparable.length > 0 && activeTotalTimeSec > 0) {
    let fastest = comparable[0];
    let slowest = comparable[0];
    for (const s of comparable) {
      if (s.paceSecPerUnit < fastest.paceSecPerUnit) fastest = s;
      if (s.paceSecPerUnit > slowest.paceSecPerUnit) slowest = s;
    }
    fastestSplitIndex = fastest.index;
    slowestSplitIndex = slowest.index;
  }

  // Halfway mark and 1st half vs 2nd half comparison
  let halfwaySplitIndex: number | null = null;
  let firstHalfTimeSec: number | null = null;
  let secondHalfTimeSec: number | null = null;
  let firstHalfPaceSec: number | null = null;
  let secondHalfPaceSec: number | null = null;
  let halfSplitDeltaSec: number | null = null;
  let splitStrategy: SplitStrategy | null = null;

  if (totalDistanceM > 0 && splits.length >= 2) {
    const halfDistM = totalDistanceM / 2;
    const midSplit =
      splits.find((s) => s.cumulativeDistanceM >= halfDistM) ??
      splits[Math.floor(splits.length / 2)];
    halfwaySplitIndex = midSplit.index;

    if (activeTotalTimeSec > 0) {
      const halfInterp = interpolateAtDistance(samples, halfDistM, 0);
      const tHalf = timeMode === "moving" ? halfInterp.movingSec : halfInterp.elapsedSec;
      firstHalfTimeSec = tHalf;
      secondHalfTimeSec = Math.max(0, activeTotalTimeSec - tHalf);

      const halfUnits = totalDistanceInUnit / 2;
      if (halfUnits > 0) {
        firstHalfPaceSec = firstHalfTimeSec / halfUnits;
        secondHalfPaceSec = secondHalfTimeSec / halfUnits;
      }

      halfSplitDeltaSec = secondHalfTimeSec - firstHalfTimeSec;
      if (Math.abs(halfSplitDeltaSec) <= 5) {
        splitStrategy = "even";
      } else if (halfSplitDeltaSec < 0) {
        splitStrategy = "negative";
      } else {
        splitStrategy = "positive";
      }
    }
  }

  const averagePaceSecPerUnit =
    totalDistanceInUnit > 0 && activeTotalTimeSec > 0
      ? activeTotalTimeSec / totalDistanceInUnit
      : 0;

  return {
    unit,
    timeMode,
    splits,
    fullSplitsCount: fullCount,
    totalDistanceM,
    totalDistanceInUnit,
    totalElapsedSec,
    totalMovingSec,
    activeTotalTimeSec,
    averagePaceSecPerUnit,
    fastestSplitIndex,
    slowestSplitIndex,
    halfwaySplitIndex,
    firstHalfTimeSec,
    secondHalfTimeSec,
    firstHalfPaceSec,
    secondHalfPaceSec,
    halfSplitDeltaSec,
    splitStrategy,
    hasTimestamps,
    distanceSource: activity.distanceSource,
    pauseCount,
    totalPausedSec,
  };
}
