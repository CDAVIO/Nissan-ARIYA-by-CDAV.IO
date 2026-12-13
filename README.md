<div align="center">

<img src="assets/icon.svg" width="88" alt="">

# Nissan ARIYA by CDAV.IO

### Your Ariya, in full detail. On your Mac.

**See what the car knows about itself:** every cell of the battery, every watt on the road,<br>
every trouble code in all 35 control units. Wrapped in liquid glass, and strictly read-only.

![Version](https://img.shields.io/badge/version-1.0.0-7df5c2?style=for-the-badge&labelColor=06231a)
![Platform](https://img.shields.io/badge/macOS-Chrome%20%C2%B7%20Edge-7df5c2?style=for-the-badge&labelColor=06231a)
![Read-only](https://img.shields.io/badge/read--only-by%20design-7df5c2?style=for-the-badge&labelColor=06231a)
![Licence](https://img.shields.io/badge/licence-MIT-7df5c2?style=for-the-badge&labelColor=06231a)

<br>

[Live demo](#live-demo) · [Install](#install-on-your-mac) · [Test Mode](#test-mode-first) · [Connect to the car](#connect-to-the-car) · [Safety](#safety-rules-the-app-enforces) · [Credits](#credits-and-licence)

<br>

### [▶ Open the live demo](https://cdavio.github.io/Nissan-ARIYA-by-CDAV.IO/?demo#/drive)

Runs in Chrome or Edge with Test Mode already started. Nothing to install.

[![Drive screen with live speed, power, range and trip computer](docs/drive.jpg)](https://cdavio.github.io/Nissan-ARIYA-by-CDAV.IO/?demo#/drive)

</div>

## Highlights

| Feature | What you get |
| --- | --- |
| **Live driving data** | Speed, power, regeneration, range and a trip computer, refreshed many times a second. |
| **The battery in depth** | State of charge, health, energy, temperatures, power limits and all **96 cell voltages**, each measured against the pack at the same instant. |
| **Full check in one click** | Nine areas, around thirty checks and a report you can save. |
| **Safe by design** | The app only reads. It never clears codes, never writes settings, never runs tests, and it leaves safety systems alone. |
| **Test Mode** | A complete simulated Ariya, so you can explore everything before you own an adapter. |
| **Automatic setup** | Recognises the 63 kWh or 87 kWh pack from the car's own data. |
| **Private** | No account, no cloud, no tracking. Your data never leaves your computer. |
| **Nothing to build** | No build step and no dependencies: one folder and a double-click. |

<div align="center">

![Battery screen](docs/battery.jpg)

![Cells screen](docs/cells.jpg)

</div>

## What is inside

| Screen | What it does |
| --- | --- |
| **Connect** | Test Mode, USB or Bluetooth, Bluetooth LE and Wi-Fi adapters, with a step-by-step session log. |
| **Battery** | State of charge, energy, range, health, pack voltage and current, power limits, charging, the 12 V system and lifetime counters, with a session chart and CSV export. |
| **Drive** | Speed, power and regeneration, gear, range, a trip computer and live tiles for the motor, temperatures, climate and the 12 V system. Tiles can be switched on and off. |
| **Cells** | All 96 cell voltages as bars and as a cell map, each compared with the pack average taken at the same instant, with CSV export. |
| **Trouble Codes** | Reads the fault memory of all 35 control units and explains each code's status. It never clears codes. |
| **Full Check** | Nine checks, one report: adapter, vehicle state, traction battery, 12 V system, charging, motor and inverter, thermal management, body and tires, trouble codes. Saves a standalone report. |
| **Console** | A raw adapter terminal with a searchable reference of every decoded value. Click a value to read and decode it. |
| **Settings** | Vehicle (automatic), units, live-reading pace, Test Mode, safety rules and adapter options. |

The menu sits in a dock at the bottom of the window.

## Live demo

**<https://cdavio.github.io/Nissan-ARIYA-by-CDAV.IO/?demo#/drive>**

The hosted page is the full app. Test Mode, USB, Bluetooth and Bluetooth LE adapters all
work there in Chrome or Edge. Only Wi-Fi adapters need the installed version below, because a
web page cannot open a raw network connection.

## Install on your Mac

| Requirement | Version |
| --- | --- |
| macOS | any recent version |
| Google Chrome or Microsoft Edge | current |
| Node.js | 18 or newer |

1. [Download the app](https://github.com/CDAVIO/Nissan-ARIYA-by-CDAV.IO/archive/refs/heads/main.zip) and unzip it.
2. Double-click **`Start Nissan ARIYA.command`**.
   The first time, macOS may ask for confirmation: right-click the file and choose **Open**.
3. The app opens in its own window. Keep the small Terminal window open while you use it;
   close it to stop the app.

Prefer the command line? Run the launcher's server yourself and open the address it prints:

```bash
node server.js
```

The app runs entirely on your Mac. Its built-in server has no dependencies, is not reachable
from your network, and exists for one reason: to bridge Wi-Fi adapters, which a web page
cannot reach by itself.

## Test Mode first

You do not need an adapter to try the app. Open **Connect** and press **Start Test Mode**.

Test Mode is a simulated Ariya behind a virtual ELM327 adapter, so the app runs exactly the
code it uses with a real car: the same commands, the same reply parsing, the same safety
rules. Four scenarios are included: a driving loop, AC charging, DC fast charging and
parked. The simulated car has two sample trouble codes and one slightly weak cell so every
screen has something to show.

While Test Mode is running, a **Test Mode** label is shown next to the page title and
reports are marked as simulated. With a real adapter the label is gone.

## Connect to the car

The OBD port is under the dashboard on the driver's side.

| Adapter type | How to connect | Notes |
| --- | --- | --- |
| USB | **USB or Bluetooth** → choose the serial port | The most reliable choice on a Mac. |
| Bluetooth Classic | Pair it in macOS first, then **USB or Bluetooth** | It appears as a serial port once paired. |
| Bluetooth LE | **Bluetooth LE** → scan | Uses the common ELM327 BLE services. |
| Wi-Fi | Join the adapter's network, then **Wi-Fi** | Needs the installed version; the launcher takes care of it. |

Choose an adapter that handles **29-bit CAN identifiers, custom headers and flow control**.
The Ariya's powertrain modules need all three. Adapters built on a genuine ELM327 or an
STN chip do this well. Many very cheap "v2.1" clones do not, and will connect but return
no data.

Before you connect:

- Close any other OBD app or logger. One tool at a time.
- Switch the car to **Ready** if you want body data such as doors, tires and climate.
- Do not leave the app reading for hours on a parked car: reading keeps it awake. The app
  pauses live reading by itself after a few minutes parked (Settings → Let the car sleep).

## Vehicle settings are automatic

**Battery** is set to **Auto**. On connect the app reads the energy left in the pack and the
state of charge, works out the usable capacity and recognises the 63 kWh or the 87 kWh
pack. You can still choose one by hand.

**Drivetrain** is also **Auto**, with an honest limit: no value decoded so far tells
front-wheel drive from e-4ORCE, so Auto does not guess and leaves the label off. Choose it
by hand if you want it shown.

## Safety rules the app enforces

These come from the Open Ariya reference and are built into the app. They cannot be
switched off.

- **Read-only.** Only data reads and trouble-code reads are sent (services 22, 19, 01 and
  09). No clearing, no coding, no active tests. The Console refuses anything else.
- **Body modules in Ready only.** Doors, tires, climate and the key unit are read only
  while the car is in Ready, and never on a locked car.
- **Safety modules: codes only.** Brakes, steering, the air bag unit, radar and cameras are
  asked for trouble codes, never for data.
- **First reply after wake is discarded.** It is unreliable, so the app reads again.
- **The car may sleep.** Live reading pauses when the car is parked and not charging.

## What to expect on your car

The decoded values were confirmed by Open Ariya on a **2024 Ariya, front-wheel drive,
91 kWh (87 kWh usable), US market**. Other versions, including the 63 kWh pack, e-4ORCE and
other markets, may answer some requests differently. A value the car does not return is
shown as a dash; nothing is invented.

The real-adapter path is tested against the built-in simulator, which follows the
reference byte for byte. It has **not yet been run against a real car** by the author. If
something reads wrong on your Ariya, the Console's exported log shows exactly what the car
answered.

Limits shown in Full Check are general guidance, not Nissan specifications.

## Self-test

```bash
node tests/selftest.js
```

This runs the real app code against the simulator: every value's encode and decode, reply
parsing with and without headers, batched reads, the read-only guards, the Ready-only
rules, the trouble-code scan, charging values and automatic vehicle detection.

## Project layout

```
index.html                 app shell
assets/                    app icon and the car image
css/app.css                glass theme
js/core.js                 settings, units, formatting
js/ariya-db.js             modules, data identifiers and formulas (CC BY-SA 4.0)
js/elm.js                  ELM327 driver and the four transports
js/simulator.js            simulated Ariya and virtual adapter (Test Mode)
js/vehicle.js              reading rules, live polling, derived values
js/screens/*.js            the eight screens
server.js                  built-in server and Wi-Fi bridge
tests/selftest.js          self-test
Start Nissan ARIYA.command double-click launcher for macOS
```

There is no build step and there are no dependencies.

## Credits and licence

- Vehicle data, formulas and safety rules: **[Open Ariya](https://github.com/natwilson/open-ariya)**,
  © 2026 The Open Ariya contributors, CC BY-SA 4.0. `js/ariya-db.js` is shared under the
  same licence.
- Application code: © 2026 CDAV.IO, [MIT License](LICENSE).

See [NOTICE.md](NOTICE.md) for the full attribution.

Not affiliated with or endorsed by Nissan. Nissan, Ariya and e-4ORCE are trademarks of
Nissan Motor Co., Ltd. Use the app at your own risk and never operate it while driving.
