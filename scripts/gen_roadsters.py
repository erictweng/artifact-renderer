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

# ------------------------------------------------------------------ 2026 Roadster prototype (the thruster car)
CAD = "https://www.caranddriver.com/news/a74145531/tesla-roadster-revealed/"
YF = "https://finance.yahoo.com/markets/stocks/article/something-extraordinary-tesla-roadster-wows-with-compressed-air-thrusters-for-limited-flight-153039576.html"
CGT = "https://en.wikipedia.org/wiki/Cold_gas_thruster"

# dimensions are NOT published in these sources: a 440 x 200 x 112 cm wedge is a guess, listed in notes
top26 = [[-220, 44], [-220, 88], [-200, 96], [-140, 102], [-80, 108], [-36, 112], [-6, 112], [30, 100], [80, 78], [140, 60], [190, 48], [222, 40]]
body26 = body_profile(444, 140, -140, 36, 20, top26)
nozzle = [[round(r * 2.4, 1), round(y * 2.4, 1)] for r, y in [[0, 0], [3.2, 0], [2.4, 3], [1.6, 5], [2.6, 8], [4.4, 12], [5, 12.5], [0, 12.5]]]   # narrows then widens (convergent-divergent)
tank = [[round(r * 1.5, 1), round(y * 1.4, 1)] for r, y in [[0, -30], [6, -29], [9, -26], [10, -20], [10, 20], [9, 26], [6, 29], [0, 30]]]
seat26 = [[0, 0], [42, 0], [44, 10], [10, 12], [8, 56], [-1, 58], [-5, 10]]
airfoil = [[-18, 0], [-10, 3.6], [4, 3.2], [18, 0.6], [18, 0], [4, -1], [-10, -1.4]]
door = [[-70, 0], [40, 0], [56, 26], [20, 58], [-30, 66], [-70, 50]]

roadster26 = {
 "id": "tesla-roadster-2026", "name": "Tesla Roadster prototype (2026)", "units": "cm",
 "caption": "Simplified model of the 2026 Roadster prototype. Shapes and sizes are guesses.",
 "checked": "2026-12-10",
 "notes": "Written from the prompt 'the 2026 Tesla Roadster demo, the one that flies on air pressure'. Every detail line was checked against the sources on its part (Car and Driver and Yahoo Finance reports of the 15 Oct 2026 reveal; Wikipedia for how cold gas thrusters work). Tesla's own page could not be read (it blocks automated browsers). Tesla has not published dimensions in these sources: the 444 x 200 x 112 cm size, the body outline, and every part's size and position are guesses. Not published: battery size, motor count, how many air tanks there are, where they sit, and how many perimeter thrusters the Rocket version has (drawn as two tanks and four corner thrusters). The four rear thrusters are reported.",
 "parts": [
  {"id": "body", "label": "Wedge body", "detail": "Tesla says the design took cues from the SR-71 Blackbird and the F-35.", "sources": [CAD],
   "at": [0, 0, 0], "explode": [0, 260, -90],
   "shapes": [{"extrude": {"points": body26, "depth": 200, "bevel": 16}, "finish": "paint", "color": "#8f959e", "edges": True},
              {"extrude": {"points": [[-60, 100], [-30, 110], [-4, 110], [36, 96], [72, 80], [20, 92], [-40, 102]], "depth": 150, "bevel": 4}, "finish": "glass", "color": "#11161c"},
              {"box": [4, 5, 70], "round": 1.5, "finish": "plastic", "color": "#ff3b30", "at": [-222, 70, 0]}]},
  {"id": "doors", "label": "Butterfly doors", "detail": "The doors swing up and out, butterfly style, to open the cabin.", "sources": [CAD],
   "at": [10, 42, 0], "explode": [90, 170, 210],
   "shapes": [{"extrude": {"points": door, "depth": 4, "bevel": 1.2}, "finish": "paint", "color": "#9aa0a8", "edges": True, "at": [0, 0, -104], "rotate": [-28, 0, 0]},
              {"extrude": {"points": door, "depth": 4, "bevel": 1.2}, "finish": "paint", "color": "#9aa0a8", "edges": True, "at": [0, 0, 104], "rotate": [28, 0, 0]}]},
  {"id": "cabin", "label": "Cabin", "detail": "Two seats, a yoke-style wheel and a wide screen, from a brief look in the livestream.", "sources": [CAD],
   "at": [0, 26, 0], "explode": [130, 80, 150],
   "parts": [
    {"id": "seats", "label": "Two seats", "detail": "The Performance and Thrust versions seat two. The Rocket version seats one.", "sources": [CAD, YF],
     "at": [-30, 0, 0], "explode": [-40, 30, 0],
     "shapes": [{"extrude": {"points": seat26, "depth": 42, "bevel": 4}, "finish": "rubber", "color": "#1c1d20", "at": [0, 0, -26], "repeat": {"count": [1, 1, 2], "step": [0, 0, 52]}},
                {"extrude": {"points": [[0, 2], [40, 2], [40, 6], [0, 6]], "depth": 30, "bevel": 1}, "finish": "carbon", "color": "#2e2f33", "at": [1, 4, -26], "repeat": {"count": [1, 1, 2], "step": [0, 0, 52]}}]},
    {"id": "yoke", "label": "Yoke", "detail": "A yoke-style steering wheel sits on the left.", "sources": [CAD],
     "at": [42, 40, -26], "explode": [40, 20, -30],
     "shapes": [{"box": [3, 18, 34], "round": 1.4, "finish": "rubber", "color": "#18191b", "rotate": [0, 0, 20]},
                {"cylinder": [1.6, 30], "finish": "chrome", "color": "#c2c5ca", "rotate": [0, 0, 70], "at": [12, -4, 0]}]},
    {"id": "screen", "label": "Screen", "detail": "A large, horizontal screen sits to the right of the yoke.", "sources": [CAD],
     "at": [52, 50, 14], "explode": [50, 40, 30],
     "shapes": [{"box": [2, 22, 60], "round": 0.8, "finish": "glass", "color": "#0e1a2a", "opacity": 0.9, "rotate": [0, 0, 18], "edges": True}]}
   ]},
  {"id": "wing", "label": "Active rear wing", "detail": "Two modes, high drag and high downforce, and it sets its own pitch.", "sources": [CAD],
   "at": [-190, 104, 0], "explode": [-40, 150, 0],
   "shapes": [{"extrude": {"points": airfoil, "depth": 190, "bevel": 0.6}, "finish": "carbon", "color": "#202125", "edges": True, "rotate": [0, 0, -12], "at": [0, 18, 0]},
              {"box": [4, 18, 3], "round": 1, "finish": "carbon", "color": "#2b2c30", "at": [4, 8, -50], "repeat": {"count": [1, 1, 2], "step": [0, 0, 100]}},
              {"box": [40, 22, 2], "round": 1, "finish": "carbon", "color": "#202125", "at": [0, 18, -96], "repeat": {"count": [1, 1, 2], "step": [0, 0, 192]}}]},
  {"id": "fan", "label": "Suction fan", "detail": "A fan underneath pulls the car down: enough to stay on a ramp upside down.", "sources": [CAD, YF],
   "at": [-20, 10, 0], "explode": [0, -90, 0],
   "shapes": [{"tube": [34, 31, 8], "finish": "metal", "color": "#4a4f57"},
              {"cylinder": [8, 9], "finish": "brushed", "color": "#a8adb4"},
              {"box": [52, 1.2, 9], "finish": "carbon", "color": "#2a2b2f", "rotate": [0, 0, 0]},
              {"box": [52, 1.2, 9], "finish": "carbon", "color": "#2a2b2f", "rotate": [0, 60, 0]},
              {"box": [52, 1.2, 9], "finish": "carbon", "color": "#2a2b2f", "rotate": [0, 120, 0]},
              {"box": [200, 2, 6], "finish": "rubber", "color": "#141516", "at": [0, -3, -96], "repeat": {"count": [1, 1, 2], "step": [0, 0, 192]}}]},
  {"id": "thrust", "label": "Cold-gas thrusters", "detail": "Air from high-pressure tanks blasts out of nozzles. SpaceX supplied them.", "sources": [CAD, YF],
   "at": [-150, 50, 0], "explode": [-40, -10, 280],
   "parts": [
    {"id": "tanks", "label": "Air tanks", "detail": "Ultra-high-pressure air tanks feed the thrusters, not jet fuel.", "sources": [CAD],
     "at": [40, 0, 0], "explode": [0, 70, 0],
     "shapes": [{"lathe": tank, "finish": "carbon", "color": "#2a2c31", "rotate": [90, 0, 0], "at": [0, 0, -24]},
                {"lathe": tank, "finish": "carbon", "color": "#2a2c31", "rotate": [90, 0, 0], "at": [0, 0, 24]},
                {"tube": [15.4, 14.6, 2.4], "finish": "chrome", "color": "#c9ccd1", "rotate": [90, 0, 0], "at": [0, 0, -24], "repeat": {"count": [1, 1, 2], "step": [0, 0, 48]}}]},
    {"id": "refill", "label": "Refill", "detail": "Tesla says the car can recharge its own air tanks.", "sources": [CAD],
     "at": [40, 0, 70], "explode": [0, 30, 60],
     "shapes": [{"box": [22, 16, 16], "round": 3, "finish": "metal", "color": "#5b616a", "edges": True},
                {"cylinder": [1.4, 40], "finish": "chrome", "color": "#c9ccd1", "rotate": [90, 0, 0], "at": [0, 0, -28]}]},
    {"id": "valves", "label": "Lines and valves", "detail": "Thrust depends on tank pressure, so it falls as the stored gas is used up.", "sources": [CGT],
     "at": [0, 0, 0], "explode": [0, -40, 0],
     "shapes": [{"cylinder": [1.6, 70], "finish": "chrome", "color": "#c9ccd1", "rotate": [0, 0, 90], "at": [10, 0, -24]},
                {"cylinder": [1.6, 70], "finish": "chrome", "color": "#c9ccd1", "rotate": [0, 0, 90], "at": [10, 0, 24]},
                {"box": [6, 6, 6], "round": 1.5, "finish": "metal", "color": "#c0392b", "at": [-20, 0, -24], "repeat": {"count": [1, 1, 2], "step": [0, 0, 48]}}]},
    {"id": "rear-nozzles", "label": "Rear thrusters", "detail": "Four at the back push the car forward: 0-60 mph in about 0.8 s at the demo.", "sources": [CAD],
     "at": [-72, 0, 0], "explode": [-50, 0, 0],
     "shapes": [{"lathe": nozzle, "finish": "chrome", "color": "#d0a35a", "rotate": [0, 0, 90], "at": [0, -8, -36], "repeat": {"count": [1, 2, 2], "step": [0, 16, 72]}}]},
    {"id": "perimeter", "label": "Perimeter thrusters", "detail": "Rocket version only: they push it up, forward and around, so it can fly.", "sources": [YF, CAD],
     "at": [0, -14, 0], "explode": [0, -50, 0],
     "shapes": [{"lathe": nozzle, "finish": "chrome", "color": "#d0a35a", "rotate": [180, 0, 0], "at": [340, 0, -90], "repeat": {"count": [1, 1, 2], "step": [0, 0, 180]}},
                {"lathe": nozzle, "finish": "chrome", "color": "#d0a35a", "rotate": [180, 0, 0], "at": [-40, 0, -90], "repeat": {"count": [1, 1, 2], "step": [0, 0, 180]}}]},
    {"id": "nozzle", "label": "How a nozzle works", "detail": "It narrows, then widens: the gas speeds up as it expands and pushes back.", "sources": [CGT],
     "at": [60, 30, 0], "explode": [0, 150, 0],
     "shapes": [{"lathe": [[0, 0], [18, 0], [12, 18], [8, 32], [14, 52], [26, 76], [28, 78], [0, 78]], "finish": "glass", "color": "#d0a35a", "opacity": 0.45, "rotate": [0, 0, 90]},
                {"cylinder": [6.8, 60], "finish": "plastic", "color": "#5aa0dc", "rotate": [0, 0, 90], "at": [-32, 0, 0]}]}
   ]},
  {"id": "wheels", "label": "Wheels", "detail": "The flying prototype wore hubcaps; the car shown on stage had different wheels.", "sources": [CAD],
   "at": [0, 0, 0], "explode": [0, -60, 0],
   "shapes": [{"wheel": [36, 26], "finish": "brushed", "color": "#2e3035", "at": [140, 36, -92], "repeat": {"count": [1, 1, 2], "step": [0, 0, 184]}},
              {"wheel": [37, 30], "finish": "brushed", "color": "#2e3035", "at": [-140, 37, -92], "repeat": {"count": [1, 1, 2], "step": [0, 0, 184]}},
              {"cylinder": [22, 2], "finish": "chrome", "color": "#e3e5e8", "rotate": [90, 0, 0], "at": [140, 36, -106], "repeat": {"count": [1, 1, 2], "step": [0, 0, 212]}},
              {"cylinder": [22, 2], "finish": "chrome", "color": "#e3e5e8", "rotate": [90, 0, 0], "at": [-140, 37, -108], "repeat": {"count": [1, 1, 2], "step": [0, 0, 216]}}]},
  {"id": "battery", "label": "Battery", "detail": "Tesla quotes over 300 miles of range for all three versions.", "sources": [YF],
   "at": [10, 18, 0], "explode": [40, -110, 120],
   "shapes": [{"box": [180, 10, 150], "round": 3, "finish": "metal", "color": "#3a3f45", "edges": True},
              {"box": [16, 2, 140], "finish": "brushed", "color": "#c9a227", "at": [-80, 6, 0], "repeat": {"count": [10, 1, 1], "step": [17.8, 0, 0]}}]}
 ]
}
write("tesla-roadster-2026", roadster26)
