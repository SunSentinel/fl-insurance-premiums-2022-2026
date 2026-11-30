# Florida Property Insurance Premiums by County (2022–2026)

Interactive choropleth map and sortable data table examining single-family homeowner insurance premium changes across all 67 Florida counties between March 2022 and March 2026.

**Credit:** South Florida Sun Sentinel and Orlando Sentinel analysis of data released by the Florida Office of Insurance Regulation.

## Repository Structure

```text
fl-insurance-premiums-2022-2026/
├── index.html                              # Main modular entry point (GitHub Pages ready)
├── embed.html                              # Single-file bundled HTML (all CSS + JS + data inlined)
├── css/
│   └── styles.css                          # Newsroom styles matching Archivo / #F4F1EA series palette
├── js/
│   ├── data.js                             # Cleaned 67-county dataset with 5-digit Census FIPS codes
│   └── app.js                              # D3 choropleth, sortable table, search, and iframe auto-resize
└── data/
    ├── fl_insurance_premiums_2022_2026.csv # Cleaned archival CSV
    └── fl_insurance_premiums_2022_2026.json# Cleaned archival JSON
```

## Data Cleaning Notes

- Standardized county names from raw regulator release (`Holn1es` -> `Holmes`, `Surnter` -> `Sumter`, `Desoto` -> `DeSoto`) and paired each county with its 5-digit US Census FIPS code (`12001`–`12133`).
- Shared color domain (`$1,400`–`$8,000`) locked across **March 2022** and **March 2026** dollar views so readers can visually observe the statewide shift toward higher premium tiers.
- Distinct sequential color ramps separate **dollar metrics** (warm amber-to-crimson `#C8102E`) from **percentage change** (newsroom teal `#1D5C63`).

## Local Preview in VS Code

1. Open this folder in **VS Code**.
2. Launch with the **Live Server** extension (or open `index.html` directly in any browser—data is baked into `js/data.js` so there are zero local CORS issues).

## Deploying to GitHub Pages & Embedding in WordPress VIP (`dfm-iframe`)

1. Push this repository to GitHub and enable **Settings -> Pages** (deploy from `main` branch, `/ (root)`).
2. Copy your published GitHub Pages URL (e.g., `https://<org-or-username>.github.io/fl-insurance-premiums-2022-2026/`).
3. In WordPress VIP, insert your `dfm-iframe` shortcode or block pointing to the GitHub Pages URL:
   - `index.html` (and `embed.html`) includes **Pym.js** (`pym.v1.min.js`) plus a `ResizeObserver` `postMessage` height broadcaster (`embed-size` / `dfmIframeHeight`), so the iframe automatically adjusts height when readers toggle between the map, mobile inspector card, and 67-row table.
