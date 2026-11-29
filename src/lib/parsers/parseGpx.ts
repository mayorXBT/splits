import { detectLocationFromPoints, haversineDistanceM } from "../geo";
import type { ParsedActivity, TrackPoint } from "../types";

function parseXmlDocument(xmlText: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "application/xml");
  const parseError = doc.querySelector("parsererror");
  if (parseError) {
    throw new Error("Invalid GPX XML file: could not parse document.");
  }
  return doc;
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

function getChildText(el: Element, localName: string): string | null {
  const nodes = el.getElementsByTagName("*");
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].localName === localName || nodes[i].nodeName.endsWith(`:${localName}`)) {
      const txt = nodes[i].textContent?.trim();
      if (txt) return txt;
    }
  }
  return null;
}

/**
 * Parses a GPX XML file.
 * Distance is accumulated across all <trkseg> elements without resetting.
 * Prefers an explicit extension distance if present on most points; otherwise computes haversine distance.
 */
export function parseGpxString(xmlText: string, fileName = "activity.gpx"): ParsedActivity {
  const doc = parseXmlDocument(xmlText);
  const trks = getElementsByLocalName(doc, "trk");
  const firstTrk = trks[0];
  const trkName = firstTrk ? getChildText(firstTrk, "name") : null;
  const metaTime = getElementsByLocalName(doc, "metadata")[0]
    ? getChildText(getElementsByLocalName(doc, "metadata")[0], "time")
    : null;

  const trksegs = getElementsByLocalName(doc, "trkseg");
  const segmentContainers = trksegs.length > 0 ? trksegs : [doc.documentElement];

  const rawPoints: Array<{
    timestampMs: number | null;
    extDistanceM: number | null;
    lat: number | null;
    lon: number | null;
    elevationM: number | null;
    isNewSegment: boolean;
  }> = [];

  for (let segIdx = 0; segIdx < segmentContainers.length; segIdx++) {
    const trkpts = getElementsByLocalName(segmentContainers[segIdx], "trkpt");
    for (let ptIdx = 0; ptIdx < trkpts.length; ptIdx++) {
      const pt = trkpts[ptIdx];
      const lat = Number(pt.getAttribute("lat"));
      const lon = Number(pt.getAttribute("lon"));
      const validLat = Number.isFinite(lat) ? lat : null;
      const validLon = Number.isFinite(lon) ? lon : null;

      const timeStr = getChildText(pt, "time");
      const parsedTs = timeStr ? Date.parse(timeStr) : NaN;
      const timestampMs = Number.isFinite(parsedTs) ? parsedTs : null;

      const eleStr = getChildText(pt, "ele");
      const parsedEle = eleStr !== null ? Number(eleStr) : NaN;
      const elevationM = Number.isFinite(parsedEle) ? parsedEle : null;

      const distStr = getChildText(pt, "distance");
      const parsedDist = distStr !== null ? Number(distStr) : NaN;
      const extDistanceM = Number.isFinite(parsedDist) ? parsedDist : null;

      rawPoints.push({
        timestampMs,
        extDistanceM,
        lat: validLat,
        lon: validLon,
        elevationM,
        isNewSegment: segIdx > 0 && ptIdx === 0,
      });
    }
  }

  if (rawPoints.length === 0) {
    throw new Error("No trackpoints found in GPX file.");
  }

  const extDistCount = rawPoints.filter((p) => p.extDistanceM !== null).length;
  const useDeviceDistance = extDistCount >= Math.max(2, Math.floor(rawPoints.length * 0.5));

  const points: TrackPoint[] = [];
  let cumulativeDistanceM = 0;
  let lastLat: number | null = null;
  let lastLon: number | null = null;

  for (const rp of rawPoints) {
    if (useDeviceDistance && rp.extDistanceM !== null) {
      cumulativeDistanceM = Math.max(cumulativeDistanceM, rp.extDistanceM);
    } else if (rp.lat !== null && rp.lon !== null && lastLat !== null && lastLon !== null) {
      cumulativeDistanceM += haversineDistanceM(lastLat, lastLon, rp.lat, rp.lon);
    }

    if (rp.lat !== null && rp.lon !== null) {
      lastLat = rp.lat;
      lastLon = rp.lon;
    }

    points.push({
      timestampMs: rp.timestampMs,
      distanceM: cumulativeDistanceM,
      lat: rp.lat,
      lon: rp.lon,
      elevationM: rp.elevationM,
      isNewSegment: rp.isNewSegment,
    });
  }

  const firstTs = points.find((p) => p.timestampMs !== null)?.timestampMs ?? null;
  const startTimeIso =
    firstTs !== null
      ? new Date(firstTs).toISOString()
      : metaTime && Number.isFinite(Date.parse(metaTime))
        ? new Date(Date.parse(metaTime)).toISOString()
        : null;

  const hasTimestamps = points.filter((p) => p.timestampMs !== null).length >= 2;

  return {
    fileName,
    sourceFormat: "gpx",
    distanceSource: useDeviceDistance ? "device" : "gps",
    points,
    activityName: trkName,
    startTimeIso,
    detectedLocation: detectLocationFromPoints(points),
    deviceTotalDistanceM: useDeviceDistance ? cumulativeDistanceM : null,
    deviceElapsedTimeSec: null,
    deviceMovingTimeSec: null,
    hasTimestamps,
  };
}
