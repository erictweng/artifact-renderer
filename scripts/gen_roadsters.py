# Builds the detailed object files (option 1 + 2) for the two Roadsters. Run once; the JSON is what ships.
import json, math
from pathlib import Path

ROOT = Path.home() / "projects/artifact-renderer"
r1 = lambda v: round(v, 1)

def arch(cx, r, y0, n=9):
    """points of a wheel arch cut into a body's lower edge, going front to rear (x decreasing)"""
    return [[r1(cx + r * math.cos(a)), r1(y0 + r * math.sin(a))] for a in [math.pi * i / (n - 1) for i in range(n)]]

def body_profile(L, front_wheel, rear_wheel, arch_r, sill, top):
    """closed side outline: lower edge with two arches (front to rear), then the roofline `top` from rear to front"""
    half = L / 2
    lower = [[half, sill + 6], [front_wheel + arch_r + 4, sill]]
    lower += arch(front_wheel, arch_r, sill)
    lower += [[front_wheel - arch_r - 4, sill], [rear_wheel + arch_r + 4, sill]]
    lower += arch(rear_wheel, arch_r, sill)
    lower += [[rear_wheel - arch_r - 4, sill], [-half, sill + 6]]
    return lower + top

def write(name, obj):
    p = ROOT / "objects" / f"{name}.json"
    p.write_text(json.dumps(obj, indent=1, ensure_ascii=False) + "\n")
    print("wrote", p)

# ------------------------------------------------------------------ 2008 Roadster, detailed
CD = "https://www.motortrend.com/news/2008-tesla-roadster-1"
OM = "https://service.tesla.com/docs/Public/Roadster/Owner/Roadster_2008_Owners_Manual.pdf"
WK = "https://en.wikipedia.org/wiki/Tesla_Roadster_(first_generation)"
ST = "https://asia.stanford.edu/wp-content/uploads/ee402s-04022009-tesla.pdf"

# length 394.6, width 187.3, height 112.7, wheelbase 235.2 cm (Wikipedia infobox); the curve of the outline is drawn by eye
top08 = [[-197, 50], [-197, 74], [-186, 86], [-150, 92], [-95, 95], [-55, 97], [-30, 108], [-4, 112.7], [22, 110], [62, 86],
         [120, 76], [165, 70], [190, 60], [197.3, 46]]
body08 = body_profile(394.6, 117.6, -117.6, 34, 22, top08)
seat08 = [[0, 0], [44, 0], [46, 12], [8, 14], [6, 58], [-2, 60], [-6, 12]]

roadster08 = {
 "id": "tesla-roadster", "name": "Tesla Roadster (2008)", "units": "cm",
 "caption": "Simplified model of the 2008 Tesla Roadster. Shapes and positions are rough.",
 "checked": "2026-12-10",
 "notes": "Written from the prompt 'a model of the Tesla Roadster'. Every detail line was checked against the sources listed on its part. Overall length, width, height and wheelbase follow the Wikipedia infobox; the body outline between those points is drawn by eye. Not checked: the size and exact position of each part inside the car, wheel and tyre sizes, and the motor's internal layout (laminations and windings are drawn to show what they are, not how many there are).",
 "parts": [
  {"id": "chassis", "label": "Aluminium chassis", "detail": "Extruded aluminium frame, similar in design to the Lotus Elise.", "sources": [CD],
   "at": [0, 24, 0], "explode": [0, 0, 0],
   "shapes": [{"box": [300, 4, 6], "finish": "brushed", "color": "#b8bec6", "at": [0, 0, -70], "repeat": {"count": [1, 1, 2], "step": [0, 0, 140]}},
              {"box": [6, 4, 140], "finish": "brushed", "color": "#b8bec6", "at": [-140, 0, 0], "repeat": {"count": [5, 1, 1], "step": [70, 0, 0]}},
              {"box": [300, 22, 10], "round": 3, "finish": "brushed", "color": "#a9b0b8", "at": [0, 9, -75], "repeat": {"count": [1, 1, 2], "step": [0, 0, 150]}}]},
  {"id": "body", "label": "Carbon-fibre body", "detail": "The body panels are carbon-fibre mouldings.", "sources": [CD],
   "at": [0, 0, 0], "explode": [0, 210, -50],
   "shapes": [{"extrude": {"points": body08, "depth": 187.3, "bevel": 18}, "finish": "paint", "color": "#b3121b", "edges": True},
              {"extrude": {"points": [[-30, 96], [-4, 110], [20, 108], [58, 88], [24, 92], [-26, 96]], "depth": 150, "bevel": 4}, "finish": "glass", "color": "#1e2a33"},
              {"box": [6, 6, 30], "round": 2, "finish": "plastic", "color": "#202226", "at": [194, 52, -66], "repeat": {"count": [1, 1, 2], "step": [0, 0, 132]}}]},
  {"id": "battery", "label": "Battery pack", "detail": "6,831 lithium-ion cells storing 53 kWh. It weighs about 450 kg.", "sources": [OM, ST],
   "at": [-78, 30, 0], "explode": [-30, 120, 40],
   "parts": [
    {"id": "enclosure", "label": "Enclosure", "detail": "Tesla calls the whole pack the Energy Storage System, or ESS.", "sources": [WK],
     "at": [0, 21, 0], "explode": [0, 80, 0],
     "shapes": [{"box": [72, 44, 136], "round": 4, "finish": "metal", "color": "#3a3f45", "opacity": 0.3}]},
    {"id": "sheets", "label": "Cell sheets", "detail": "11 sheets in series. Each sheet has 9 bricks of 69 cells in parallel.", "sources": [WK],
     "at": [0, 20, 0], "explode": [0, 0, 0],
     "shapes": [{"box": [4.4, 34, 12.6], "round": 0.8, "finish": "metal", "color": "#c9a227", "at": [-28, 0, -56.8], "repeat": {"count": [11, 1, 9], "step": [5.6, 0, 14.2]}},
                {"box": [0.6, 36, 128], "finish": "plastic", "color": "#2b2d31", "at": [-30.8, 0, 0], "repeat": {"count": [12, 1, 1], "step": [5.6, 0, 0]}}]},
    {"id": "coolant", "label": "Coolant loop", "detail": "Coolant is pumped through the pack while driving, and at times when parked.", "sources": [WK],
     "at": [0, 1.5, 0], "explode": [0, -40, 0],
     "shapes": [{"box": [66, 1.6, 130], "finish": "metal", "color": "#3b82c4"},
                {"cylinder": [1.2, 126], "finish": "metal", "color": "#5aa0dc", "rotate": [90, 0, 0], "at": [-28, 1.6, 0], "repeat": {"count": [8, 1, 1], "step": [8, 0, 0]}}]},
    {"id": "boards", "label": "Circuit boards", "detail": "Seventeen circuit boards are part of the pack.", "sources": [CD],
     "at": [0, 39, 40], "explode": [0, 60, 90],
     "shapes": [{"box": [50, 1.5, 16], "color": "#1f7a4a", "rough": 0.7, "edges": True},
                {"box": [3, 1.2, 3], "finish": "plastic", "color": "#151618", "at": [-20, 1.2, -4], "repeat": {"count": [6, 1, 2], "step": [8, 0, 8]}}]}
   ]},
  {"id": "pem", "label": "Power electronics", "detail": "Turns the battery's DC into three-phase AC for the motor. Also holds the charger.", "sources": [CD],
   "at": [-78, 74, 0], "explode": [-150, 190, 120],
   "parts": [
    {"id": "inverter", "label": "Inverter", "detail": "Switching transistors called IGBTs turn DC into three-phase AC.", "sources": [CD],
     "at": [0, 5, -22], "explode": [0, 0, -50],
     "shapes": [{"box": [28, 10, 78], "round": 2, "finish": "metal", "color": "#15171a", "edges": True},
                {"box": [26, 3, 1], "finish": "brushed", "color": "#9aa0a8", "at": [0, 6.5, -34], "repeat": {"count": [1, 1, 18], "step": [0, 0, 4]}}]},
    {"id": "charger", "label": "Charger", "detail": "The recharging equipment sits in the same box as the inverter.", "sources": [CD],
     "at": [0, 5, 41], "explode": [0, 0, 50],
     "shapes": [{"box": [28, 10, 40], "round": 2, "finish": "metal", "color": "#3b4149", "edges": True},
                {"cylinder": [3, 4], "finish": "chrome", "color": "#d0d3d8", "at": [-8, 7, 8], "repeat": {"count": [3, 1, 1], "step": [8, 0, 0]}}]}
   ]},
  {"id": "motor", "label": "Motor", "detail": "Air-cooled AC induction motor: 185 kW (248 hp), up to 14,000 rpm.", "sources": [OM],
   "at": [-128, 40, -14], "explode": [-140, 40, 150],
   "parts": [
    {"id": "housing", "label": "Housing", "detail": "The outside of the motor is cooled by air. It needs no liquid cooling.", "sources": [CD, WK],
     "at": [0, 0, 0], "explode": [0, 0, 0],
     "shapes": [{"lathe": [[12, -15], [14, -14], [14, 14], [12, 15]], "finish": "brushed", "color": "#b9bcc2", "rotate": [90, 0, 0]},
                {"tube": [16.5, 14, 1.2], "finish": "brushed", "color": "#c7cad0", "rotate": [90, 0, 0], "at": [0, 0, -12], "repeat": {"count": [1, 1, 9], "step": [0, 0, 3]}},
                {"lathe": [[0, -16.5], [9, -16.5], [14, -15], [14, -14], [0, -14]], "finish": "metal", "color": "#8d9298", "rotate": [90, 0, 0]}]},
    {"id": "rotor", "label": "Rotor", "detail": "Laminated steel with copper. It is the part that spins.", "sources": [CD],
     "at": [0, 0, 0], "explode": [0, 0, 64],
     "shapes": [{"cylinder": [9.5, 0.9], "finish": "metal", "color": "#8a8f96", "rotate": [90, 0, 0], "at": [0, 0, -12], "repeat": {"count": [1, 1, 13], "step": [0, 0, 2]}},
                {"tube": [10, 8.6, 1.5], "finish": "chrome", "color": "#c27a3a", "rotate": [90, 0, 0], "at": [0, 0, -13.5], "repeat": {"count": [1, 1, 2], "step": [0, 0, 27]}},
                {"cylinder": [1.6, 44], "finish": "chrome", "color": "#d7d9dd", "rotate": [90, 0, 0]}]},
    {"id": "bearings", "label": "Bearings", "detail": "Two sealed ceramic ball bearings, lubricated for life, carry the rotor.", "sources": [CD],
     "at": [0, 0, 0], "explode": [0, 40, 0],
     "shapes": [{"tube": [5, 2.5, 3], "finish": "chrome", "color": "#e8e8ea", "rotate": [90, 0, 0], "at": [0, 0, -18], "repeat": {"count": [1, 1, 2], "step": [0, 0, 36]}},
                {"sphere": [0.9], "color": "#f4f4f1", "rough": 0.2, "at": [3.75, 0, -18], "repeat": {"count": [1, 1, 2], "step": [0, 0, 36]}}]}
   ]},
  {"id": "gearbox", "label": "Gearbox", "detail": "Single speed, fixed gear. Reverse is the motor running backwards.", "sources": [OM],
   "at": [-128, 40, 14], "explode": [-60, 10, 200],
   "shapes": [{"box": [24, 28, 22], "round": 5, "finish": "metal", "color": "#7d838c", "edges": True},
              {"cylinder": [4, 60], "finish": "chrome", "color": "#c9ccd1", "rotate": [90, 0, 0], "at": [0, -6, 30]},
              {"lathe": [[0, 0], [7, 0], [7, 2], [2, 4], [0, 4]], "finish": "metal", "color": "#9aa0a8", "rotate": [-90, 0, 0], "at": [0, 4, 11]}]},
  {"id": "seats", "label": "Seats", "detail": "The Roadster is a two-seater, with bucket seats.", "sources": [WK, CD],
   "at": [0, 30, 0], "explode": [150, 90, 110],
   "shapes": [{"extrude": {"points": seat08, "depth": 44, "bevel": 4}, "finish": "rubber", "color": "#2b2523", "at": [-20, 0, -26], "repeat": {"count": [1, 1, 2], "step": [0, 0, 52]}},
              {"box": [4, 4, 40], "finish": "chrome", "color": "#c8cbd0", "at": [0, -2, -26], "repeat": {"count": [1, 1, 2], "step": [0, 0, 52]}}]},
  {"id": "wheels", "label": "Wheels", "detail": "Four wheels. The layout is rear mid-motor, rear-wheel drive.", "sources": [WK],
   "at": [0, 0, 0], "explode": [0, -70, 0],
   "parts": [
    {"id": "front", "label": "Front wheels", "detail": "Steered by a rack and pinion. The front wheels are not driven.", "sources": [OM, WK],
     "at": [117.6, 32, 0], "explode": [70, 0, 0],
     "shapes": [{"wheel": [32, 20], "finish": "brushed", "color": "#b9bcc2", "at": [0, 0, -88], "repeat": {"count": [1, 1, 2], "step": [0, 0, 176]}},
                {"box": [36, 3.2, 2], "finish": "brushed", "color": "#d3d6da", "rotate": [0, 0, 0], "at": [0, 0, -77], "repeat": {"count": [1, 1, 2], "step": [0, 0, 154]}},
                {"box": [3.2, 36, 2], "finish": "brushed", "color": "#d3d6da", "at": [0, 0, -77], "repeat": {"count": [1, 1, 2], "step": [0, 0, 154]}}]},
    {"id": "rear", "label": "Rear wheels", "detail": "Driven by the motor through the gearbox.", "sources": [WK],
     "at": [-117.6, 33, 0], "explode": [-70, 0, 0],
     "shapes": [{"wheel": [33, 24], "finish": "brushed", "color": "#b9bcc2", "at": [0, 0, -88], "repeat": {"count": [1, 1, 2], "step": [0, 0, 176]}},
                {"box": [38, 3.2, 2], "finish": "brushed", "color": "#d3d6da", "at": [0, 0, -75], "repeat": {"count": [1, 1, 2], "step": [0, 0, 150]}},
                {"box": [3.2, 38, 2], "finish": "brushed", "color": "#d3d6da", "at": [0, 0, -75], "repeat": {"count": [1, 1, 2], "step": [0, 0, 150]}}]}
   ]}
 ]
}
write("tesla-roadster", roadster08)

