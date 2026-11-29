import { METERS_PER_MILE } from "./splits";
import type { ParsedActivity, TrackPoint } from "./types";

/**
 * Generates a realistic 26.22 mi marathon activity in Boston with a subtle negative split
 * and a fast closing kick so the live preview is compelling before the runner drops a file.
 */
export function createSampleMarathonActivity(): ParsedActivity {
  // Pace in seconds per mile for miles 1..26 plus the 0.22 mi finish chute
  const milePacesSec = [
    458, 452, 449, 446, 448, 445, 447, 444, 446, 442,
    444, 441, 440, 439, 438, 441, 444, 442, 437, 435,
    436, 433, 431, 429, 426, 419,
  ];
  const finalPartialMiles = 0.22;
  const finalPartialPace = 408;

  const startMs = Date.parse("2026-04-20T14:00:00Z");
  const points: TrackPoint[] = [];

  let cumDistM = 0;
  let cumTimeSec = 0;

  // Trace a stylized point-to-point + gentle river bend course near Boston
  const totalMiles = 26 + finalPartialMiles;
  const pointAtFraction = (frac: number) => {
    const lat = 42.228 + frac * 0.122 + Math.sin(frac * Math.PI * 3.2) * 0.014;
    const lon = -71.522 + frac * 0.443 + Math.cos(frac * Math.PI * 2.1) * 0.012;
    return { lat, lon };
  };

  const p0 = pointAtFraction(0);
  points.push({
    timestampMs: startMs,
    distanceM: 0,
    lat: p0.lat,
    lon: p0.lon,
    elevationM: 120,
  });

  const subStepsPerMile = 8;
  for (let m = 0; m < milePacesSec.length; m++) {
    const pace = milePacesSec[m];
    for (let s = 1; s <= subStepsPerMile; s++) {
      cumDistM += METERS_PER_MILE / subStepsPerMile;
      cumTimeSec += pace / subStepsPerMile;
      const frac = Math.min(1, cumDistM / (totalMiles * METERS_PER_MILE));
      const { lat, lon } = pointAtFraction(frac);
      points.push({
        timestampMs: startMs + Math.round(cumTimeSec * 1000),
        distanceM: cumDistM,
        lat,
        lon,
        elevationM: 120 - frac * 105 + Math.sin(frac * Math.PI * 6) * 14,
      });
    }
  }

  // Final 0.22 mi chute
  cumDistM += finalPartialMiles * METERS_PER_MILE;
  cumTimeSec += finalPartialMiles * finalPartialPace;
  const pEnd = pointAtFraction(1);
  points.push({
    timestampMs: startMs + Math.round(cumTimeSec * 1000),
    distanceM: cumDistM,
    lat: pEnd.lat,
    lon: pEnd.lon,
    elevationM: 14,
  });

  return {
    fileName: "boston-marathon-sample.fit",
    sourceFormat: "fit",
    distanceSource: "device",
    points,
    activityName: "Boston Marathon",
    startTimeIso: "2026-04-20T14:00:00.000Z",
    detectedLocation: "Boston, MA",
    deviceTotalDistanceM: cumDistM,
    deviceElapsedTimeSec: cumTimeSec,
    deviceMovingTimeSec: cumTimeSec,
    hasTimestamps: true,
  };
}
