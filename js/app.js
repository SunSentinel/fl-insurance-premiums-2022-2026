/*
 * Florida Property Insurance Choropleth & Sortable Table (2022–2026)
 * South Florida Sun Sentinel & Orlando Sentinel
 * Includes Pym.js / dfm-iframe WordPress VIP auto-height messaging
 */
(function () {
    "use strict";

    const DATA = window.FL_INSURANCE_DATA || [];
    const DATA_BY_FIPS = new Map(DATA.map(d => [d.fips, d]));

    // Precompute ranks (1 = highest) for each metric
    const METRIC_KEYS = ["mar2026", "mar2022", "pctChange", "dollarChange"];
    const RANKS = {};
    METRIC_KEYS.forEach(key => {
        const sorted = [...DATA].sort((a, b) => b[key] - a[key]);
        RANKS[key] = new Map();
        sorted.forEach((item, idx) => {
            RANKS[key].set(item.fips, idx + 1);
        });
    });

    // Color ramps:
    // 1. Dollar views (March 2026 & March 2022 share exact domain [1400, 8000] so readers see the state darken)
    //    Dollar change uses the same crimson-amber family scaled to [500, 1850].
    // 2. Percent change uses a distinct teal-slate sequential ramp scaled to [15, 55]%.
    const DOLLAR_STOPS = ["#FFF5EB", "#FDD0A2", "#F16913", "#C8102E", "#67001F"];
    const PERCENT_STOPS = ["#EDF8FB", "#B2E2E2", "#66C2A4", "#2CA25F", "#005824"];
    // Refined newsroom teal-petrol ramp for crisp contrast against warm #F4F1EA background:
    const TEAL_STOPS = ["#EBF5F5", "#A8D5D8", "#4EA1A8", "#1D5C63", "#0A2E33"];

    const METRICS = {
        mar2026: {
            key: "mar2026",
            label: "March 2026 avg.",
            legendTitle: "Average single-family premium, March 2026",
            legendSub: "Shared $1,400–$8,000 scale with March 2022 to show statewide shift",
            domain: [1400, 8000],
            ticks: ["$1,400", "$3,000", "$4,700", "$6,300", "$8,000"],
            stops: DOLLAR_STOPS,
            rampType: "dollar",
            format: v => "$" + Math.round(v).toLocaleString("en-US")
        },
        mar2022: {
            key: "mar2022",
            label: "March 2022 avg.",
            legendTitle: "Average single-family premium, March 2022",
            legendSub: "Shared $1,400–$8,000 scale with March 2026 to show statewide shift",
            domain: [1400, 8000],
            ticks: ["$1,400", "$3,000", "$4,700", "$6,300", "$8,000"],
            stops: DOLLAR_STOPS,
            rampType: "dollar",
            format: v => "$" + Math.round(v).toLocaleString("en-US")
        },
        pctChange: {
            key: "pctChange",
            label: "Percent change",
            legendTitle: "Percent increase in average premium, 2022 to 2026",
            legendSub: "Every Florida county saw double-digit percentage growth (+16.9% to +53.1%)",
            domain: [15, 55],
            ticks: ["+15%", "+25%", "+35%", "+45%", "+55%"],
            stops: TEAL_STOPS,
            rampType: "percent",
            format: v => "+" + Number(v).toFixed(1) + "%"
        },
        dollarChange: {
            key: "dollarChange",
            label: "Dollar change",
            legendTitle: "Dollar increase in average premium, 2022 to 2026",
            legendSub: "Increase in annual single-family premium (+$543 to +$1,806)",
            domain: [500, 1850],
            ticks: ["+$500", "+$850", "+$1,200", "+$1,500", "+$1,850"],
            stops: DOLLAR_STOPS,
            rampType: "dollar",
            format: v => "+$" + Math.round(v).toLocaleString("en-US")
        }
    };

    // Application State
    const state = {
        mode: "map",            // "map" | "table"
        metric: "mar2026",      // "mar2026" | "mar2022" | "pctChange" | "dollarChange"
        sortCol: "mar2026",
        sortDir: "desc",
        searchQuery: "",
        selectedFips: null,
        isTouch: false
    };

    // Interpolate hex colors smoothly without heavy color plugins
    function hexToRgb(hex) {
        const clean = hex.replace("#", "");
        return [
            parseInt(clean.substring(0, 2), 16),
            parseInt(clean.substring(2, 4), 16),
            parseInt(clean.substring(4, 6), 16)
        ];
    }

    function rgbToHex(r, g, b) {
        return "#" + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, "0")).join("");
    }

    function getColor(val, metricKey) {
        const cfg = METRICS[metricKey];
        const [min, max] = cfg.domain;
        const clamped = Math.max(min, Math.min(max, val));
        const t = (clamped - min) / (max - min);
        const stops = cfg.stops;
        const scaled = t * (stops.length - 1);
        const idx = Math.min(Math.floor(scaled), stops.length - 2);
        const localT = scaled - idx;
        const c1 = hexToRgb(stops[idx]);
        const c2 = hexToRgb(stops[idx + 1]);
        return rgbToHex(
            c1[0] + (c2[0] - c1[0]) * localT,
            c1[1] + (c2[1] - c1[1]) * localT,
            c1[2] + (c2[2] - c1[2]) * localT
        );
    }

    function getTextColorForBg(hex) {
        const [r, g, b] = hexToRgb(hex);
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luminance < 0.54 ? "#ffffff" : "#111111";
    }

    // DOM Elements
    const cardBox = document.getElementById("main-card");
    const modeBtns = document.querySelectorAll(".mode-btn");
    const metricBtns = document.querySelectorAll(".metric-btn");
    const searchInput = document.getElementById("county-search");
    const searchClear = document.getElementById("search-clear");
    const searchSuggestions = document.getElementById("search-suggestions");

    const legendHeader = document.getElementById("legend-header");
    const legendTitle = document.getElementById("legend-title");
    const legendSub = document.getElementById("legend-subtitle");
    const legendBar = document.getElementById("legend-bar");
    const legendTicks = document.getElementById("legend-ticks");

    const mapStage = document.getElementById("map-stage");
    const mapWrap = document.getElementById("map-svg-wrap");
    const tooltip = document.getElementById("map-tooltip");

    const inspectorCard = document.getElementById("inspector-card");
    const inspectorTitle = document.getElementById("inspector-title");
    const inspectorStats = document.getElementById("inspector-stats");
    const inspectorClose = document.getElementById("inspector-close");

    const tableStage = document.getElementById("table-stage");
    const tableCount = document.getElementById("table-count");
    const tableBody = document.getElementById("table-body");
    const tableHeaders = document.querySelectorAll(".data-table thead th");

    let pymChild = null;
    let countyPaths = null;

    // ------------------------------------------------------------
    // WordPress VIP / dfm-iframe / Pym.js Auto-Resize Integration
    // ------------------------------------------------------------
    function notifyFrameHeight() {
        const height = Math.ceil(document.documentElement.scrollHeight);

        if (pymChild && typeof pymChild.sendHeight === "function") {
            pymChild.sendHeight();
        }

        // Fallback postMessage payloads supported by DFM / WordPress VIP iframe resizers
        if (window.parent && window.parent !== window) {
            try {
                window.parent.postMessage({ type: "embed-size", height: height }, "*");
                window.parent.postMessage({ sentinel: "amp", type: "embed-size", height: height }, "*");
                window.parent.postMessage(JSON.stringify({ dfmIframeHeight: height, height: height }), "*");
            } catch (err) {
                // Ignore cross-origin frame restrictions if any
            }
        }
    }

    function initIframeResizer() {
        if (window.pym && typeof window.pym.Child === "function") {
            pymChild = new window.pym.Child({ polling: 300 });
        }
        if (typeof ResizeObserver !== "undefined") {
            const ro = new ResizeObserver(() => notifyFrameHeight());
            ro.observe(document.body);
        }
        window.addEventListener("load", notifyFrameHeight);
        window.addEventListener("resize", notifyFrameHeight);
    }

    // ------------------------------------------------------------
    // Legend Rendering
    // ------------------------------------------------------------
    function updateLegend() {
        const cfg = METRICS[state.metric];
        const isPercent = cfg.rampType === "percent";

        cardBox.classList.toggle("percent-mode", isPercent);
        tooltip.classList.toggle("percent-mode", isPercent);

        legendTitle.textContent = cfg.legendTitle;
        legendSub.textContent = cfg.legendSub;
        legendBar.style.background = `linear-gradient(to right, ${cfg.stops.join(", ")})`;

        legendTicks.innerHTML = cfg.ticks.map(t => `<span>${t}</span>`).join("");
    }

    // ------------------------------------------------------------
    // Tooltip & Mobile/Search Inspector Rendering
    // ------------------------------------------------------------
    function buildTooltipHTML(d) {
        const rank = RANKS[state.metric].get(d.fips);
        const rows = [
            { key: "mar2026", label: "March 2026 avg.", val: METRICS.mar2026.format(d.mar2026) },
            { key: "mar2022", label: "March 2022 avg.", val: METRICS.mar2022.format(d.mar2022) },
            { key: "pctChange", label: "Percent change", val: METRICS.pctChange.format(d.pctChange) },
            { key: "dollarChange", label: "Dollar increase", val: METRICS.dollarChange.format(d.dollarChange) }
        ];

        return `
            <div class="tt-county">
                <span>${d.county} County</span>
                <span class="tt-rank">#${rank} of 67</span>
            </div>
            <div class="tt-grid">
                ${rows.map(r => `
                    <div class="${r.key === state.metric ? "tt-row-active" : ""}" style="display:contents;">
                        <span class="tt-label">${r.label}</span>
                        <span class="tt-val">${r.val}</span>
                    </div>
                `).join("")}
            </div>
        `;
    }

    function positionTooltip(clientX, clientY) {
        const pad = 14;
        const rect = tooltip.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        let left = clientX + pad;
        let top = clientY - rect.height - pad;

        if (left + rect.width + 10 > vw) {
            left = clientX - rect.width - pad;
        }
        if (left < 8) left = 8;

        if (top < 8) {
            top = clientY + pad;
        }
        if (top + rect.height + 8 > vh) {
            top = Math.max(8, vh - rect.height - 8);
        }

        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
    }

    function updateInspectorCard() {
        if (!state.selectedFips) {
            inspectorCard.classList.remove("open");
            notifyFrameHeight();
            return;
        }
        const d = DATA_BY_FIPS.get(state.selectedFips);
        if (!d) return;

        const rank = RANKS[state.metric].get(d.fips);
        inspectorTitle.textContent = `${d.county} County — Ranked #${rank} of 67 (${METRICS[state.metric].label.toLowerCase()})`;

        const items = [
            { key: "mar2026", label: "March 2026", val: METRICS.mar2026.format(d.mar2026) },
            { key: "mar2022", label: "March 2022", val: METRICS.mar2022.format(d.mar2022) },
            { key: "pctChange", label: "Pct. change", val: METRICS.pctChange.format(d.pctChange) },
            { key: "dollarChange", label: "Dollar change", val: METRICS.dollarChange.format(d.dollarChange) }
        ];

        inspectorStats.innerHTML = items.map(item => `
            <div class="inspector-stat ${item.key === state.metric ? "active-stat" : ""}">
                <span class="inspector-stat-label">${item.label}</span>
                <span class="inspector-stat-val">${item.val}</span>
            </div>
        `).join("");

        inspectorCard.classList.add("open");
        notifyFrameHeight();
    }

    // ------------------------------------------------------------
    // D3 + TopoJSON Map Rendering
    // ------------------------------------------------------------
    function initMap() {
        const topoUrl = "https://cdn.jsdelivr.net/npm/us-atlas@3/counties-10m.json";

        d3.json(topoUrl).then(us => {
            const allCounties = topojson.feature(us, us.objects.counties);
            const flFeatures = allCounties.features.filter(f => String(f.id).padStart(5, "0").startsWith("12"));
            const flCollection = { type: "FeatureCollection", features: flFeatures };

            // Internal county mesh and outer Florida state mesh
            const stateMesh = topojson.mesh(
                us,
                us.objects.counties,
                (a, b) => {
                    const aFl = String(a.id).padStart(5, "0").startsWith("12");
                    const bFl = String(b.id).padStart(5, "0").startsWith("12");
                    return (a === b && aFl) || (aFl !== bFl);
                }
            );

            const width = 660;
            const height = 500;

            const projection = d3.geoConicConformal()
                .parallels([29 + 35 / 60, 30 + 45 / 60])
                .rotate([84 + 30 / 60, 0])
                .fitExtent([[14, 14], [width - 14, height - 14]], flCollection);

            const pathGen = d3.geoPath().projection(projection);

            mapWrap.innerHTML = "";
            const svg = d3.select(mapWrap)
                .append("svg")
                .attr("class", "map-svg")
                .attr("viewBox", `0 0 ${width} ${height}`)
                .attr("role", "img")
                .attr("aria-label", "Choropleth map of Florida counties showing homeowner insurance premium changes between March 2022 and March 2026");

            const g = svg.append("g");

            countyPaths = g.selectAll("path.county-path")
                .data(flFeatures, d => String(d.id).padStart(5, "0"))
                .join("path")
                .attr("class", "county-path")
                .attr("d", pathGen)
                .attr("tabindex", "0")
                .attr("aria-label", f => {
                    const rec = DATA_BY_FIPS.get(String(f.id).padStart(5, "0"));
                    return rec ? `${rec.county} County: March 2026 average ${METRICS.mar2026.format(rec.mar2026)}` : "County";
                })
                .attr("fill", f => {
                    const fips = String(f.id).padStart(5, "0");
                    const rec = DATA_BY_FIPS.get(fips);
                    return rec ? getColor(rec[state.metric], state.metric) : "#ddd";
                });

            svg.append("path")
                .datum(stateMesh)
                .attr("class", "state-outline")
                .attr("d", pathGen);

            // Pointer / Touch / Keyboard Interactions
            countyPaths
                .on("pointerenter", function (event, f) {
                    if (event.pointerType === "touch") return;
                    const fips = String(f.id).padStart(5, "0");
                    const rec = DATA_BY_FIPS.get(fips);
                    if (!rec) return;

                    d3.select(this).raise();
                    tooltip.innerHTML = buildTooltipHTML(rec);
                    tooltip.classList.add("visible");
                    positionTooltip(event.clientX, event.clientY);
                })
                .on("pointermove", function (event) {
                    if (event.pointerType === "touch") return;
                    positionTooltip(event.clientX, event.clientY);
                })
                .on("pointerleave", function (event) {
                    if (event.pointerType === "touch") return;
                    tooltip.classList.remove("visible");
                    if (state.selectedFips) {
                        countyPaths.filter(d => String(d.id).padStart(5, "0") === state.selectedFips).raise();
                    }
                })
                .on("click", function (event, f) {
                    event.stopPropagation();
                    const fips = String(f.id).padStart(5, "0");
                    if (state.selectedFips === fips) {
                        state.selectedFips = null;
                    } else {
                        state.selectedFips = fips;
                        d3.select(this).raise();
                    }
                    syncMapSelection();
                    updateInspectorCard();
                })
                .on("keydown", function (event, f) {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        const fips = String(f.id).padStart(5, "0");
                        state.selectedFips = state.selectedFips === fips ? null : fips;
                        syncMapSelection();
                        updateInspectorCard();
                    }
                });

            // Clicking blank SVG clears pinned selection
            svg.on("click", () => {
                if (state.selectedFips) {
                    state.selectedFips = null;
                    syncMapSelection();
                    updateInspectorCard();
                }
            });

            notifyFrameHeight();
        }).catch(err => {
            console.error("Error loading Florida county map geometry:", err);
            mapWrap.innerHTML = `<div class="empty-state">Map geometry unavailable offline. Switch to <strong>Table view</strong> above to explore all 67 counties.</div>`;
            notifyFrameHeight();
        });
    }

    function updateMapColors() {
        if (!countyPaths) return;
        countyPaths.attr("fill", f => {
            const fips = String(f.id).padStart(5, "0");
            const rec = DATA_BY_FIPS.get(fips);
            return rec ? getColor(rec[state.metric], state.metric) : "#ddd";
        });
    }

    function syncMapSelection() {
        if (!countyPaths) return;
        const q = state.searchQuery.trim().toLowerCase();

        countyPaths
            .classed("selected", f => String(f.id).padStart(5, "0") === state.selectedFips)
            .classed("dimmed", f => {
                const fips = String(f.id).padStart(5, "0");
                const rec = DATA_BY_FIPS.get(fips);
                if (!rec) return false;
                if (state.selectedFips) {
                    return fips !== state.selectedFips;
                }
                if (q.length > 0) {
                    return !rec.county.toLowerCase().includes(q);
                }
                return false;
            });

        if (state.selectedFips) {
            countyPaths.filter(f => String(f.id).padStart(5, "0") === state.selectedFips).raise();
        }
    }

    // ------------------------------------------------------------
    // Sortable Table Rendering
    // ------------------------------------------------------------
    function renderTable() {
        const q = state.searchQuery.trim().toLowerCase();
        let filtered = DATA.filter(d => !q || d.county.toLowerCase().includes(q));

        filtered.sort((a, b) => {
            const col = state.sortCol;
            let cmp = 0;
            if (col === "county") {
                cmp = a.county.localeCompare(b.county);
            } else {
                cmp = a[col] - b[col];
            }
            if (cmp === 0) cmp = a.county.localeCompare(b.county);
            return state.sortDir === "asc" ? cmp : -cmp;
        });

        tableCount.textContent = filtered.length === DATA.length
            ? "Showing all 67 Florida counties"
            : `Showing ${filtered.length} of 67 counties matching "${state.searchQuery.trim()}"`;

        // Update header sort indicators
        tableHeaders.forEach(th => {
            const col = th.getAttribute("data-col");
            const isSorted = col === state.sortCol;
            th.classList.toggle("sorted", isSorted);
            th.setAttribute("aria-sort", isSorted ? (state.sortDir === "asc" ? "ascending" : "descending") : "none");
            const arrow = th.querySelector(".sort-arrow");
            if (arrow) {
                arrow.textContent = isSorted ? (state.sortDir === "asc" ? "▲" : "▼") : "↕";
            }
        });

        if (filtered.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" class="empty-state">No Florida county matches "${state.searchQuery}".</td></tr>`;
            notifyFrameHeight();
            return;
        }

        tableBody.innerHTML = filtered.map(d => {
            const activeBg = getColor(d[state.metric], state.metric);
            const activeFg = getTextColorForBg(activeBg);

            const renderCell = (colKey, formatted) => {
                if (colKey === state.metric) {
                    return `<td><span class="val-pill" style="background:${activeBg};color:${activeFg};">${formatted}</span></td>`;
                }
                return `<td>${formatted}</td>`;
            };

            return `
                <tr class="${d.fips === state.selectedFips ? "row-selected" : ""}" data-fips="${d.fips}">
                    <td>${d.county}</td>
                    ${renderCell("mar2022", METRICS.mar2022.format(d.mar2022))}
                    ${renderCell("mar2026", METRICS.mar2026.format(d.mar2026))}
                    ${renderCell("pctChange", METRICS.pctChange.format(d.pctChange))}
                    ${renderCell("dollarChange", METRICS.dollarChange.format(d.dollarChange))}
                </tr>
            `;
        }).join("");

        // Clicking a table row highlights that county if user switches back to map
        tableBody.querySelectorAll("tr[data-fips]").forEach(tr => {
            tr.addEventListener("click", () => {
                const fips = tr.getAttribute("data-fips");
                state.selectedFips = state.selectedFips === fips ? null : fips;
                renderTable();
                syncMapSelection();
                updateInspectorCard();
            });
        });

        notifyFrameHeight();
    }

    // ------------------------------------------------------------
    // Search Autocomplete & Filter Logic
    // ------------------------------------------------------------
    function renderSearchSuggestions() {
        const q = state.searchQuery.trim().toLowerCase();
        if (state.mode !== "map" || q.length === 0) {
            searchSuggestions.classList.remove("open");
            return;
        }

        const matches = DATA.filter(d => d.county.toLowerCase().includes(q)).slice(0, 8);
        if (matches.length === 0) {
            searchSuggestions.innerHTML = `<li style="cursor:default;color:#777;">No matching county</li>`;
            searchSuggestions.classList.add("open");
            return;
        }

        searchSuggestions.innerHTML = matches.map(d => `
            <li data-fips="${d.fips}">
                <span>${d.county} County</span>
                <span class="sug-val">${METRICS[state.metric].format(d[state.metric])}</span>
            </li>
        `).join("");
        searchSuggestions.classList.add("open");

        searchSuggestions.querySelectorAll("li[data-fips]").forEach(li => {
            li.addEventListener("click", () => {
                const fips = li.getAttribute("data-fips");
                const rec = DATA_BY_FIPS.get(fips);
                state.selectedFips = fips;
                state.searchQuery = rec ? rec.county : "";
                searchInput.value = state.searchQuery;
                searchClear.classList.toggle("visible", state.searchQuery.length > 0);
                searchSuggestions.classList.remove("open");
                syncMapSelection();
                updateInspectorCard();
                renderTable();
            });
        });
    }

    // ------------------------------------------------------------
    // Event Listeners
    // ------------------------------------------------------------
    modeBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const nextMode = btn.getAttribute("data-mode");
            if (nextMode === state.mode) return;
            state.mode = nextMode;

            modeBtns.forEach(b => {
                const active = b.getAttribute("data-mode") === state.mode;
                b.classList.toggle("active", active);
                b.setAttribute("aria-selected", active ? "true" : "false");
            });

            const isMap = state.mode === "map";
            mapStage.classList.toggle("hidden", !isMap);
            tableStage.classList.toggle("active", !isMap);
            searchSuggestions.classList.remove("open");

            if (!isMap) {
                tooltip.classList.remove("visible");
                renderTable();
            } else {
                syncMapSelection();
            }
            notifyFrameHeight();
        });
    });

    metricBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const nextMetric = btn.getAttribute("data-metric");
            if (nextMetric === state.metric) return;
            state.metric = nextMetric;

            // Keep table sorted by active metric when user switches metric tabs
            state.sortCol = nextMetric;
            state.sortDir = "desc";

            metricBtns.forEach(b => {
                const active = b.getAttribute("data-metric") === state.metric;
                b.classList.toggle("active", active);
                b.setAttribute("aria-pressed", active ? "true" : "false");
            });

            updateLegend();
            updateMapColors();
            updateInspectorCard();
            renderTable();
        });
    });

    tableHeaders.forEach(th => {
        th.addEventListener("click", () => {
            const col = th.getAttribute("data-col");
            if (state.sortCol === col) {
                state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
            } else {
                state.sortCol = col;
                state.sortDir = col === "county" ? "asc" : "desc";
            }
            renderTable();
        });
    });

    searchInput.addEventListener("input", e => {
        state.searchQuery = e.target.value;
        searchClear.classList.toggle("visible", state.searchQuery.length > 0);
        if (state.searchQuery.trim() === "") {
            state.selectedFips = null;
            updateInspectorCard();
        }
        syncMapSelection();
        renderSearchSuggestions();
        renderTable();
    });

    searchInput.addEventListener("focus", () => {
        if (state.searchQuery.trim().length > 0 && state.mode === "map") {
            renderSearchSuggestions();
        }
    });

    document.addEventListener("click", e => {
        if (!e.target.closest(".search-wrapper")) {
            searchSuggestions.classList.remove("open");
        }
    });

    searchClear.addEventListener("click", () => {
        state.searchQuery = "";
        state.selectedFips = null;
        searchInput.value = "";
        searchClear.classList.remove("visible");
        searchSuggestions.classList.remove("open");
        syncMapSelection();
        updateInspectorCard();
        renderTable();
        searchInput.focus();
    });

    inspectorClose.addEventListener("click", () => {
        state.selectedFips = null;
        if (state.mode === "map" && state.searchQuery.trim() !== "") {
            state.searchQuery = "";
            searchInput.value = "";
            searchClear.classList.remove("visible");
        }
        syncMapSelection();
        updateInspectorCard();
        renderTable();
    });

    // Initialize everything
    updateLegend();
    initMap();
    renderTable();
    initIframeResizer();
})();
