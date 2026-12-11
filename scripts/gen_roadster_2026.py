# Builds objects/tesla-roadster-2026.json. Shape follows Eric's reference (Top Gear's reveal photo, front to the right)
# and the press photos of the tail; facts follow Top Gear's reveal briefing, with Car and Driver where it agrees.
import json, math
from pathlib import Path

ROOT = Path.home() / "projects/artifact-renderer"
r1 = lambda v: round(v, 1)

TG = "https://www.topgear.com/car-news/electric/tesla-roadster-has-finally-landed-thrusters-0-60mph-059s-and-flight"
CAD = "https://www.caranddriver.com/news/a74145531/tesla-roadster-revealed/"
CGT = "https://en.wikipedia.org/wiki/Cold_gas_thruster"

# ---- guessed overall size (not published): 440 long, 204 wide, 115 high, wheels at +-150 (front is +x)
L, W, WB, WR = 440, 204, 150, 36
H = L / 2

def arch(cx, r, y0, n=11):
    return [[r1(cx + r * math.cos(a)), r1(y0 + r * math.sin(a))] for a in [math.pi * i / (n - 1) for i in range(n)]]

def lower_edge(sill=24, ar=WR + 4):
    e = [[H + 2, 34], [H - 14, sill]]
    e += [[WB + ar + 6, sill]] + arch(WB, ar, sill) + [[WB - ar - 6, sill]]
    e += [[-WB + ar + 6, sill]] + arch(-WB, ar, sill) + [[-WB - ar - 6, sill]]
    return e + [[-H + 4, sill + 2]]

# white lower body up to the shoulder; long hood falling to a sharp, low nose (Esprit-like wedge)
shoulder = [[-H - 2, 56], [-H - 4, 84], [-196, 88], [-120, 86], [-40, 83], [50, 81], [120, 74], [176, 64], [208, 52], [H + 4, 40]]
body = lower_edge() + shoulder
# dark greenhouse, narrower than the body: steep-ish screen ~38% back from the nose, peak ~55% back, long falling roof
greenhouse = [[-178, 84], [74, 80], [52, 90], [14, 109], [-26, 115], [-80, 111], [-140, 99]]
# black lower band between the arches, and the black tail panel
sill_band = [[-WB + 46, 24], [WB - 46, 24], [WB - 46, 40], [-WB + 46, 40]]

nozzle = [[r1(r * 2.4), r1(y * 2.4)] for r, y in [[0, 0], [3.2, 0], [2.4, 3], [1.6, 5], [2.6, 8], [4.4, 12], [5, 12.5], [0, 12.5]]]
def tank(radius, length):
    """capsule half-profile [[r, y], ...] from bottom tip to top tip, axis along y"""
    hl = length / 2 - radius
    angs = [math.pi / 2 * i / 6 for i in range(7)]                       # 0..90 degrees
    bottom = [[r1(radius * math.sin(a)), r1(-hl - radius * math.cos(a))] for a in angs]   # tip -> side
    top = [[r1(radius * math.sin(a)), r1(hl + radius * math.cos(a))] for a in reversed(angs)]  # side -> tip
    return bottom + top

seat = [[0, 0], [42, 0], [44, 10], [10, 12], [8, 56], [-1, 58], [-5, 10]]
airfoil = [[-22, 0], [-12, 4.4], [5, 4], [22, 0.8], [22, 0], [5, -1.2], [-12, -1.6]]
door = [[-60, 0], [60, 0], [70, 20], [40, 40], [-10, 50], [-60, 44]]

def wheel(x, r, w, z):
    """dark turbine wheel: tyre + dark rim, a bright lip, six spokes (3 bars through the centre)"""
    at = [x, r, z]
    return [{"wheel": [r, w], "finish": "metal", "color": "#1c1e21", "at": at},
            {"tube": [r1(r * 0.64), r1(r * 0.6), r1(w * 0.92)], "finish": "chrome", "color": "#cfd2d6", "rotate": [90, 0, 0], "at": at}] + \
           [{"box": [r1(r * 1.18), 3.2, r1(w + 1)], "round": 1, "finish": "brushed", "color": "#4a4e55", "rotate": [0, 0, a], "at": at} for a in (15, 75, 135)]

parts = [
 {"id": "body", "label": "Carbon body", "detail": "Carbon body on a long wheelbase. Its shape takes after the Lotus Esprit.", "sources": [TG],
  "at": [0, 0, 0], "explode": [0, 250, -110],
  "shapes": [{"extrude": {"points": body, "depth": W, "bevel": 10}, "finish": "paint", "color": "#d9dadd", "edges": True},
             {"extrude": {"points": greenhouse, "depth": 146, "bevel": 8}, "finish": "glass", "color": "#2b2622", "opacity": 0.92, "edges": True},
             {"extrude": {"points": sill_band, "depth": W + 2, "bevel": 1}, "finish": "carbon", "color": "#141518"},
             {"box": [8, 34, 186], "round": 2, "finish": "carbon", "color": "#141518", "at": [-H, 60, 0]},
             {"box": [4, 3, 190], "round": 1, "color": "#ff2a1f", "rough": 0.3, "at": [-H - 4, 80, 0]},
             {"box": [3, 2.4, 150], "round": 1, "color": "#f4f6ff", "rough": 0.2, "at": [H - 4, 46, 0]},
             {"box": [6, 8, 120], "round": 2, "finish": "carbon", "color": "#141518", "at": [H - 6, 32, 0]}]},
 {"id": "doors", "label": "Doors", "detail": "The doors swing upward to open the cabin.", "sources": [CAD],
  "at": [10, 40, 0], "explode": [90, 170, 230],
  "shapes": [{"extrude": {"points": door, "depth": 4, "bevel": 1.2}, "finish": "paint", "color": "#d3d4d8", "edges": True, "at": [0, 0, -W / 2 + 2], "rotate": [-24, 0, 0]},
             {"extrude": {"points": door, "depth": 4, "bevel": 1.2}, "finish": "paint", "color": "#d3d4d8", "edges": True, "at": [0, 0, W / 2 - 2], "rotate": [24, 0, 0]}]},
 {"id": "cabin", "label": "Cabin", "detail": "Low seats, a yoke, a large central screen. T-tops stow in the boot.", "sources": [TG],
  "at": [0, 26, 0], "explode": [130, 80, 160],
  "parts": [
   {"id": "seats", "label": "Seats", "detail": "Two seats, with a manual backrest. The Rocket has one: a tank takes the other.", "sources": [TG],
    "at": [-36, 0, 0], "explode": [-40, 30, 0],
    "shapes": [{"extrude": {"points": seat, "depth": 44, "bevel": 4}, "finish": "rubber", "color": "#1c1d20", "at": [0, 0, -28], "repeat": {"count": [1, 1, 2], "step": [0, 0, 56]}}]},
   {"id": "yoke", "label": "Yoke", "detail": "Yoke steering, by wire, with a variable rack. The brakes are by wire too.", "sources": [TG],
    "at": [38, 40, -28], "explode": [40, 20, -30],
    "shapes": [{"box": [3, 18, 34], "round": 1.4, "finish": "rubber", "color": "#18191b", "rotate": [0, 0, 20]},
               {"cylinder": [1.6, 30], "finish": "chrome", "color": "#c2c5ca", "rotate": [0, 0, 70], "at": [12, -4, 0]}]},
   {"id": "screen", "label": "Screens", "detail": "A large screen in the middle, and a display strip at the base of the windscreen.", "sources": [TG],
    "at": [50, 48, 0], "explode": [50, 40, 30],
    "shapes": [{"box": [2, 20, 44], "round": 0.8, "finish": "glass", "color": "#0e1a2a", "opacity": 0.95, "rotate": [0, 0, 18], "edges": True},
               {"box": [2, 3, 120], "round": 0.8, "color": "#59b8ff", "rough": 0.2, "rotate": [0, 0, 50], "at": [8, 8, 0]}]}
  ]},
 {"id": "wing", "label": "Active rear wing", "detail": "Extends back and up. Low-drag and high-downforce modes, and an airbrake.", "sources": [TG, CAD],
  "at": [-196, 112, 0], "explode": [-40, 150, 0],
  "shapes": [{"extrude": {"points": airfoil, "depth": 196, "bevel": 0.8}, "finish": "carbon", "color": "#1d1e22", "edges": True, "rotate": [0, 0, -10], "at": [-4, 20, 0]},
             {"box": [5, 26, 3], "round": 1, "finish": "carbon", "color": "#2b2c30", "at": [4, 6, -60], "repeat": {"count": [1, 1, 2], "step": [0, 0, 120]}},
             {"box": [30, 16, 2], "round": 1, "color": "#e0472b", "rough": 0.5, "at": [-4, 22, -99], "repeat": {"count": [1, 1, 2], "step": [0, 0, 198]}}]},
 {"id": "ground", "label": "Ground-effect fans", "detail": "Underskirts drop and rear fans pull air out: the car sucks itself down.", "sources": [TG],
  "at": [0, 0, 0], "explode": [0, -110, 0],
  "shapes": [{"tube": [15, 13, 6], "finish": "metal", "color": "#4a4f57", "rotate": [0, 0, 90], "at": [-H + 4, 40, z]} for z in (-68, 68)] +
            [{"box": [1.2, 24, 4], "finish": "carbon", "color": "#2a2b2f", "rotate": [a, 0, 0], "at": [-H + 4, 40, z]} for z in (-68, 68) for a in (0, 60, 120)] +
            [{"box": [WB * 2 - 92, 3, 4], "finish": "rubber", "color": "#101113", "at": [0, 20, z]} for z in (-W / 2 + 4, W / 2 - 4)]},
 {"id": "thrust", "label": "Cold-gas thrusters", "detail": "Tanks of compressed air blast out of nozzles. SpaceX makes the system.", "sources": [TG, CAD],
  "at": [0, 0, 0], "explode": [-40, -10, 300],
  "parts": [
   {"id": "tank", "label": "Air tank (200 L)", "detail": "Thrust version: a 200-litre tank where the boot was. It empties in about 6 s.", "sources": [TG],
    "at": [-186, 54, 0], "explode": [0, 70, 0],
    "shapes": [{"lathe": tank(22, 140), "finish": "carbon", "color": "#2a2c31", "rotate": [90, 0, 0], "edges": False},
               {"tube": [22.6, 21.6, 3], "finish": "chrome", "color": "#c9ccd1", "rotate": [90, 0, 0], "at": [0, 0, -40], "repeat": {"count": [1, 1, 3], "step": [0, 0, 40]}}]},
   {"id": "rocket-tank", "label": "Rocket tank (400 L)", "detail": "Rocket only: a 400-litre tank sits where the passenger seat was.", "sources": [TG],
    "at": [-20, 64, 32], "explode": [0, 120, 60],
    "shapes": [{"lathe": tank(28, 160), "finish": "carbon", "color": "#34363c", "rotate": [0, 0, 90]}] +
              [{"tube": [28.6, 27.6, 3], "finish": "chrome", "color": "#c9ccd1", "rotate": [0, 0, 90], "at": [x, 0, 0]} for x in (-40, 0, 40)]},
   {"id": "refill", "label": "Refill", "detail": "Top Gear says it refills at a station; Car and Driver says the car can do it.", "sources": [TG, CAD],
    "at": [-186, 84, 70], "explode": [0, 40, 60],
    "shapes": [{"box": [18, 12, 14], "round": 3, "finish": "metal", "color": "#5b616a", "edges": True},
               {"cylinder": [1.6, 30], "finish": "chrome", "color": "#c9ccd1", "at": [0, -20, 0]}]},
   {"id": "valves", "label": "Lines and valves", "detail": "Thrust depends on tank pressure, so it falls as the stored air runs out.", "sources": [CGT],
    "at": [-206, 40, 0], "explode": [0, -50, 0],
    "shapes": [{"cylinder": [2.4, 130], "finish": "chrome", "color": "#c9ccd1", "rotate": [90, 0, 0]}] +
              [{"box": [8, 8, 8], "round": 2, "finish": "metal", "color": "#c0392b", "at": [0, 0, z]} for z in (-45, -15, 15, 45)]},
   {"id": "rear-nozzles", "label": "Rear nozzles", "detail": "Four at the back, in a row: 0-60 mph in 0.85 s on the Thrust version.", "sources": [TG],
    "at": [-H - 6, 40, 0], "explode": [-60, 0, 0],
    "shapes": [{"lathe": nozzle, "finish": "chrome", "color": "#d0a35a", "rotate": [0, 0, 90], "at": [0, 0, z]} for z in (-45, -15, 15, 45)]},
   {"id": "rocket-nozzles", "label": "Front + side nozzles", "detail": "Rocket only: six more, to steer, slow down, and point down to fly.", "sources": [TG],
    "at": [0, 36, 0], "explode": [0, -40, 0],
    "shapes": [{"lathe": nozzle, "finish": "chrome", "color": "#d0a35a", "rotate": [0, 0, -90], "at": [H + 2, 0, z]} for z in (-40, 40)] +
              [{"lathe": nozzle, "finish": "chrome", "color": "#d0a35a", "rotate": [s * 90, 0, 0], "at": [x, 0, s * (W / 2 + 2)]} for x in (60, -70) for s in (-1, 1)]},
   {"id": "nozzle", "label": "How a nozzle works", "detail": "It narrows, then widens: the air speeds up as it expands, and pushes back.", "sources": [CGT],
    "at": [-150, 62, 0], "explode": [0, 190, 0],
    "shapes": [{"lathe": [[0, 0], [18, 0], [12, 18], [8, 32], [14, 52], [26, 76], [28, 78], [0, 78]], "finish": "glass", "color": "#d0a35a", "opacity": 0.45, "rotate": [0, 0, 90]},
               {"cylinder": [6.8, 60], "finish": "plastic", "color": "#5aa0dc", "rotate": [0, 0, 90], "at": [-32, 0, 0]}]}
  ]},
 {"id": "motors", "label": "Two motors", "detail": "Both sit on the rear axle, one per wheel, for torque vectoring. Rear drive.", "sources": [TG],
  "at": [-WB, WR, 0], "explode": [-60, 40, -220],
  "shapes": [{"lathe": [[0, -18], [12, -18], [15, -15], [15, 15], [12, 18], [0, 18]], "finish": "brushed", "color": "#b9bcc2", "rotate": [90, 0, 0], "at": [0, 0, z], "edges": True} for z in (-26, 26)] +
            [{"tube": [16.5, 15, 1.4], "finish": "brushed", "color": "#c7cad0", "rotate": [90, 0, 0], "at": [0, 0, z + d]} for z in (-26, 26) for d in (-10, -5, 0, 5, 10)] +
            [{"cylinder": [2.4, 46], "finish": "chrome", "color": "#d7d9dd", "rotate": [90, 0, 0], "at": [0, 0, z]} for z in (-66, 66)]},
 {"id": "battery", "label": "Battery", "detail": "310-320 mile range; size not given. 15-80% charge in under 15 min.", "sources": [TG],
  "at": [0, 20, 0], "explode": [40, -130, 120],
  "shapes": [{"box": [220, 10, 150], "round": 3, "finish": "metal", "color": "#3a3f45", "edges": True},
             {"box": [18, 2, 140], "finish": "brushed", "color": "#c9a227", "at": [-100, 6, 0], "repeat": {"count": [11, 1, 1], "step": [20, 0, 0]}}]},
 {"id": "wheels", "label": "Wheels", "detail": "Active ride height and spool-valve dampers on the faster versions.", "sources": [TG],
  "at": [0, 0, 0], "explode": [0, -70, 0],
  "shapes": wheel(WB, WR, 26, -W / 2 + 10) + wheel(WB, WR, 26, W / 2 - 10) + wheel(-WB, WR + 1, 30, -W / 2 + 12) + wheel(-WB, WR + 1, 30, W / 2 - 12)},
]

obj = {
 "id": "tesla-roadster-2026", "name": "Tesla Roadster (2026 reveal)", "units": "cm",
 "caption": "Simplified model of the 2026 Roadster. Size and inside layout are guesses.",
 "checked": "2026-12-10",
 "notes": "Shape follows Eric's reference photo (Top Gear's reveal shot) and the press photos of the tail: a long falling hood, a dark greenhouse set back, a black lower band, a full-width red light bar, a tall wing and four nozzles in a row low on the tail. Facts follow Top Gear's reveal briefing; Car and Driver where it agrees. The two disagree on refilling the air tank, and the part says so. Not published, so guessed: overall size (440 x 204 x 115 cm), wheelbase, every inside position, the battery size, where the 200 L tank sits exactly, and where the Rocket's six extra nozzles are (drawn two at the nose, two on each side). Versions: Roadster, Performance (fans), Thrust (200 L tank, 4 nozzles), Rocket (one seat, +400 L tank, +6 nozzles, flight). This model shows them all at once.",
 "parts": parts,
}
p = ROOT / "objects/tesla-roadster-2026.json"
p.write_text(json.dumps(obj, indent=1, ensure_ascii=False) + "\n")
print("wrote", p)
