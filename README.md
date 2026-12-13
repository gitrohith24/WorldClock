<div align="center">
  <img src="public/logo.png" alt="WorldClock Logo" width="96" height="96" style="border-radius: 50%;" />
  <h1>WorldClock</h1>
  <p><strong>One world. Every time zone. Connected in real time.</strong></p>
  <p>
    An interactive global time, weather, and astronomy command center featuring a real-time 3D WebGL Earth, DST-aware time zone converter, live global markets, and a 2026–2030 eclipse simulator.
  </p>

  <p>
    <a href="https://worldclockweb.vercel.app" target="_blank">
      <img src="https://img.shields.io/badge/Live_Demo-worldclockweb.vercel.app-06b6d4?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  </p>
</div>

---

<!-- Optional: Save a screenshot as public/preview.png and uncomment the line below -->
<!-- <p align="center"><img src="public/preview.png" alt="WorldClock Dashboard Preview" width="100%" /></p> -->

## Highlights

Built around a **Deep Space Navy & Electric Cyan** command-center interface, WorldClock unifies **20 integrated modules** into a fast, zero-API-key web application with full Dark, Light, and System themes.

### Explore & Astronomy
* **3D WebGL Earth & Solar Space:** Interactive Three.js globe rendered with NASA Blue & Black Marble textures, live day/night sunlight terminator, city lights, clouds, Moon, and solar system view.
* **Real-Time 3D Sky Modules:** Photorealistic WebGL rendering for the boiling solar photosphere, cratered lunar terminator with live illumination telemetry, and an interactive **2026–2030 Solar & Lunar Eclipse Simulator**.
* **Interactive World Map:** High-precision zoomable map with live regional time pins.
* **Global Weather & US AQI:** 24-hour hourly timelines, 7-day forecast range bars, UV index, wind telemetry, and sunrise/sunset arcs.

### Convert & Global Markets
* **DST-Aware Converter:** Deterministic IANA time zone engine with automatic spring-forward gap and fall-back overlap warnings, plus shareable links.
* **24-Hour Comparison Timeline:** Scrub a shared cursor across multiple global cities to compare work, stretch, and sleep hours at a glance.
* **Live Global Markets:** Real-time open/closed status and session countdowns for major exchanges including **NYSE, LSE, NSE, and TSE**.

### Connect & Schedule
* **Ranked Meeting Planner:** Scores fair cross-border overlap windows, visualizes a **24-hour Team Availability Heatmap**, and exports 1-click **`.ics`** calendar invites.
* **Travel Intelligence:** Auto-estimated flight durations, trip countdowns, and circadian adjustment guidance.
* **Global Calendar:** Live international public holiday lookup across countries.

### Built for Speed & Developers
* **Developer Time Suite:** Live Unix/Epoch converter, ISO 8601 validator, IANA/DST transition scanner, and 5-field Cron expression helper.
* **Natural-Language `Ctrl + K` Palette:** Jump to any module or type queries like `"3 pm Tokyo to London"` from anywhere in the app.
* **Chronograph & Studio Mode:** Precision stopwatch, countdown timer, world alarms, and a distraction-free fullscreen studio clock.

---

## Tech Stack & Architecture

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Framework** | React + TypeScript + Vite | Strict type safety, fast HMR, manual vendor chunking |
| **3D Graphics** | Three.js + `OrbitControls` | Hardware-accelerated WebGL Earth, Sun, Moon & Eclipses |
| **Styling** | Tailwind CSS + Custom Tokens | Responsive command-center UI, Dark/Light/System themes |
| **Time Engine** | Luxon (IANA Time Zones) | Deterministic DST-safe time math and formatting |
| **Astronomy** | SunCalc + NASA Eclipse Data | Real-time solar position, lunar phases, and eclipse paths |
| **Performance** | `React.lazy` + `ErrorBoundary` | Route-level code splitting keeping initial loads lightweight |

---

## Keyless Data Sources

WorldClock runs **100% client-side with zero required API keys**—clone and launch immediately:
* **Weather & Air Quality:** [Open-Meteo API](https://open-meteo.com/)
* **Global Holidays:** [Nager.Date API](https://date.nager.at/)
* **Earth Imagery & Eclipse Catalog:** NASA Blue/Black Marble & NASA Eclipse Data
* **Astronomical Calculations:** [SunCalc](https://github.com/mourner/suncalc)

---

## Run Locally

```bash
# 1. Clone the repository
git clone [https://github.com/gitrohith24/WorldClock.git](https://github.com/gitrohith24/WorldClock.git)
cd WorldClock

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`Ctrl + K`** | Open global quick-jump & natural-language time converter |
| **`←` / `→`** | Navigate slides on the Intro keynote |
| **`Space`** | Pause or resume Intro slideshow auto-advance |
| **`Enter`** | Launch straight into the Dashboard from the Intro screen |

---

<div align="center">
  Built by <a href="https://github.com/gitrohith24"><strong>Rohith</strong></a> · Deployed on <strong>Vercel</strong>
</div>
