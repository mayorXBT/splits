import FitParser from "fit-file-parser";
import { detectLocationFromPoints, haversineDistanceM } from "../geo";
import type { ParsedActivity, TrackPoint } from "../types";

interface FitRecordLike {
  timestamp?: Date | string | number;
  distance?: number;
  position_lat?: number;
  position_long?: number;
  altitude?: number;
  enhanced_altitude?: number;
}

interface FitSessionLike {
  start_time?: Date | string | number;
  total_elapsed_time?: number;
  total_timer_time?: number;
  total_distance?: number;
  sport?: string;
}

interface FitWorkoutLike {
  wkt_name?: string;
}

interface FitParsedLike {
  records?: FitRecordLike[];
  sessions?: FitSessionLike[];
  workouts?: FitWorkoutLike[];
  events?: Array<{ event?: string; event_type?: string }>;
}

function toTimestampMs(value: Date | string | number | undefined): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e11 ? value : value * 1000;
  }
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

/**
 * Parses a binary Garmin/COROS/Strava .FIT file.
 * Prefers the watch's own `record.distance` (in meters) over GPS-computed haversine distance.
 */
export async function parseFitBuffer(
  buffer: ArrayBuffer,
  fileName = "activity.fit",
): Promise<ParsedActivity> {
  const parser = new FitParser({
    force: true,
    lengthUnit: "m",
    speedUnit: "m/s",
    mode: "list",
    elapsedRecordField: true,
  });

  let parsed: FitParsedLike;
  try {
    parsed = (await parser.parseAsync(buffer)) as unknown as FitParsedLike;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Could not parse FIT file: ${msg}`);
  }

  const records = parsed.records ?? [];
  if (records.length === 0) {
    throw new Error("No track records found in FIT file.");
  }

  const deviceDistanceCount = records.filter(
    (r) => typeof r.distance === "number" && Number.isFinite(r.distance),
  ).length;
  const useDeviceDistance =
    deviceDistanceCount >= Math.max(2, Math.floor(records.length * 0.5));

  const points: TrackPoint[] = [];
  let cumulativeDistanceM = 0;
  let lastLat: number | null = null;
  let lastLon: number | null = null;

  for (const r of records) {
    const timestampMs = toTimestampMs(r.timestamp);
    const lat =
      typeof r.position_lat === "number" && Number.isFinite(r.position_lat)
        ? r.position_lat
        : null;
    const lon =
      typeof r.position_long === "number" && Number.isFinite(r.position_long)
        ? r.position_long
        : null;
    const elevationM =
      typeof r.enhanced_altitude === "number" && Number.isFinite(r.enhanced_altitude)
        ? r.enhanced_altitude
        : typeof r.altitude === "number" && Number.isFinite(r.altitude)
          ? r.altitude
          : null;

    if (useDeviceDistance) {
      if (typeof r.distance === "number" && Number.isFinite(r.distance)) {
        cumulativeDistanceM = Math.max(cumulativeDistanceM, r.distance);
      } else if (lat !== null && lon !== null && lastLat !== null && lastLon !== null) {
        cumulativeDistanceM += haversineDistanceM(lastLat, lastLon, lat, lon);
      }
    } else if (lat !== null && lon !== null && lastLat !== null && lastLon !== null) {
      cumulativeDistanceM += haversineDistanceM(lastLat, lastLon, lat, lon);
    }

    if (lat !== null && lon !== null) {
      lastLat = lat;
      lastLon = lon;
    }

    points.push({
      timestampMs,
      distanceM: cumulativeDistanceM,
      lat,
      lon,
      elevationM,
    });
  }

  const session = parsed.sessions?.[0];
  const workoutName = parsed.workouts?.[0]?.wkt_name?.trim() || null;

  const firstTs =
    points.find((p) => p.timestampMs !== null)?.timestampMs ??
    toTimestampMs(session?.start_time);

  const hasTimestamps = points.filter((p) => p.timestampMs !== null).length >= 2;
  const lastDist = points[points.length - 1]?.distanceM ?? 0;

  return {
    fileName,
    sourceFormat: "fit",
    distanceSource: useDeviceDistance ? "device" : "gps",
    points,
    activityName: workoutName,
    startTimeIso: firstTs !== null ? new Date(firstTs).toISOString() : null,
    detectedLocation: detectLocationFromPoints(points),
    deviceTotalDistanceM:
      typeof session?.total_distance === "number" && Number.isFinite(session.total_distance)
        ? Math.max(lastDist, session.total_distance)
        : useDeviceDistance
          ? lastDist
          : null,
    deviceElapsedTimeSec:
      typeof session?.total_elapsed_time === "number" &&
      Number.isFinite(session.total_elapsed_time)
        ? session.total_elapsed_time
        : null,
    deviceMovingTimeSec:
      typeof session?.total_timer_time === "number" &&
      Number.isFinite(session.total_timer_time)
        ? session.total_timer_time
        : null,
    hasTimestamps,
  };
}
