import { detectLocationFromPoints, haversineDistanceM } from "../geo";
import type { ParsedActivity, TrackPoint } from "../types";

function parseXmlDocument(xmlText: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "application/xml");
  const parseError = doc.querySelector("parsererror");
  if (parseError) {
    throw new Error("Invalid TCX XML file: could not parse document.");
  }
  return doc;
}

function getDirectOrDescendantText(el: Element, localName: string): string | null {
  const nodes = el.getElementsByTagName("*");
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].localName === localName || nodes[i].nodeName.endsWith(`:${localName}`)) {
      const txt = nodes[i].textContent?.trim();
      if (txt) return txt;
    }
  }
  return null;
}

function getElementsByLocalName(root: Document | Element, localName: string): Element[] {
  const all = root.getElementsByTagName("*");
  const result: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === localName || el.nodeName === localName || el.nodeName.endsWith(`:${localName}`)) {
      result.push(el);
    }
  }
  return result;
}

/**
 * Parses a Garmin/Strava TCX XML file.
 *
 * Key rules:
 * - TCX has one <Track> per <Lap>; distance and time stay cumulative across all laps/tracks.
 * - Prefers <DistanceMeters> from the watch over GPS haversine distance.
 * - If a device resets <DistanceMeters> to 0 at the start of a new <Lap>, we detect the reset
 *   and add the running offset so distance never goes backwards or resets per lap.
 * - Falls back to haversine distance only when <DistanceMeters> is absent.
 */
export function parseTcxString(xmlText: string, fileName = "activity.tcx"): ParsedActivity {
  const doc = parseXmlDocument(xmlText);
  const activities = getElementsByLocalName(doc, "Activity");
  const firstActivity = activities[0] ?? doc.documentElement;

  const activityId = firstActivity ? getDirectOrDescendantText(firstActivity, "Id") : null;
  const notes = firstActivity ? getDirectOrDescendantText(firstActivity, "Notes") : null;
  const sportAttr = firstActivity?.getAttribute("Sport");

  const laps = getElementsByLocalName(firstActivity ?? doc, "Lap");

  let lapTotalTimeSum = 0;
  let lapTotalDistSum = 0;
  let hasLapTotals = false;

  for (const lap of laps) {
    const tStr = getDirectOrDescendantText(lap, "TotalTimeSeconds");
    const dStr = getDirectOrDescendantText(lap, "DistanceMeters");
    if (tStr !== null && Number.isFinite(Number(tStr))) {
      lapTotalTimeSum += Number(tStr);
      hasLapTotals = true;
    }
    if (dStr !== null && Number.isFinite(Number(dStr))) {
      lapTotalDistSum += Number(dStr);
    }
  }

  const rawPoints: Array<{
    timestampMs: number | null;
    rawDistanceM: number | null;
    lat: number | null;
    lon: number | null;
    elevationM: number | null;
    isNewLap: boolean;
  }> = [];

  const containers = laps.length > 0 ? laps : [doc.documentElement];

  for (let lapIdx = 0; lapIdx < containers.length; lapIdx++) {
    const tracks = getElementsByLocalName(containers[lapIdx], "Track");
    const trackSources = tracks.length > 0 ? tracks : [containers[lapIdx]];

    let firstInLap = true;
    for (const track of trackSources) {
      const trackpoints = getElementsByLocalName(track, "Trackpoint");
      for (const tp of trackpoints) {
        const timeText = getDirectOrDescendantText(tp, "Time");
        const parsedTime = timeText ? Date.parse(timeText) : NaN;
        const timestampMs = Number.isFinite(parsedTime) ? parsedTime : null;

        const distText = getDirectOrDescendantText(tp, "DistanceMeters");
        const parsedDist = distText !== null ? Number(distText) : NaN;
        const rawDistanceM = Number.isFinite(parsedDist) ? parsedDist : null;

        const latText = getDirectOrDescendantText(tp, "LatitudeDegrees");
        const lonText = getDirectOrDescendantText(tp, "LongitudeDegrees");
        const parsedLat = latText !== null ? Number(latText) : NaN;
        const parsedLon = lonText !== null ? Number(lonText) : NaN;
        const lat = Number.isFinite(parsedLat) ? parsedLat : null;
        const lon = Number.isFinite(parsedLon) ? parsedLon : null;

        const eleText = getDirectOrDescendantText(tp, "AltitudeMeters");
        const parsedEle = eleText !== null ? Number(eleText) : NaN;
        const elevationM = Number.isFinite(parsedEle) ? parsedEle : null;

        rawPoints.push({
          timestampMs,
          rawDistanceM,
          lat,
          lon,
          elevationM,
          isNewLap: firstInLap && lapIdx > 0,
        });
        firstInLap = false;
      }
    }
  }

  if (rawPoints.length === 0) {
    throw new Error("No trackpoints found in TCX file.");
  }

  const deviceDistancePoints = rawPoints.filter((p) => p.rawDistanceM !== null).length;
  const useDeviceDistance = deviceDistancePoints >= Math.max(2, Math.floor(rawPoints.length * 0.5));

  const points: TrackPoint[] = [];
  let cumulativeDistanceM = 0;
  let lapOffsetM = 0;
  let lastRawDistM: number | null = null;
  let lastLat: number | null = null;
  let lastLon: number | null = null;

  for (let i = 0; i < rawPoints.length; i++) {
    const rp = rawPoints[i];
    let pointDistM: number;

    if (useDeviceDistance) {
      if (rp.rawDistanceM !== null) {
        // Detect if a new lap reset DistanceMeters back near 0
        if (
          rp.isNewLap &&
          lastRawDistM !== null &&
          rp.rawDistanceM + 5 < lastRawDistM
        ) {
          lapOffsetM = cumulativeDistanceM;
        }
        const candidate = lapOffsetM + rp.rawDistanceM;
        cumulativeDistanceM = Math.max(cumulativeDistanceM, candidate);
        lastRawDistM = rp.rawDistanceM;
      } else if (rp.lat !== null && rp.lon !== null && lastLat !== null && lastLon !== null) {
        cumulativeDistanceM += haversineDistanceM(lastLat, lastLon, rp.lat, rp.lon);
      }
      pointDistM = cumulativeDistanceM;
    } else {
      if (rp.lat !== null && rp.lon !== null && lastLat !== null && lastLon !== null) {
        cumulativeDistanceM += haversineDistanceM(lastLat, lastLon, rp.lat, rp.lon);
      }
      pointDistM = cumulativeDistanceM;
    }

    if (rp.lat !== null && rp.lon !== null) {
      lastLat = rp.lat;
      lastLon = rp.lon;
    }

    points.push({
      timestampMs: rp.timestampMs,
      distanceM: pointDistM,
      lat: rp.lat,
      lon: rp.lon,
      elevationM: rp.elevationM,
      isNewSegment: rp.isNewLap,
    });
  }

  const firstTs = points.find((p) => p.timestampMs !== null)?.timestampMs ?? null;
  const startTimeIso =
    firstTs !== null
      ? new Date(firstTs).toISOString()
      : activityId && Number.isFinite(Date.parse(activityId))
        ? new Date(Date.parse(activityId)).toISOString()
        : null;

  const hasTimestamps = points.filter((p) => p.timestampMs !== null).length >= 2;
  const lastDist = points[points.length - 1]?.distanceM ?? 0;

  return {
    fileName,
    sourceFormat: "tcx",
    distanceSource: useDeviceDistance ? "device" : "gps",
    points,
    activityName: notes || (sportAttr && sportAttr !== "Running" ? sportAttr : null),
    startTimeIso,
    detectedLocation: detectLocationFromPoints(points),
    deviceTotalDistanceM: useDeviceDistance
      ? Math.max(lastDist, lapTotalDistSum)
      : lastDist,
    deviceElapsedTimeSec: hasLapTotals && lapTotalTimeSum > 0 ? lapTotalTimeSum : null,
    deviceMovingTimeSec: null,
    hasTimestamps,
  };
}
