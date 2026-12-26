# HybridX GT

**English** · [Deutsch](README.de.md)

![Three cars right after the start, seen from behind](docs/img/hero.jpg)

Drive your Carrera HYBRID cars from the browser: 3D cockpit, autopilot, races against each other, a phone or a game controller as the remote. No account, no app to install.

**Play right away:** <https://flberger1987.github.io/hybridx-gt/> in Chrome or Edge, also with simulated cars. Nothing to install. Only driving with a phone as the remote needs the app on your own computer, see below.

> A hobby project with no connection to Carrera or Stadlbauer Marketing + Vertrieb GmbH. "Carrera" and "HYBRID" are their trademarks. Use it at your own risk.

## The challenge: beat 9.84 seconds

This is our track at home, and this yellow Ferrari 296 GT3 went round it in **9.84 s**. On autopilot, 26 December 2026. Can you do better?

![Our track from above: 25 numbered pieces, start/finish between 25 and 1](docs/img/challenge-track.svg)

| | |
|---|---|
| ![The yellow Ferrari 296 GT3 on the track](docs/img/challenge-car.jpg) | ![The record lap in the analysis: speed, throttle, brake pressure](docs/img/lap.jpg) |
| The car to beat | The lap to beat |

**Build it:** 25 pieces, 10.42 m, on 4.46 x 2.12 m of floor. One start/finish, 14 straights, 10 curves. In driving order: start/finish, straight, left, 2 right, 2 straights, 2 right, 6 straights, left, 2 right, straight, right, straight, right, 3 straights.

**Rules**

1. An original Carrera HYBRID car, not modified. Cleaning tyres and track is allowed, and worth it.
2. By hand or on autopilot, with any tuning you like.
3. One flying lap from line to line, on the track all the way, timed by HybridX GT.
4. Post your time in the [challenge thread](https://github.com/flberger1987/hybridx-gt/issues/1) with a screenshot of **Analysis**, **Lap**, **Best**.

| | Lap | Car | Driven by | |
|---|---|---|---|---|
| 1 | **9.84 s** | Ferrari 296 GT3 Evo (50051034) | Autopilot, pace Limit | [flberger1987](https://github.com/flberger1987), version 1.2.0 |

<details><summary>How we did it</summary>

Scan the track, then **Analysis**, **Tuning**, **Measure steering** once, so the autopilot drives the racing line. Pace Limit with cornering speed 120 %, acceleration 175 %, braking 100 %, top speed 125 %, slide limit 0.16 g. It learns lap by lap: the first counted lap took 10.50 s, the seventh 9.84 s.

</details>

## What it does

- **Drive yourself** with the keyboard, touch, or an Xbox, PlayStation or Switch controller
- **Autopilot:** the car scans your track, drives it on its own and gets quicker lap by lap
- **Races** with several cars: warm-up lap, starting grid, start lights or a rolling start, results
- **Your phone as the remote:** scan the QR code, pick a car, go
- **3D view** of your own track from the cockpit, behind the car, the front or TV cameras
- **Engine sound** for each brand, brake lights and headlight flashes like in real racing
- **Analysis:** speed, forces and the driven line in colour on the track, and one lap with throttle, brake pressure and the gap to your best
- **Eight languages:** English, German, Spanish, French, Italian, Dutch, Polish, Portuguese

| | |
|---|---|
| ![The view from the cockpit](docs/img/cockpit.jpg) | ![The gallery with all cars](docs/img/gallery.jpg) |
| From the cockpit | Pick your car in the gallery |
| ![The start lights in front of the grid](docs/img/start.jpg) | ![Speed in colour on the track](docs/img/analysis.jpg) |
| Three, two, one | Where do you lose time? |

## What you need

- A Carrera HYBRID car, and the track for autopilot and races
- A computer with Bluetooth and **Chrome or Edge**. Safari and Firefox have no Web Bluetooth
- [Node.js](https://nodejs.org) 20 or newer, if you start the app on your own computer

No car at hand? **Try without a car** shows everything with simulated cars.

## Your first lap in five steps

1. Download the latest version under [Releases](https://github.com/flberger1987/hybridx-gt/releases) (Source code, zip) and unpack it. Or use the online version and go on with step 4.
2. Open the folder in a terminal and start the app:

   ```sh
   npm start
   ```

3. Open <http://localhost:8000> in Chrome or Edge.
4. Switch the car on, close the Carrera app and click **Connect car**. Pick your model in the gallery.
5. Put the car on the track and click **Scan track**. It drives one slow lap and reads every piece. Then: **Drive**.

![The Cars page with three connected cars](docs/img/cars.jpg)

## Driving

| | Keyboard | Controller |
|---|---|---|
| Throttle, brake | Arrow up, down or W, S | RT / R2, LT / L2 |
| Steer | Arrow left, right or A, D | Left stick |
| Shift (Realistic mode) | E, Q | RB / R1, LB / L1 |
| Camera | C | Y / Triangle |
| Autopilot | P | Menu / Options |
| Another car | Click it in the list | D-pad |
| Stop all | Space | View / Create |

While a car drives on **autopilot**, throttle or brake takes it over. **Finish lap** lets it drive on to the start/finish line and stop there.

**The car keeps flying off?** Set the cornering speed to 70 % under **Settings**, and the driving assist of the car to Comfort or Kids. On autopilot, choose the pace **Calm**. Clean tyres and track pieces help the most.

## Several cars and races

The **Start** page leads you there step by step:

1. Connect the first car and scan the track.
2. Connect the other cars and choose who drives each one: you, the autopilot, a phone or a controller. **Phone** next to a car shows a code for exactly this car.
3. Choose who races whom: people against people, people against the autopilot, or the autopilot against itself.
4. Click **Start race**.

![The Start page with the choice of who races whom](docs/img/way.jpg)

First all cars drive a warm-up lap on their own and line up before the start/finish line. Then the lights count down. With a rolling start the race begins at the line, without a stop. At the end you see position, time and best lap.

## Driving with a phone

1. Click **Pair phone** at a car, or **Connect phone** for any car, and scan the code with the phone's camera. Phone and computer must be in the same Wi-Fi.
2. Tap a car. If it is driving on its own, the phone counts 3, 2, 1 and then you drive.

Throttle on the left, steering on the right. Up to five phones work at the same time. The app window on the computer has to stay in front, otherwise all cars stop.

![The remote control on the phone](docs/img/phone.jpg)

## Help

| Problem | What to do |
|---|---|
| The car is not in the list | Switch it on, close the Carrera app, turn Bluetooth on. A car accepts only one connection |
| The browser shows no chooser | Use Chrome or Edge, not Safari, Firefox or an embedded window |
| The car switches itself off | It does so after ten minutes without driving. Switch it on again, the app reconnects |
| The scan never ends | Push the pieces together firmly, wipe them and scan again |
| The phone does not find the page | Same Wi-Fi? The firewall asks the first time, allow the access |

## Taking part

Bugs and ideas belong in the [Issues](https://github.com/flberger1987/hybridx-gt/issues). How it all works is described in [docs/technik.md](docs/technik.md) (German). Tests run with `npm test` and `npm run test:e2e`.

## Thanks and licences

- Based on [HybridX](https://github.com/l4ci/HybridX) by Volker Otto, the source of the Bluetooth protocol and the first drive mode
- 3D models by [toddeppe](https://sketchfab.com/toddeppe) (CC BY 4.0), sky and surfaces from [Poly Haven](https://polyhaven.com) (CC0), trees made with [EZ-Tree](https://github.com/dgreenheck/ez-tree), 3D with [three.js](https://threejs.org). All sources: [assets/README.md](assets/README.md)
- The code is under the [MIT licence](LICENSE)

Car brands and model names belong to their makers and are only here so you can find your car.
