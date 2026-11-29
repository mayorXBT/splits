import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { FitBaseType, FitEncoder } from "fit-file-parser/encoder";
import { detectActivityFileKind, getLowercaseExtension } from "../parsers/detectFormat";
import { parseActivityBuffer } from "../parsers/parseActivityFile";
import { parseFitBuffer } from "../parsers/parseFit";
import { parseGpxString } from "../parsers/parseGpx";
import { parseTcxString } from "../parsers/parseTcx";
import {
  computeSplits,
  formatDuration,
  formatPace,
  METERS_PER_MILE,
  parseChipTimeInput,
} from "../splits";

function isoAt(baseMs: number, offsetSec: number): string {
  return new Date(baseMs + offsetSec * 1000).toISOString();
}

/**
 * Builds a minimal valid binary FIT file using fit-file-parser's FitEncoder.
 * Uses FIT epoch (1989-12-31T00:00:00Z) for timestamps and cm (distance * 100) for record distance.
 */
function buildRealFitFixture(
  records: Array<{ offsetSec: number; distanceM: number; latDeg?: number; lonDeg?: number }>,
): ArrayBuffer {
  const startDate = new Date("2026-05-10T08:00:00Z");
  const startFitSec = FitEncoder.toFitTimestamp(startDate);

  const encoder = new FitEncoder();
  // File ID global message number = 0
  encoder.writeMessage(
    0,
    [
      { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 }, // type: activity
      { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 }, // manufacturer: garmin
      { number: 4, size: 4, baseType: FitBaseType.Uint32, value: startFitSec }, // time_created
    ],
    0,
  );

  // Record global message number = 20
  // Field 253: timestamp (uint32), Field 5: distance (uint32, scale 100 -> cm),
  // Field 0: position_lat (sint32, semicircles), Field 1: position_long (sint32, semicircles)
  const DEG_TO_SEMI = 2147483648 / 180;
  for (const r of records) {
    const latSemi = Math.round((r.latDeg ?? 42.3493) * DEG_TO_SEMI);
    const lonSemi = Math.round((r.lonDeg ?? -71.0785) * DEG_TO_SEMI);
    encoder.writeMessage(
      20,
      [
        { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + r.offsetSec },
        { number: 5, size: 4, baseType: FitBaseType.Uint32, value: Math.round(r.distanceM * 100) },
        { number: 0, size: 4, baseType: FitBaseType.Sint32, value: latSemi },
        { number: 1, size: 4, baseType: FitBaseType.Sint32, value: lonSemi },
      ],
      1,
    );
  }

  const bytes = encoder.close();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

describe("file format detection", () => {
  it("extracts lowercased suffix only", () => {
    expect(getLowercaseExtension("Boston.2026.FIT")).toBe("fit");
    expect(getLowercaseExtension("folder/run.TCX")).toBe("tcx");
    expect(getLowercaseExtension("no-extension")).toBe("");
  });

  it("sniffs FIT, TCX, GPX, and ZIP by content even when misnamed", async () => {
    const fitBuf = buildRealFitFixture([
      { offsetSec: 0, distanceM: 0 },
      { offsetSec: 60, distanceM: 250 },
    ]);
    expect(detectActivityFileKind("export.dat", fitBuf)).toBe("fit");

    const tcxBuf = new TextEncoder().encode(
      `<?xml version="1.0"?><TrainingCenterDatabase></TrainingCenterDatabase>`,
    ).buffer;
    expect(detectActivityFileKind("export.xml", tcxBuf)).toBe("tcx");

    const gpxBuf = new TextEncoder().encode(
      `<?xml version="1.0"?><gpx version="1.1"></gpx>`,
    ).buffer;
    expect(detectActivityFileKind("export.txt", gpxBuf)).toBe("gpx");

    const zip = new JSZip();
    zip.file("activity.fit", new Uint8Array(fitBuf));
    const zipBuf = await zip.generateAsync({ type: "arraybuffer" });
    expect(detectActivityFileKind("garmin-export.bin", zipBuf)).toBe("zip");
  });
});

describe("TCX parser (2-lap cumulative distance)", () => {
  it("keeps distance and time cumulative across 2 laps without resetting", () => {
    const base = Date.parse("2026-04-20T09:00:00Z");
    // Lap 1: 0 -> 1000m in 240s (4:00/km)
    // Lap 2: resets DistanceMeters back to 0 -> 1000m in 230s (3:50/km)
    const tcx = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities>
    <Activity Sport="Running">
      <Id>${isoAt(base, 0)}</Id>
      <Lap StartTime="${isoAt(base, 0)}">
        <TotalTimeSeconds>240</TotalTimeSeconds>
        <DistanceMeters>1000</DistanceMeters>
        <Track>
          <Trackpoint><Time>${isoAt(base, 0)}</Time><DistanceMeters>0</DistanceMeters></Trackpoint>
          <Trackpoint><Time>${isoAt(base, 120)}</Time><DistanceMeters>500</DistanceMeters></Trackpoint>
          <Trackpoint><Time>${isoAt(base, 240)}</Time><DistanceMeters>1000</DistanceMeters></Trackpoint>
        </Track>
      </Lap>
      <Lap StartTime="${isoAt(base, 240)}">
        <TotalTimeSeconds>230</TotalTimeSeconds>
        <DistanceMeters>1000</DistanceMeters>
        <Track>
          <Trackpoint><Time>${isoAt(base, 240)}</Time><DistanceMeters>0</DistanceMeters></Trackpoint>
          <Trackpoint><Time>${isoAt(base, 355)}</Time><DistanceMeters>500</DistanceMeters></Trackpoint>
          <Trackpoint><Time>${isoAt(base, 470)}</Time><DistanceMeters>1000</DistanceMeters></Trackpoint>
        </Track>
      </Lap>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;

    const parsed = parseTcxString(tcx, "two-lap.tcx");
    expect(parsed.distanceSource).toBe("device");
    expect(parsed.points[parsed.points.length - 1].distanceM).toBeCloseTo(2000, 1);

    const summary = computeSplits(parsed, "km", "elapsed");
    expect(summary.fullSplitsCount).toBe(2);
    expect(summary.splits).toHaveLength(2);
    expect(Math.round(summary.splits[0].splitTimeSec)).toBe(240);
    expect(Math.round(summary.splits[1].splitTimeSec)).toBe(230);
    expect(summary.fastestSplitIndex).toBe(2);
    expect(summary.splitStrategy).toBe("negative");
  });
});

describe("GPX parser (no distance field -> haversine fallback)", () => {
  it("computes cumulative haversine distance and splits from lat/lon only", () => {
    const base = Date.parse("2026-06-01T07:00:00Z");
    // At lat 40°, 1 deg latitude ≈ 111,195 m. 0.018 deg ≈ 2001.5 m (~2 km).
    const steps = 20;
    const totalDeg = 0.018;
    const totalSec = 500; // ~4:10/km
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const lat = 40.0 + (totalDeg * i) / steps;
      const t = isoAt(base, Math.round((totalSec * i) / steps));
      return `<trkpt lat="${lat.toFixed(6)}" lon="-74.000000"><time>${t}</time></trkpt>`;
    }).join("\n");

    const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1">
  <trk>
    <name>Hudson River 2K</name>
    <trkseg>${pts}</trkseg>
  </trk>
</gpx>`;

    const parsed = parseGpxString(gpx, "hudson.gpx");
    expect(parsed.distanceSource).toBe("gps");
    expect(parsed.activityName).toBe("Hudson River 2K");
    expect(parsed.points[parsed.points.length - 1].distanceM).toBeGreaterThan(1990);
    expect(parsed.points[parsed.points.length - 1].distanceM).toBeLessThan(2020);

    const summary = computeSplits(parsed, "km", "elapsed");
    expect(summary.fullSplitsCount).toBe(2);
    expect(summary.splits[0].paceSecPerUnit).toBeGreaterThan(240);
    expect(summary.splits[0].paceSecPerUnit).toBeLessThan(260);
  });
});

describe("FIT parser & Garmin ZIP archive", () => {
  it("parses binary FIT file preferring watch record.distance over GPS coordinates", async () => {
    // Keep GPS coordinates stationary while watch record.distance advances 2 miles
    // (proving watch distance is preferred over haversine!)
    const fitBuf = buildRealFitFixture([
      { offsetSec: 0, distanceM: 0 },
      { offsetSec: 225, distanceM: METERS_PER_MILE * 0.5 },
      { offsetSec: 450, distanceM: METERS_PER_MILE * 1.0 },
      { offsetSec: 670, distanceM: METERS_PER_MILE * 1.5 },
      { offsetSec: 890, distanceM: METERS_PER_MILE * 2.0 },
    ]);

    const parsed = await parseFitBuffer(fitBuf, "watch-race.fit");
    expect(parsed.sourceFormat).toBe("fit");
    expect(parsed.distanceSource).toBe("device");
    expect(parsed.detectedLocation).toBe("Boston, MA");

    const summary = computeSplits(parsed, "mi", "elapsed");
    expect(summary.fullSplitsCount).toBe(2);
    expect(Math.round(summary.splits[0].splitTimeSec)).toBe(450); // 7:30
    expect(Math.round(summary.splits[1].splitTimeSec)).toBe(440); // 7:20
    expect(formatPace(summary.splits[0].paceSecPerUnit)).toBe("7:30");
    expect(formatPace(summary.splits[1].paceSecPerUnit)).toBe("7:20");

    // Also verify Garmin .zip wrapper extraction
    const zip = new JSZip();
    zip.file("123456789_ACTIVITY.fit", new Uint8Array(fitBuf));
    const zipBuf = await zip.generateAsync({ type: "arraybuffer" });
    const fromZip = await parseActivityBuffer(zipBuf, "123456789.zip");
    expect(fromZip.sourceFormat).toBe("fit");
    expect(fromZip.points.length).toBe(5);
  });
});

describe("pause handling, partial final split, and chip time parsing", () => {
  it("detects a pause and separates elapsed time from moving time consistently", () => {
    const base = Date.parse("2026-07-04T08:00:00Z");
    // 2 km run: km 1 takes 300s moving + 60s pause at 500m (elapsed 360s); km 2 takes 300s
    const tcx = `<?xml version="1.0"?>
<TrainingCenterDatabase>
  <Activities><Activity Sport="Running"><Lap StartTime="${isoAt(base, 0)}"><Track>
    <Trackpoint><Time>${isoAt(base, 0)}</Time><DistanceMeters>0</DistanceMeters></Trackpoint>
    <Trackpoint><Time>${isoAt(base, 150)}</Time><DistanceMeters>500</DistanceMeters></Trackpoint>
    <Trackpoint><Time>${isoAt(base, 210)}</Time><DistanceMeters>501</DistanceMeters></Trackpoint>
    <Trackpoint><Time>${isoAt(base, 360)}</Time><DistanceMeters>1000</DistanceMeters></Trackpoint>
    <Trackpoint><Time>${isoAt(base, 660)}</Time><DistanceMeters>2000</DistanceMeters></Trackpoint>
  </Track></Lap></Activity></Activities>
</TrainingCenterDatabase>`;

    const parsed = parseTcxString(tcx, "paused.tcx");
    const elapsedSummary = computeSplits(parsed, "km", "elapsed");
    const movingSummary = computeSplits(parsed, "km", "moving");

    expect(elapsedSummary.pauseCount).toBe(1);
    expect(Math.round(elapsedSummary.totalPausedSec)).toBe(60);
    expect(Math.round(elapsedSummary.totalElapsedSec)).toBe(660);
    expect(Math.round(movingSummary.totalMovingSec)).toBe(600);

    // Split 1 includes the 60s pause in elapsed mode, but excludes it in moving mode
    expect(Math.round(elapsedSummary.splits[0].splitTimeSec)).toBe(360);
    expect(Math.round(movingSummary.splits[0].splitTimeSec)).toBe(300);
    expect(Math.round(elapsedSummary.splits[1].splitTimeSec)).toBe(300);
    expect(Math.round(movingSummary.splits[1].splitTimeSec)).toBe(300);
  });

  it("includes a final partial split labelled e.g. '0.2 mi' with normalized pace", () => {
    const base = Date.parse("2026-08-15T07:30:00Z");
    const totalDistM = METERS_PER_MILE * 3.2;
    // Steady 480s/mi (8:00/mi) across 3.2 miles -> 1536s total
    const tcx = `<?xml version="1.0"?>
<TrainingCenterDatabase>
  <Activities><Activity Sport="Running"><Lap StartTime="${isoAt(base, 0)}"><Track>
    <Trackpoint><Time>${isoAt(base, 0)}</Time><DistanceMeters>0</DistanceMeters></Trackpoint>
    <Trackpoint><Time>${isoAt(base, 480)}</Time><DistanceMeters>${METERS_PER_MILE}</DistanceMeters></Trackpoint>
    <Trackpoint><Time>${isoAt(base, 960)}</Time><DistanceMeters>${METERS_PER_MILE * 2}</DistanceMeters></Trackpoint>
    <Trackpoint><Time>${isoAt(base, 1440)}</Time><DistanceMeters>${METERS_PER_MILE * 3}</DistanceMeters></Trackpoint>
    <Trackpoint><Time>${isoAt(base, 1536)}</Time><DistanceMeters>${totalDistM}</DistanceMeters></Trackpoint>
  </Track></Lap></Activity></Activities>
</TrainingCenterDatabase>`;

    const parsed = parseTcxString(tcx, "partial.tcx");
    const summary = computeSplits(parsed, "mi", "elapsed");

    expect(summary.fullSplitsCount).toBe(3);
    expect(summary.splits).toHaveLength(4);
    const partial = summary.splits[3];
    expect(partial.isPartial).toBe(true);
    expect(partial.label).toBe("0.2 mi");
    expect(Math.round(partial.splitTimeSec)).toBe(96);
    expect(Math.round(partial.paceSecPerUnit)).toBe(480);
  });

  it("parses h:mm:ss and mm:ss chip times cleanly", () => {
    expect(parseChipTimeInput("3:14:22")).toBe(3 * 3600 + 14 * 60 + 22);
    expect(parseChipTimeInput("42:15")).toBe(42 * 60 + 15);
    expect(parseChipTimeInput("invalid")).toBeNull();
    expect(formatDuration(3 * 3600 + 14 * 60 + 22, true)).toBe("3:14:22");
  });
});
