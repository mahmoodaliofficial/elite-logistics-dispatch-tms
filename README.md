# Elite Logistics Dispatch TMS — Local-First Transportation Management System

[![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL_Globe-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop_Ready-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](LICENSE)

A local-first, offline-capable **Transportation Management System (TMS)** designed for freight dispatchers. Built with modular **JavaScript**, **IndexedDB**, **PDF.js**, **jsPDF**, **Three.js**, **Electron**, and a **Python** LAN companion server.

> **Note:** All sample loads, carrier notes, and payment remittance fields in this repository use sanitized synthetic demo placeholders. Configure your own company details and optional cloud endpoints in Settings.

---

## Core Modules & Features

- **Dual-Layer Local-First Storage (`db.js`):** Instant metadata state in `localStorage` paired with high-capacity `IndexedDB` document vaults (`Rate Con`, `BOL`, `POD` PDFs).
- **Client-Side Rate Confirmation PDF Parser (`rateconParser.js`):** Extracts pickup/delivery cities, dates, brokerage info, and rate figures directly from PDFs in-browser via `PDF.js`.
- **3D WebGL Freight Globe (`luxuryGlobe.js`):** Interactive Three.js visualization of active freight corridors and hub metrics.
- **Branded PDF Exports (`pdfGenerator.js`):** Generates multi-route dispatch invoices and landscape Load Manifest PDFs via `jsPDF` + `jspdf-autotable`.
- **Pluggable Cloud Sync (`cloudSync.js` / `cloudConfig.js`):** Local simulated sync by default with optional adapters for Supabase, MongoDB Data API, Firebase Realtime DB, or custom REST endpoints.
- **Mobile LAN Pairing & Desktop App (`server.py`, `main.js`):** Serve across the local Wi-Fi network with QR code pairing, or package as a desktop app with Electron.

---

## Project Structure

- `index.html` — Application shell and multi-tab dispatch workspace
- `assets/js/app.js` — Core UI controller, load workflows, and email template builder
- `assets/js/db.js` — `localStorage` + `IndexedDB` persistence layer
- `assets/js/rateconParser.js` — `PDF.js` rate confirmation parser
- `assets/js/luxuryGlobe.js` — Three.js 3D freight globe dashboard
- `assets/js/pdfGenerator.js` — Invoice and manifest PDF generator
- `assets/js/cloudSync.js` & `cloudConfig.js` — Optional cloud synchronization adapters
- `server.py` — Zero-dependency Python local HTTP & LAN IP helper
- `main.js` & `preload.js` — Electron desktop wrapper

---

## Quick Start

1. **Clone the repository:**
   ```bash
   git clone https://github.com/mahmoodaliofficial/elite-logistics-dispatch-tms.git
   cd elite-logistics-dispatch-tms
   ```

2. **Run locally with Python:**
   ```bash
   python server.py
   # or: python -m http.server 4173
   ```

3. **Or run via Electron:**
   ```bash
   npm install
   npm start
   ```

---

## License

Open-source under the [MIT License](LICENSE).
