# Redline • Thermal Racing Lab

An AME 310 Streamlit project by Jackson Hogue and Thomas Goeyardi. Build a car under a cost limit, drive it through four different environments and explain the result with a transient energy balance.

## Start on Windows

Extract the entire ZIP first. Double-click **run_windows.bat**. It changes to the project directory, creates a local Python environment and installs the requirements on first use. Leave the window open while you play. Use a desktop browser with WebGL support. The 3D models, artwork, fonts and rendering library are included here.

The garage runs at [http://127.0.0.1:8595/](http://127.0.0.1:8595/) on this computer. After you restart Windows or close the game server, double-click **run_windows.bat** again and reload the garage.

You can also open a terminal in this folder and run the following commands using an activated Python environment.

```text
python -m pip install -r requirements.txt
python -m streamlit run app.py --server.address=127.0.0.1 --server.port=8595 --browser.serverAddress=127.0.0.1
```

The Streamlit entry point is `app.py`. Python 3.12 is recommended. The included launcher also supports the project's existing Python 3.9 installation. For deployment, upload the extracted contents together, including `game/vendor`, `game`, `catalog.json`, `engineering.py` and `requirements.txt`. Leave out `.venv`, caches and personal files. A separate repository keeps the original cooling laboratory accessible.

## Drive

Choose a budget in **Garage** and edit **Car text** to change the default Penkova lettering. Drag the car to rotate it. Switch between gasoline and electrified powerplants, then fit the drivetrain, wings and chassis. In **Handling**, choose soft, hard or wet tires, steel, sport or carbon brakes and an open, limited-slip or locked differential. **Cooling** rolls the car over for an animated cutaway. Fit a pump, radiator, reservoir, fan and optional battery plate. Choose **Show exterior** to inspect the same setup from above.

Select a road in **Routes**, choose **Start race**, then set **1, 2 or 3 laps**. Each lap adds to the time and secondary mission allowances in the table below. The no-cut objective applies throughout. Heat, brake temperatures, tire wear and fuel consumption carry across the line. Each powerplant has its own synthesized sound. The speaker button mutes the car, weather, rivals, menus and installation effects. Audio starts after your first interaction. Press **Drive**, then hold W. Steering assist starts **off**. Enable it on the grid or during a pause for help following the road within the grip limit. Touch controls appear on small displays.

| Control | Action |
|---|---|
| W / up | Accelerate |
| S / down / space | Brake |
| A / D or left / right | Steer |
| Hold Shift and turn | Drift above 30 km/h. Release to recover grip. |
| Hold E | Use nitrous on the supercharged flat-six, twin-turbo V12 or E-hybrid V8. Release to save the rest. |
| 1 / 2 / 3 | Eco, Sport and Max throttle settings |
| C | Cycle coolant pump speed through 100%, 60% and 80% |
| F | Switch the installed electric fan on or off |
| T | Toggle auto drive. A driving input returns control to you. |
| P / Esc | Pause or resume. Losing focus pauses the race. |

For a first boost run, choose **Easy budget**, select the twin-turbo V12 and fit the 88 L/min pump and Max radiator. Hold W to get up to speed. Use E on a straight and check the cyan gauge. The V12 and hybrid V8 have 8 s of boost per lap. The flat-six has 4 s. The gauge flashes when the system replaces spent nitrous as you start the next lap. Unused time stays in the bottle up to capacity. Braking and thermal derating block nitrous. On touchscreens, hold the N₂O gauge or the Drift button. A slide needs a steering input or a bend. Rear-wheel drive gives the largest slide, and the tires wear faster while sliding.

In **Auto drive**, you can manage the thermal controls while the computer handles steering, throttle and braking. The goal and the finishing position are separate. Winning the race does not guarantee a successful engineering test.

| Road | Conditions | Mission |
|---|---|---|
| Sakhir Dunes, Bahrain · 2.34 km | 41 °C, 18% RH, dry asphalt | Finish within 68 s with no thermal power cut |
| Alpine Pass, Austria · 2.69 km | 12 °C, 86% RH, wet asphalt | Finish within 105 s with less than 4 s off the road |
| Marina Loop, Singapore · 2.51 km | 33 °C, 91% RH, city asphalt | Finish within 78 s with less than 60 kJ of pump and fan work |
| Frostfell Run, Iceland · 2.61 km | −12 °C, 74% RH, packed snow | Finish within 130 s with less than 3 s off the road |

## Four short experiments

1. **Ram air**. Leave the default gasoline flat-six in Bahrain. In **Engineering → Test bench**, set shaft load to 35%, pump and fan to 100% and wind speed to 45 km/h. Select **60 s test → Record test → Test again**. Change only wind speed to 207 km/h and repeat. The peak drops from about 98.95 °C to 93.44 °C at the same load. Compare the two curves and the energy rejected. At 45% load, the slower airflow produces about 1.07 s of derating, while the faster airflow prevents it.
2. **Thermal failure**. Choose Easy budget, Bahrain, the twin-turbo V12, high-load front wing, 26 L/min pump, 2 L reservoir, Slim radiator and no fan. Leave other parts at their defaults. Run one lap in Auto drive. Repeat with the 88 L/min pump, Max radiator, 10 L tank, fan and low-drag front wing. The first setup overheats at about 48.0 s. The second finishes in about 58.2 s with no power cuts. Try the upgraded setup with continuous full throttle and watch the temperature rise. This comparison changes several parts together.
3. **Auxiliary work**. Use the default setup in Singapore. Compare an auto-driven lap with the fan on to one with the fan switched off and pump set to 80% during countdown. Observe energy use and peak temperature. High pump speed also has an energy cost.
4. **Fuel and mass**. Run a one-lap Auto drive in Bahrain with the default flat-six. Leave the grid on **10×** and compare the result with **1×**. With accelerated tank depletion the car loses about 5.21 kg, compared with about 0.52 kg at 1×. Both runs draw roughly 0.52 kg of fuel for the energy balance. The grid mass also changes, so compare the initial and final mass as well as the time.

**Engineering → Equations** displays the formulas, current properties and modeling assumptions. **Run log** keeps up to 20 races and saved tests in this open app session. Download run A as CSV before refreshing or closing the tab. Use **Load setup** to restore that run's hardware. **Lap splits** shows lap times, energy use, mass, nitrous and temperatures at each crossing. The comparison below it shows each rival’s engine, progress, peak temperature, drift time and nitrous use when your race ended. The CSV contains time-series data, including cumulative fuel in kg and electrical energy in J.

## Model and validation

The four fictional loop roads and vehicle ratings are teaching scenarios. Prices, masses, efficiencies, heat capacities, cooling conductances, temperatures and tire coefficients are illustrative. The fixed weather is illustrative too. Road curvature is horizontal and the environment is three-dimensional. Rival cars plan their lines using corner-speed estimates. Each also runs its own powerplant, cooling, tire wear and mass model. Rivals drift through bends, use nitrous on straights when cool enough and can retire on thermal failure. The steering aid follows the local road tangent subject to available grip. The manual mode uses lateral acceleration relative to that tangent. Collision impulses use simplified vehicle hulls. The shoulders, curbs and banks act as the road boundaries. Scenery beyond them is decorative.

- `engineering.py` calculates humid-air properties, supplies the catalog and independently checks the run's integrated thermal inputs against the change in stored energy. A second check compares estimated fuel and battery input with integrated shaft work, efficiency and the combustion idle term. `app.py` hosts the Streamlit session.
- `game/model.js` uses the same 1/60 s transient solver for racing and the bench. It couples the powerplant, a well-mixed liquid loop and an optional battery thermal node. Electric and hybrid cars include a pack. You can connect a liquid cold plate to it. Warm coolant can heat the pack. For combustion and hybrid cars the starting tank payload is 2 kg plus 1.5 kg per lap multiplied by the selected mass factor. At 1×, each kg of fuel consumed removes one kg from the car. The default 10× mode exaggerates the change in mass over a short race. It removes 10 kg per kg consumed. Both modes use the unscaled fuel burn for energy and heat calculations. The model uses 43 MJ/kg and a fixed 77% fuel share for the hybrid. Liquid fuel consumption reduces the moving mass. EVs record electrical energy drawn with no mass change. Battery depletion, boiling, freezing and detailed engine cycles are outside this model.
- The hot-side, coolant and pack states store energy. The jacket and plate exchange heat internally. Total thermal input includes modeled conversion losses and pump heating. Heat leaves through the radiator and direct battery cooling. Power and heat-transfer rates use W, while integrated work and heat are displayed in kJ.
- `game/race.js` uses speed, air density, changing mass, wing downforce, grip and drag. Electric motors deliver peak torque at launch. The tire compound's effective grip changes with surface conditions and wear. Heavy cars accelerate and turn more slowly. Braking heats the rotors in a separate balance. Above the fade threshold, braking force decreases.
- Power falls by 7 percentage points per degree beyond a limit, down to 20%. Check the selected powerplant limit, 98 °C for coolant and 55 °C for the pack. More than 7 °C of excess adds thermal stress. Stress decreases by 0.6 s per second below all limits and holds between thresholds. Three accumulated seconds trigger shutdown. The red vignette and powerplant smoke reflect the remaining margin and accumulated stress. The small burst and Game Over are visual effects. They do not predict physical failure or add time or heat to the saved run.
- The supercharger and twin turbos respond to engine speed and throttle. Their pickup time constants are 0.14 s and 0.83 s. At zero pressure their available output starts at 78% and 62% of rated output, respectively. Nitrous commands full throttle and increases available torque and power by 35%. Tire grip caps acceleration and extra shaft work still costs fuel and adds heat. The test bench assumes settled compressor pressure and has no nitrous. The EVs have 390 and 682 N·m of launch torque. The hybrid V8 has 825 N·m.
- `game/vehicle.js`, `game/scenery.js` and `game/view.js` render the car and environments. The Motion switch in the garage controls part installations, camera moves and menu animations. Every new visit or reload starts with **Motion on**, including browsers with an earlier saved off setting or a reduced motion preference. Use the switch above the car to turn animations off for the current page. The garage orbits the car when idle with motion enabled. Choosing a component animates its installation and shows cost and mass changes. Use Undo on the installation strip to restore the previous component. Drag to reposition the camera. The cooling view shows the hardware on the underside. The start lights count down before the race clock begins. At the finish the clock and thermodynamic state freeze as the camera tracks the car over the line. Press Enter to go straight to the debrief. The race view uses generated reflections, light pools and contact shadows. The lighting and terrain are visual effects and do not change the air temperature or road friction. The dashboard and cutaway use scaled animation speeds. The audio in `game/audio.js` is generated in the browser. Its readouts come from the model. Rendering and controls run in the browser so a Streamlit rerun is only needed when a run is recorded.

Run `python -m unittest discover -s tests -v` in the app folder. Node.js 18 or later enables the browser-model tests. Node.js is optional for playing. The tests cover 52 bench cases, 21 player races and 12 three-lap rival races, including shutdown and recovery through redesign. The test suite also checks time-step sensitivity, airflow, battery heat-flow reversal, grip, all 12 route and lap-count combinations, launch torque, compressor response, nitrous depletion, lap refills and thermal lockout, drift, mass effects, brake fade, impacts, thermal protection, control response and rejection of an over-budget race. Energy closure tests verify numerical consistency. Physical calibration would require measured equipment data.

## References and credits

The [ASHRAE Handbook's heat-transfer chapter](https://handbook.ashrae.org/Handbooks/F25/IP/F25_Ch04/F25_Ch04_ip.aspx) describes the effectiveness–NTU method. The model uses a counterflow approximation. [University of British Columbia's Practical Meteorology](https://www.eoas.ubc.ca/books/Practical_Meteorology/mse3/Ch04-Moist.pdf) covers moisture and partial pressures. [NASA Glenn's drag equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) provides the aerodynamic drag relationship.

Original procedural car, roads and environments. Three.js r160, Inter and Barlow Condensed are bundled with their licenses in `game/vendor`. No online art or font service is required at race time.
