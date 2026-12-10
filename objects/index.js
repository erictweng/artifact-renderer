// The object library. Every object is a JSON file in this folder, built from simple shapes; add it here too.
// (tests fail if a file is missing from this list or from the breakdown format's `object` options)
import raspberryPi from "./raspberry-pi.json" with { type: "json" };
import teslaRoadster from "./tesla-roadster.json" with { type: "json" };

export const OBJECTS = { [raspberryPi.id]: raspberryPi, [teslaRoadster.id]: teslaRoadster };
