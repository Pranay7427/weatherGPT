// Sector-Specific Decision Support UI Handlers
let currentSector = "agriculture";
let currentCrop = "Wheat";

async function loadSectorAdvisory(sector = "agriculture") {
    currentSector = sector;
    const state = window.weatherAppState || { lat: 28.6139, lon: 77.2090, cityName: "New Delhi" };

    document.querySelectorAll(".sector-pill").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.sector === sector);
    });

    const container = document.getElementById("advisory-detail-container");
    if (!container) return;

    container.innerHTML = `<div class="glass-card" style="text-align:center;padding:36px;color:var(--text-muted);">Loading ${sector} intelligence...</div>`;

    try {
        const resp = await fetch(`/api/advisory?sector=${sector}&lat=${state.lat}&lon=${state.lon}&name=${encodeURIComponent(state.cityName)}&crop=${encodeURIComponent(currentCrop)}`);
        if (!resp.ok) throw new Error("Advisory fetch failed");
        const json = await resp.json();
        renderAdvisoryContent(sector, json.data);
    } catch (e) {
        console.error("Advisory error:", e);
        container.innerHTML = `<div class="glass-card" style="color:var(--danger);padding:20px;">Failed to load advisory. Please try again.</div>`;
    }
}

function renderAdvisoryContent(sector, data) {
    const container = document.getElementById("advisory-detail-container");
    if (!container) return;

    if (sector === "agriculture") {
        container.innerHTML = `
            <div class="glass-card" style="margin-bottom:16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                    <div>
                        <h3 class="section-title">🌾 Precision Crop-Weather Advisory</h3>
                        <p class="section-subtitle">${data.summary}</p>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <label style="font-size:12.5px;color:var(--text-muted);font-weight:600;">Crop:</label>
                        <select id="crop-select" onchange="onCropChange(this.value)" style="background:var(--bg-input);color:var(--text-main);border:1px solid var(--border-glass);padding:8px 12px;border-radius:10px;outline:none;font-family:inherit;font-size:13px;">
                            <option value="Wheat" ${currentCrop === "Wheat" ? "selected" : ""}>Wheat (गेहूं)</option>
                            <option value="Rice / Paddy" ${currentCrop === "Rice / Paddy" ? "selected" : ""}>Rice / Paddy (धान)</option>
                            <option value="Cotton" ${currentCrop === "Cotton" ? "selected" : ""}>Cotton (कपास)</option>
                            <option value="Mustard" ${currentCrop === "Mustard" ? "selected" : ""}>Mustard (सरसों)</option>
                            <option value="Vegetables" ${currentCrop === "Vegetables" ? "selected" : ""}>Vegetables (सब्जियां)</option>
                        </select>
                    </div>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:16px;">
                <div class="glass-card" style="border-left:4px solid ${data.irrigation.color};">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-weight:700;font-size:15px;">💧 Irrigation Management</span>
                        <span style="background:${data.irrigation.color}22;color:${data.irrigation.color};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;">${data.irrigation.status}</span>
                    </div>
                    <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">${data.irrigation.advice}</p>
                </div>

                <div class="glass-card" style="border-left:4px solid ${data.spraying.color};">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-weight:700;font-size:15px;">🧪 Pesticide Spray Window</span>
                        <span style="background:${data.spraying.color}22;color:${data.spraying.color};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;">${data.spraying.status}</span>
                    </div>
                    <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">${data.spraying.advice}</p>
                </div>

                <div class="glass-card" style="border-left:4px solid ${data.pest_disease.color};">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-weight:700;font-size:15px;">🐛 Pest &amp; Disease Risk</span>
                        <span style="background:${data.pest_disease.color}22;color:${data.pest_disease.color};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;">${data.pest_disease.risk_level}</span>
                    </div>
                    <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">${data.pest_disease.advice}</p>
                </div>

                <div class="glass-card" style="border-left:4px solid var(--primary);">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-weight:700;font-size:15px;">🐄 Livestock Thermal Comfort</span>
                        <span style="background:rgba(96,165,250,0.18);color:var(--primary);padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;">THI: ${data.livestock.thi_score} (${data.livestock.status})</span>
                    </div>
                    <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">${data.livestock.advice}</p>
                </div>
            </div>
        `;
    } else if (sector === "aviation") {
        container.innerHTML = `
            <div class="glass-card" style="margin-bottom:16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                    <div>
                        <h3 class="section-title">✈️ ICAO Aviation Meteorological Briefing</h3>
                        <p class="section-subtitle">Station: ${data.icao_station} · Ceiling: ${data.ceiling} · Visibility: ${data.visibility_meters} m</p>
                    </div>
                    <div style="background:${data.category_color}22;border:1px solid ${data.category_color};color:${data.category_color};padding:6px 14px;border-radius:10px;font-weight:700;font-size:13px;">
                        ${data.flight_category}
                    </div>
                </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:16px;">
                <div class="glass-card">
                    <div class="card-title-sm" style="margin-bottom:8px;">RAW METAR (Aviation Routine Weather Report)</div>
                    <code style="display:block;background:var(--bg-input);border:1px solid var(--border-glass);padding:12px 14px;border-radius:10px;color:var(--primary);font-family:monospace;font-size:13.5px;">${data.metar}</code>
                </div>

                <div class="glass-card">
                    <div class="card-title-sm" style="margin-bottom:8px;">TERMINAL AERODROME FORECAST (TAF)</div>
                    <code style="display:block;background:var(--bg-input);border:1px solid var(--border-glass);padding:12px 14px;border-radius:10px;color:var(--secondary);font-family:monospace;font-size:13.5px;">${data.taf}</code>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));gap:16px;">
                    <div class="glass-card">
                        <div style="font-weight:700;margin-bottom:8px;">💨 Wind &amp; Crosswind Analysis</div>
                        <p style="font-size:13.5px;color:var(--text-secondary);">Surface Wind: <b>${data.wind}</b></p>
                        <p style="font-size:13.5px;color:var(--text-secondary);margin-top:4px;">Crosswind Component: <b>${data.crosswind_kt} knots</b></p>
                        <p style="font-size:13.5px;color:var(--text-secondary);margin-top:4px;">Runway Advice: <span style="color:var(--primary);font-weight:600;">${data.runway_recommendation}</span></p>
                    </div>

                    <div class="glass-card">
                        <div style="font-weight:700;margin-bottom:8px;">⚠️ Flight Hazards Advisory</div>
                        <ul style="padding-left:18px;font-size:13px;color:var(--text-secondary);line-height:1.6;">
                            ${data.hazards.filter(h => h).map(h => `<li>${h}</li>`).join("") || "<li>No significant terminal convective hazards. Normal operations.</li>"}
                        </ul>
                    </div>
                </div>
            </div>
        `;
    } else if (sector === "marine") {
        container.innerHTML = `
            <div class="glass-card" style="margin-bottom:16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                    <div>
                        <h3 class="section-title">🚢 Maritime &amp; Coastal Safety Bulletin</h3>
                        <p class="section-subtitle">Region: ${data.location} · Sea State: ${data.sea_state}</p>
                    </div>
                    <div style="background:${data.safety_color}22;border:1px solid ${data.safety_color};color:${data.safety_color};padding:6px 14px;border-radius:10px;font-weight:700;font-size:13px;">
                        ${data.safety_level}
                    </div>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:16px;margin-bottom:16px;">
                <div class="glass-card">
                    <div class="metric-box-title">Significant Wave Height</div>
                    <div style="font-size:28px;font-weight:800;color:var(--primary);margin:6px 0;">${data.sig_wave_height_m} m</div>
                    <div class="metric-box-sub">Douglas Sea Scale</div>
                </div>
                <div class="glass-card">
                    <div class="metric-box-title">Swell Wave Period</div>
                    <div style="font-size:28px;font-weight:800;color:var(--success);margin:6px 0;">${data.swell_period_sec} s</div>
                    <div class="metric-box-sub">Peak oceanic energy cycle</div>
                </div>
                <div class="glass-card">
                    <div class="metric-box-title">Coastal Wind / Gusts</div>
                    <div style="font-size:28px;font-weight:800;color:var(--warning);margin:6px 0;">${data.wind_knots} kt</div>
                    <div class="metric-box-sub">Gusts up to ${data.wind_gusts_knots} kt</div>
                </div>
            </div>

            <div class="glass-card" style="border-left:4px solid ${data.safety_color};">
                <h4 style="font-size:15px;font-weight:700;margin-bottom:6px;">⚓ Fishermen &amp; Port Operations Guidance</h4>
                <p style="font-size:14px;color:var(--text-secondary);line-height:1.55;">${data.guidance}</p>
            </div>
        `;
    } else if (sector === "urban") {
        container.innerHTML = `
            <div class="glass-card" style="margin-bottom:16px;">
                <h3 class="section-title">🏙️ Smart City Resilience &amp; Inundation Risk</h3>
                <p class="section-subtitle">City: ${data.location} · ${data.air_quality_summary}</p>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:16px;">
                <div class="glass-card" style="border-left:4px solid ${data.uhi_color};">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-weight:700;font-size:15px;">🔥 Urban Heat Island (UHI)</span>
                        <span style="background:${data.uhi_color}22;color:${data.uhi_color};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;">Index: ${data.uhi_index}/10</span>
                    </div>
                    <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">${data.uhi_status}: Surface heat absorption intensified by concrete density and diurnal stagnation.</p>
                </div>

                <div class="glass-card" style="border-left:4px solid ${data.flood_color};">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-weight:700;font-size:15px;">🌊 Urban Waterlogging Hazard</span>
                        <span style="background:${data.flood_color}22;color:${data.flood_color};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;">${data.flood_status} (${data.flood_risk_pct}%)</span>
                    </div>
                    <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">Drainage storm load probability calculated from rainfall intensity against impermeable surface runoff coefficients.</p>
                </div>

                <div class="glass-card" style="border-left:4px solid ${data.labor_color};grid-column:1 / -1;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-weight:700;font-size:15px;">🏗️ Outdoor Labor &amp; Construction Safety</span>
                        <span style="background:${data.labor_color}22;color:${data.labor_color};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;">${data.labor_suitability}</span>
                    </div>
                    <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">${data.labor_action}</p>
                </div>
            </div>
        `;
    }
}

function onCropChange(crop) {
    currentCrop = crop;
    loadSectorAdvisory("agriculture");
}

window.loadSectorAdvisory = loadSectorAdvisory;
window.onCropChange = onCropChange;
