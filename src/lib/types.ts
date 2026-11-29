export type SourceFormat = "fit" | "tcx" | "gpx";
export type DistanceSource = "device" | "gps";
export type SplitUnit = "mi" | "km";
export type TimeMode = "elapsed" | "moving";
export type PosterStyleId = "skyline" | "splits";

export interface TrackPoint {
  timestampMs: number | null;
  distanceM: number | null;
  lat: number | null;
  lon: number | null;
  elevationM: number | null;
  /** True when this point starts a new lap/segment in the source file */
  isNewSegment?: boolean;
}

export interface ParsedActivity {
  fileName: string;
  sourceFormat: SourceFormat;
  distanceSource: DistanceSource;
  points: TrackPoint[];
  activityName: string | null;
  startTimeIso: string | null;
  detectedLocation: string | null;
  deviceTotalDistanceM: number | null;
  deviceElapsedTimeSec: number | null;
  deviceMovingTimeSec: number | null;
  hasTimestamps: boolean;
}

export interface SplitItem {
  /** 1-based index of the split */
  index: number;
  /** Display label, e.g. "1", "2", ..., or "0.2 mi" for a final partial split */
  label: string;
  distanceM: number;
  distanceInUnit: number;
  isPartial: boolean;
  elapsedSec: number;
  movingSec: number;
  /** Time used for this split under the active TimeMode */
  splitTimeSec: number;
  /** Pace in seconds per full unit (mi or km), normalized even for partial splits */
  paceSecPerUnit: number;
  cumulativeTimeSec: number;
  cumulativeDistanceM: number;
}

export type SplitStrategy = "negative" | "positive" | "even";

export interface SplitsSummary {
  unit: SplitUnit;
  timeMode: TimeMode;
  splits: SplitItem[];
  fullSplitsCount: number;
  totalDistanceM: number;
  totalDistanceInUnit: number;
  totalElapsedSec: number;
  totalMovingSec: number;
  /** Total time under the active TimeMode (before chip-time override) */
  activeTotalTimeSec: number;
  averagePaceSecPerUnit: number;
  /** 1-based split index of the fastest full split (or fastest split if none full) */
  fastestSplitIndex: number | null;
  /** 1-based split index of the slowest full split (or slowest split if none full) */
  slowestSplitIndex: number | null;
  /** 1-based split index closest to the halfway mark */
  halfwaySplitIndex: number | null;
  firstHalfTimeSec: number | null;
  secondHalfTimeSec: number | null;
  firstHalfPaceSec: number | null;
  secondHalfPaceSec: number | null;
  /** secondHalfTimeSec - firstHalfTimeSec (negative = negative split / faster 2nd half) */
  halfSplitDeltaSec: number | null;
  splitStrategy: SplitStrategy | null;
  hasTimestamps: boolean;
  distanceSource: DistanceSource;
  pauseCount: number;
  totalPausedSec: number;
}

export type PosterThemeId =
  | "amber-press"
  | "cinder-red"
  | "pine-stock"
  | "cobalt-paper"
  | "ice-ink"
  | "oxblood-rag"
  | "forest-night"
  | "cobalt-night"
  | "oxblood-night"
  | "obsidian-gold";

export type PosterSizeId = "a3" | "a2" | "18x24" | "24x36";

export interface PosterTheme {
  id: PosterThemeId;
  group: "light" | "dark";
  name: string;
  stageBg: string;
  paper: string;
  paperEdge: string;
  ink: string;
  inkMuted: string;
  /** 2-stop gradient across the splits bars (start -> end) */
  barStart: string;
  barEnd: string;
  /** Fastest split highlight & runner name accent */
  accent: string;
  halftoneColor: string;
  halftoneOpacity: number;
  ruleColor: string;
}

export interface CustomColorOverrides {
  enabled: boolean;
  paper: string;
  ink: string;
  accent: string;
}

export interface PosterSize {
  id: PosterSizeId;
  label: string;
  dimensionsLabel: string;
  widthIn: number;
  heightIn: number;
  /** Pixel width at 300 DPI */
  pxWidth300: number;
  /** Pixel height at 300 DPI */
  pxHeight300: number;
  /** Millimeter dimensions for PDF export */
  widthMm: number;
  heightMm: number;
}

export interface PosterConfig {
  raceName: string;
  raceDate: string;
  raceLocation: string;
  runnerName: string;
  /** Optional user-entered chip time string (e.g. "3:14:22"). Empty = use file time. */
  chipTimeInput: string;
  unit: SplitUnit;
  timeMode: TimeMode;
  styleId: PosterStyleId;
  themeId: PosterThemeId;
  customColors: CustomColorOverrides;
  fastestAccentOverride: string | null;
  showDistress: boolean;
  showSplitPaces: boolean;
  highlightFastest: boolean;
  showCourseLine: boolean;
  sizeId: PosterSizeId;
}
