// WeatherGPT Master Client Orchestrator
const weatherAppState = {
    lat: 28.6139,
    lon: 77.2090,
    cityName: "New Delhi",
    lang: "en",
    timezone: "Asia/Kolkata",
    utcOffsetSeconds: 19800,
    atmosphere: "sunny",
    currentWeather: null,
    alerts: []
};

window.weatherAppState = weatherAppState;

let deferredInstallPrompt = null;

document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initClock();
    initAtmosphericCanvas();
    initEventListeners();
    initChatUI();
    initWebSocket();
    initPWA();
    loadWeatherData(weatherAppState.lat, weatherAppState.lon, weatherAppState.cityName);
});

function initPWA() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/static/sw.js')
            .then(() => console.log("WeatherGPT PWA Service Worker Registered"))
            .catch(err => console.log("Service Worker Registration error:", err));
    }

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        const installBtn = document.getElementById("btn-install-app");
        if (installBtn) {
            installBtn.style.display = "inline-flex";
            installBtn.onclick = () => {
                deferredInstallPrompt.prompt();
                deferredInstallPrompt.userChoice.then((choice) => {
                    if (choice.outcome === 'accepted') {
                        installBtn.style.display = "none";
                    }
                    deferredInstallPrompt = null;
                });
            };
        }
    });
}

function initEventListeners() {
    // Tab switching across Sidebar & Mobile Bottom Nav
    document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const targetTab = btn.dataset.tab;
            if (targetTab) switchTab(targetTab);
        });
    });

    // Theme toggle (Dark default / Light)
    const themeBtn = document.getElementById("btn-theme-toggle");
    if (themeBtn) {
        themeBtn.addEventListener("click", () => {
            const currentTheme = document.body.getAttribute("data-theme") === "light" ? "light" : "dark";
            const newTheme = currentTheme === "light" ? "dark" : "light";
            applyTheme(newTheme);
        });
    }

    // Language switcher
    const langSelect = document.getElementById("lang-select");
    if (langSelect) {
        langSelect.addEventListener("change", (e) => {
            setLanguage(e.target.value);
        });
    }

    // Overview quick AI enter key
    const overviewAiInput = document.getElementById("overview-ai-input");
    if (overviewAiInput) {
        overviewAiInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                submitOverviewAI();
            }
        });
    }

    // Search bar input debouncing & outside click close
    const searchInput = document.getElementById("city-search-input");
    let debounceTimer = null;
    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            clearTimeout(debounceTimer);
            const val = e.target.value.trim();
            if (val.length < 2) {
                hideLocationDropdown();
                return;
            }
            debounceTimer = setTimeout(() => {
                fetchLocationSuggestions(val);
            }, 300);
        });
    }

    document.addEventListener("click", (e) => {
        if (!e.target.closest(".search-input-wrapper")) {
            hideLocationDropdown();
        }
    });

    // Geolocation button
    const locateBtn = document.getElementById("btn-locate-me");
    if (locateBtn) {
        locateBtn.addEventListener("click", handleGeolocation);
    }

    // Voice mic button
    const micBtn = document.getElementById("btn-voice-mic");
    if (micBtn) {
        micBtn.addEventListener("click", () => {
            const bcpMap = {
                "en": "en-IN", "hi": "hi-IN", "bn": "bn-IN", "te": "te-IN",
                "ta": "ta-IN", "mr": "mr-IN", "gu": "gu-IN", "kn": "kn-IN"
            };
            window.voiceAssistant.startListening(bcpMap[weatherAppState.lang] || "en-IN");
        });
    }

    // Phone QR Modal
    const phoneBtn = document.getElementById("btn-open-phone");
    const closePhoneBtn = document.getElementById("btn-close-phone");
    const phoneModal = document.getElementById("phone-modal");

    if (phoneBtn && phoneModal) {
        phoneBtn.addEventListener("click", () => {
            let hostIp = window.location.hostname;
            if (hostIp === "localhost" || hostIp === "127.0.0.1") {
                hostIp = "10.72.55.222";
            }
            const phoneUrl = `http://${hostIp}:8000`;
            const displayEl = document.getElementById("phone-url-display");
            const qrImg = document.getElementById("phone-qr-img");

            if (displayEl) displayEl.innerText = phoneUrl;
            if (qrImg) {
                qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(phoneUrl)}`;
            }
            phoneModal.style.display = "flex";
        });
    }
    if (closePhoneBtn && phoneModal) {
        closePhoneBtn.addEventListener("click", () => {
            phoneModal.style.display = "none";
        });
    }

    // Settings Modal
    const settingsBtn = document.getElementById("btn-open-settings");
    const closeSettingsBtn = document.getElementById("btn-close-settings");
    const saveSettingsBtn = document.getElementById("btn-save-settings");
    const settingsModal = document.getElementById("settings-modal");

    if (settingsBtn && settingsModal) {
        settingsBtn.addEventListener("click", () => {
            const keyInput = document.getElementById("gemini-api-key-input");
            if (keyInput) {
                keyInput.value = localStorage.getItem("weathergpt_gemini_key") || "";
            }
            settingsModal.style.display = "flex";
        });
    }
    if (closeSettingsBtn && settingsModal) {
        closeSettingsBtn.addEventListener("click", () => {
            settingsModal.style.display = "none";
        });
    }
    if (saveSettingsBtn && settingsModal) {
        saveSettingsBtn.addEventListener("click", () => {
            const keyInput = document.getElementById("gemini-api-key-input");
            if (keyInput) {
                localStorage.setItem("weathergpt_gemini_key", keyInput.value.trim());
                settingsModal.style.display = "none";
            }
        });
    }
}

function switchTab(tabId) {
    document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.tab === tabId);
    });
    document.querySelectorAll(".tab-pane").forEach(pane => {
        pane.classList.toggle("active", pane.id === `tab-${tabId}`);
    });

    if (tabId === "radar") {
        setTimeout(() => {
            window.initWeatherMap(weatherAppState.lat, weatherAppState.lon, weatherAppState.cityName);
        }, 120);
    } else if (tabId === "nwp") {
        loadNWPData();
    } else if (tabId === "climate") {
        loadClimateData();
    } else if (tabId === "alerts") {
        loadAlertsView();
    }
}

window.switchTab = switchTab;

async function fetchLocationSuggestions(query) {
    try {
        const resp = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!resp.ok) return;
        const data = await resp.json();
        showLocationDropdown(data.results || []);
    } catch (e) {
        console.error("Geocoding fetch error:", e);
    }
}

function showLocationDropdown(items) {
    const dropdown = document.getElementById("location-dropdown");
    if (!dropdown) return;
    if (items.length === 0) {
        dropdown.style.display = "none";
        return;
    }

    dropdown.innerHTML = items.map(item => `
        <div class="location-item" onclick="selectLocation(${item.latitude}, ${item.longitude}, '${item.name.replace(/'/g, "\\'")}')">
            <div>
                <div class="location-item-name">${item.name}</div>
                <div class="location-item-sub">${item.display_name}</div>
            </div>
            <span style="font-size:12px;color:var(--primary);font-weight:600;">Select</span>
        </div>
    `).join("");

    dropdown.style.display = "block";
}

function hideLocationDropdown() {
    const dropdown = document.getElementById("location-dropdown");
    if (dropdown) dropdown.style.display = "none";
}

function selectLocation(lat, lon, cityName) {
    weatherAppState.lat = lat;
    weatherAppState.lon = lon;
    weatherAppState.cityName = cityName;

    const input = document.getElementById("city-search-input");
    if (input) input.value = cityName;
    hideLocationDropdown();

    loadWeatherData(lat, lon, cityName);

    // Refresh currently open secondary tab if active
    const activePane = document.querySelector(".tab-pane.active");
    if (activePane) {
        const activeId = activePane.id.replace("tab-", "");
        if (activeId !== "dashboard" && activeId !== "chat") {
            switchTab(activeId);
        }
    }
}

function handleGeolocation() {
    if (!("geolocation" in navigator)) {
        alert("Geolocation is not supported on this device.");
        return;
    }

    const input = document.getElementById("city-search-input");
    if (input) input.value = "Detecting location...";

    navigator.geolocation.getCurrentPosition(
        async (pos) => {
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            let detectedName = "";

            try {
                const geoResp = await fetch(`/api/reverse-geocode?lat=${lat}&lon=${lon}`);
                if (geoResp.ok) {
                    const geoData = await geoResp.json();
                    if (geoData.name && !geoData.name.startsWith("Location (")) {
                        detectedName = geoData.name;
                    }
                }
            } catch (e) {
                console.warn("Backend reverse-geocode error:", e);
            }

            if (!detectedName) {
                try {
                    const clientResp = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
                    if (clientResp.ok) {
                        const data = await clientResp.json();
                        const city = data.city || data.locality || data.principalSubdivision;
                        const state = data.principalSubdivision;
                        if (city && state && city !== state) {
                            detectedName = `${city}, ${state}`;
                        } else if (city) {
                            detectedName = city;
                        }
                    }
                } catch (e) {
                    console.warn("Client reverse-geocode error:", e);
                }
            }

            if (!detectedName) {
                detectedName = `GPS (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`;
            }

            selectLocation(lat, lon, detectedName);
        },
        (err) => {
            console.warn("Geolocation error:", err);
            if (input) input.value = weatherAppState.cityName || "";
            alert("Could not access GPS location. Please check browser permissions or search your city.");
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
}

async function loadWeatherData(lat, lon, cityName) {
    try {
        const resp = await fetch(`/api/weather?lat=${lat}&lon=${lon}&name=${encodeURIComponent(cityName)}`);
        if (!resp.ok) throw new Error("Weather request failed");
        const data = await resp.json();
        weatherAppState.currentWeather = data;
        weatherAppState.alerts = data.alerts || [];

        if (data.timezone) weatherAppState.timezone = data.timezone;
        if (data.utc_offset_seconds !== undefined) weatherAppState.utcOffsetSeconds = data.utc_offset_seconds;

        renderLiveDashboard(data);
        updateAlertTicker(data.alerts);

        if (data.current) {
            setWeatherAtmosphere(data.current.weather_code, data.current.is_day);
        }

        if (data.hourly && data.hourly.length > 0) {
            renderHourlyStrip(data.hourly.slice(0, 24), data.current ? data.current.is_day : true);
            window.renderHourlyChart(data.hourly.slice(0, 24));
        }
    } catch (e) {
        console.error("Load weather failed:", e);
    }
}

function renderLiveDashboard(data) {
    const curr = data.current || {};
    const aqi = data.aqi || {};
    const daily = data.daily || [];
    const hourly = data.hourly || [];
    const cityLabel = data.location_name || weatherAppState.cityName;

    document.querySelectorAll(".display-current-city").forEach(el => {
        el.innerText = cityLabel;
    });

    const tempVal = Math.round(curr.temperature ?? 28);
    const feelsVal = Math.round(curr.apparent_temperature ?? tempVal + 1);
    const todayMax = daily[0] ? Math.round(daily[0].temp_max) : tempVal + 3;
    const todayMin = daily[0] ? Math.round(daily[0].temp_min) : tempVal - 6;

    // Sidebar station card & chat live pill
    const sideTemp = document.getElementById("sidebar-station-temp");
    const sideCond = document.getElementById("sidebar-station-cond");
    const chatPill = document.getElementById("chat-live-context-pill");
    if (sideTemp) sideTemp.innerText = `${tempVal}°C`;
    if (sideCond) sideCond.innerText = curr.condition || "Clear";
    if (chatPill) chatPill.innerText = `· ${tempVal}°C · ${curr.condition || "Clear"}`;

    // Hero metrics
    const tempEl = document.getElementById("hero-temperature");
    const condEl = document.getElementById("hero-condition-text");
    const feelsEl = document.getElementById("hero-feels-like");
    const hlEl = document.getElementById("hero-high-low");
    const iconEl = document.getElementById("hero-weather-icon");

    if (tempEl) tempEl.innerText = tempVal;
    if (condEl) condEl.innerText = curr.condition || "Clear";
    if (feelsEl) feelsEl.innerText = `Feels like ${feelsVal}°`;
    if (hlEl) hlEl.innerText = `H:${todayMax}° L:${todayMin}°`;
    if (iconEl) iconEl.innerHTML = getWeatherSvg(curr.weather_code, curr.is_day, 108);

    // 4 Metric pills
    const humEl = document.getElementById("val-humidity");
    const windEl = document.getElementById("val-wind");
    const pressEl = document.getElementById("val-pressure");
    const aqiEl = document.getElementById("val-aqi");
    const aqiCatEl = document.getElementById("val-aqi-category");

    if (humEl) humEl.innerText = `${curr.humidity ?? 60}%`;
    if (windEl) windEl.innerText = `${Math.round(curr.wind_speed ?? 12)} km/h`;
    if (pressEl) pressEl.innerText = `${Math.round(curr.pressure ?? 1012)} hPa`;
    if (aqiEl) {
        aqiEl.innerText = aqi.us_aqi ?? 75;
        aqiEl.style.color = aqi.color || "#22C55E";
    }
    if (aqiCatEl) {
        aqiCatEl.innerText = aqi.category || "Moderate";
        aqiCatEl.style.color = aqi.color || "#F59E0B";
    }

    // Solar, Sunrise, Sunset & UV Card
    renderSolarAndUV(curr, daily[0], hourly[0]);

    // Immediate Guidance ("What should I do?")
    renderImmediateGuidance(curr, daily, aqi, data.alerts || []);

    // 7-Day Forecast with Visual Range Bars
    renderSevenDayForecast(daily);
}

function formatClockHHMM(isoOrClock) {
    if (!isoOrClock) return "--:--";
    if (isoOrClock.includes("T")) {
        return isoOrClock.split("T")[1].slice(0, 5);
    }
    return isoOrClock.slice(0, 5);
}

function renderSolarAndUV(curr, todayDaily, nowHourly) {
    const sunriseStr = formatClockHHMM(todayDaily ? todayDaily.sunrise : "06:05");
    const sunsetStr = formatClockHHMM(todayDaily ? todayDaily.sunset : "18:30");
    const uvVal = Number(nowHourly && nowHourly.uv_index !== undefined ? nowHourly.uv_index : (todayDaily ? todayDaily.uv_index_max : 5)).toFixed(1);

    const srEl = document.getElementById("val-sunrise");
    const ssEl = document.getElementById("val-sunset");
    const uvBadge = document.getElementById("val-uv-badge");
    const uvMarker = document.getElementById("uv-marker");
    const cloudEl = document.getElementById("val-cloud-cover");
    const progFill = document.getElementById("solar-progress-fill");
    const sunDot = document.getElementById("solar-sun-dot");

    if (srEl) srEl.innerText = sunriseStr;
    if (ssEl) ssEl.innerText = sunsetStr;
    if (cloudEl) cloudEl.innerText = `Clouds: ${curr.cloud_cover ?? 25}%`;

    const uvNum = parseFloat(uvVal);
    let uvCat = "Low";
    let uvColor = "#22C55E";
    if (uvNum >= 8) { uvCat = "Very High"; uvColor = "#EF4444"; }
    else if (uvNum >= 6) { uvCat = "High"; uvColor = "#F97316"; }
    else if (uvNum >= 3) { uvCat = "Moderate"; uvColor = "#F59E0B"; }

    if (uvBadge) {
        uvBadge.innerText = `UV ${Math.round(uvNum)} · ${uvCat}`;
        uvBadge.style.color = uvColor;
        uvBadge.style.borderColor = `${uvColor}44`;
        uvBadge.style.background = `${uvColor}1E`;
    }
    if (uvMarker) {
        const pct = Math.max(4, Math.min(96, (uvNum / 11) * 100));
        uvMarker.style.left = `${pct}%`;
    }

    // Approximate daylight progress between sunrise & sunset
    const now = new Date();
    const minutesNow = now.getHours() * 60 + now.getMinutes();
    const [srH, srM] = sunriseStr.split(":").map(Number);
    const [ssH, ssM] = sunsetStr.split(":").map(Number);
    const srTotal = (srH || 6) * 60 + (srM || 0);
    const ssTotal = (ssH || 18) * 60 + (ssM || 30);
    let solarPct = 50;
    if (ssTotal > srTotal) {
        solarPct = Math.max(0, Math.min(100, ((minutesNow - srTotal) / (ssTotal - srTotal)) * 100));
    }
    if (progFill) progFill.style.width = `${solarPct}%`;
    if (sunDot) sunDot.style.left = `${solarPct}%`;
}

function renderImmediateGuidance(curr, daily, aqi, alerts) {
    const textEl = document.getElementById("overview-guidance-text");
    const dotEl = document.getElementById("guidance-dot");
    if (!textEl) return;

    const topAlert = alerts && alerts[0];
    const maxRainProb = daily[0] ? (daily[0].precip_prob_max || 0) : 0;
    const temp = curr.temperature ?? 28;
    const usAqi = aqi.us_aqi ?? 75;

    let msg = "";
    let dotColor = "#22C55E";

    if (topAlert && topAlert.color_code !== "GREEN") {
        msg = `${topAlert.event}: ${topAlert.instruction}`;
        dotColor = topAlert.color || "#EF4444";
    } else if (maxRainProb >= 55 || (curr.precipitation ?? 0) > 0.5) {
        msg = `Rain likelihood reaches ${maxRainProb}% today. Carry an umbrella and avoid open-field agrochemical spraying.`;
        dotColor = "#60A5FA";
    } else if (temp >= 39) {
        msg = `High thermal load (${Math.round(temp)}°C). Limit strenuous outdoor work between 12:00–16:00 and stay hydrated.`;
        dotColor = "#F59E0B";
    } else if (usAqi >= 150) {
        msg = `Elevated AQI (${usAqi} · ${aqi.category}). Sensitive groups should reduce prolonged outdoor exertion.`;
        dotColor = "#F97316";
    } else {
        msg = `Stable conditions (${Math.round(temp)}°C, ${maxRainProb}% rain chance). Favorable window for travel, commuting, and outdoor operations.`;
        dotColor = "#22C55E";
    }

    textEl.innerText = msg;
    if (dotEl) {
        dotEl.style.background = dotColor;
        dotEl.style.boxShadow = `0 0 8px ${dotColor}`;
    }
}

function renderHourlyStrip(hourlyList, isDay) {
    const container = document.getElementById("hourly-strip-container");
    if (!container || !hourlyList.length) return;

    container.innerHTML = hourlyList.slice(0, 16).map((h, idx) => {
        const d = new Date(h.time);
        const hr = d.getHours();
        const label = idx === 0 ? "Now" : `${hr.toString().padStart(2, "0")}:00`;
        const hourIsDay = hr >= 6 && hr < 19 ? true : (idx === 0 ? isDay : false);
        const prob = Math.round(h.precipitation_prob ?? 0);
        const iconSvg = getWeatherSvgByIconName(h.icon, hourIsDay, 28);

        return `
            <div class="hourly-pill-card ${idx === 0 ? 'is-now' : ''}">
                <span class="hourly-pill-time">${label}</span>
                ${iconSvg}
                <span class="hourly-pill-temp">${Math.round(h.temperature)}°</span>
                <span class="hourly-pill-rain">${prob > 0 ? `${prob}%` : '·'}</span>
            </div>
        `;
    }).join("");
}

function toggleHourlyView(mode) {
    document.querySelectorAll("[data-hourly-view]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.hourlyView === mode);
    });
    const strip = document.getElementById("hourly-strip-container");
    const chart = document.getElementById("hourly-chart-wrapper");
    if (strip) strip.style.display = mode === "chart" ? "none" : "flex";
    if (chart) chart.style.display = mode === "strip" ? "none" : "block";
}

function renderSevenDayForecast(daily) {
    const dailyContainer = document.getElementById("daily-forecast-container");
    if (!dailyContainer || !daily.length) return;

    const weekMin = Math.min(...daily.map(d => d.temp_min));
    const weekMax = Math.max(...daily.map(d => d.temp_max));
    const span = Math.max(1, weekMax - weekMin);

    dailyContainer.innerHTML = daily.map((d, idx) => {
        const dateObj = new Date(d.date);
        const dayName = idx === 0
            ? "Today"
            : dateObj.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
        const leftPct = ((d.temp_min - weekMin) / span) * 100;
        const widthPct = Math.max(10, ((d.temp_max - d.temp_min) / span) * 100);
        const iconSvg = getWeatherSvgByIconName(d.icon, true, 24);

        return `
            <div class="daily-row">
                <div class="daily-day">${dayName}</div>
                <div class="daily-cond-wrap">
                    ${iconSvg}
                    <span class="daily-cond-text">${d.condition}</span>
                </div>
                <div class="daily-rain">💧 ${d.precip_prob_max}%</div>
                <div class="daily-range-wrap">
                    <span class="daily-min">${Math.round(d.temp_min)}°</span>
                    <div class="daily-bar-track">
                        <div class="daily-bar-fill" style="left:${leftPct}%;width:${widthPct}%;"></div>
                    </div>
                    <span class="daily-max">${Math.round(d.temp_max)}°</span>
                </div>
            </div>
        `;
    }).join("");
}

// ==========================================================================
// Overview Quick AI Widget
// ==========================================================================
async function submitOverviewAI() {
    const input = document.getElementById("overview-ai-input");
    const preview = document.getElementById("overview-ai-preview");
    if (!input || !preview) return;
    const query = input.value.trim();
    if (!query) return;

    preview.innerHTML = `
        <div class="preview-badge">ANALYZING TELEMETRY...</div>
        <p class="preview-body">Querying live observations and NWP consensus for ${weatherAppState.cityName}...</p>
    `;

    try {
        const data = await window.queryWeatherGPTApi(query);
        const formatted = window.formatMarkdown ? window.formatMarkdown(data.text) : data.text;
        preview.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span class="preview-badge">⚡ ${data.source || "WeatherGPT Core"}</span>
                <button class="btn-ghost-sm" onclick="openPromptInAssistant('${query.replace(/'/g, "\\'")}')">Open Full Chat &rarr;</button>
            </div>
            <div class="preview-body" style="max-height:170px;overflow-y:auto;">${formatted}</div>
        `;
    } catch (e) {
        preview.innerHTML = `
            <div class="preview-badge" style="color:var(--danger);">ERROR</div>
            <p class="preview-body">Could not fetch AI response right now. Try opening the AI Assistant view.</p>
        `;
    }
}

function askFromOverview(promptText) {
    const input = document.getElementById("overview-ai-input");
    if (input) {
        input.value = promptText;
        submitOverviewAI();
    }
}

function openPromptInAssistant(promptText) {
    switchTab("chat");
    if (window.sendQuickPrompt) {
        window.sendQuickPrompt(promptText);
    }
}

window.toggleHourlyView = toggleHourlyView;
window.submitOverviewAI = submitOverviewAI;
window.askFromOverview = askFromOverview;
window.openPromptInAssistant = openPromptInAssistant;

// ==========================================================================
// Alert Ticker, NWP, Alerts View, Climate View
// ==========================================================================
function updateAlertTicker(alerts) {
    const banner = document.getElementById("alert-banner");
    const badge = document.getElementById("alert-ticker-badge");
    const ticker = document.getElementById("alert-ticker-text");
    const sideBadge = document.getElementById("sidebar-alert-badge");
    if (!ticker) return;

    const severeList = (alerts || []).filter(a => a.color_code !== "GREEN");
    if (sideBadge) {
        sideBadge.style.display = severeList.length > 0 ? "inline-block" : "none";
        sideBadge.innerText = severeList.length;
    }

    if (severeList.length === 0) {
        if (banner) banner.classList.remove("has-warning");
        if (badge) badge.innerText = "ALL CLEAR";
        ticker.innerText = "Normal synoptic conditions. No active severe weather warnings.";
    } else {
        const topAlert = severeList[0];
        if (banner) banner.classList.add("has-warning");
        if (badge) badge.innerText = `${topAlert.color_code} ALERT`;
        ticker.innerText = `${topAlert.event}: ${topAlert.headline} — ${topAlert.instruction}`;
    }
}

async function loadNWPData() {
    try {
        const resp = await fetch(`/api/nwp?lat=${weatherAppState.lat}&lon=${weatherAppState.lon}`);
        if (!resp.ok) return;
        const data = await resp.json();

        const sumArr = arr => (arr || []).reduce((acc, v) => acc + (v || 0), 0).toFixed(1);

        const gfsTemp = data.models.GFS.temps[0];
        const ecmwfTemp = data.models.ECMWF.temps[0];
        const iconTemp = data.models.ICON.temps[0];
        const wrfTemp = data.models.WRF.temps[0];

        const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.innerText = txt; };
        setTxt("nwp-gfs-temp", `${gfsTemp}°C`);
        setTxt("nwp-ecmwf-temp", `${ecmwfTemp}°C`);
        setTxt("nwp-icon-temp", `${iconTemp}°C`);
        setTxt("nwp-wrf-temp", `${wrfTemp}°C`);

        setTxt("nwp-gfs-precip", `24h Rain: ${sumArr(data.models.GFS.precip)} mm`);
        setTxt("nwp-ecmwf-precip", `24h Rain: ${sumArr(data.models.ECMWF.precip)} mm`);
        setTxt("nwp-icon-precip", `24h Rain: ${sumArr(data.models.ICON.precip)} mm`);
        setTxt("nwp-wrf-precip", `24h Rain: ${sumArr(data.models.WRF.precip)} mm`);

        setTxt("nwp-confidence-score", `${data.consensus.confidence_score}%`);
        setTxt("nwp-spread-label", `Spread: ±${data.consensus.average_divergence_c}°C`);
        setTxt("nwp-synoptic-text", data.synoptic_analysis);

        const confBadge = document.getElementById("nwp-confidence-badge");
        if (confBadge) {
            confBadge.innerText = data.consensus.confidence_level;
            confBadge.style.background = `${data.consensus.confidence_color}24`;
            confBadge.style.color = data.consensus.confidence_color;
        }

        window.renderNWPChart(data);
    } catch (e) {
        console.error("NWP load error:", e);
    }
}

async function loadAlertsView() {
    try {
        const resp = await fetch(`/api/alerts?lat=${weatherAppState.lat}&lon=${weatherAppState.lon}&name=${encodeURIComponent(weatherAppState.cityName)}`);
        if (!resp.ok) return;
        const data = await resp.json();

        const esc = (str) => String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");

        const localContainer = document.getElementById("local-alerts-container");
        if (localContainer) {
            localContainer.innerHTML = data.local_alerts.map(a => `
                <div class="alert-card ${esc(a.color_code)}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                        <h4 style="font-size:15.5px;font-weight:700;color:${esc(a.color)};">${esc(a.event)}</h4>
                        <span style="background:${esc(a.color)}22;color:${esc(a.color)};padding:3px 10px;border-radius:99px;font-size:11px;font-weight:700;">
                            ${esc(a.color_code)} · ${esc(a.action)}
                        </span>
                    </div>
                    <p style="font-size:13.5px;font-weight:600;color:var(--text-main);margin-bottom:6px;">${esc(a.headline)}</p>
                    <p style="font-size:13px;color:var(--text-secondary);line-height:1.55;">${esc(a.description)}</p>
                    <div style="margin-top:10px;padding:10px 12px;background:rgba(96,165,250,0.12);border:1px solid rgba(96,165,250,0.2);border-radius:10px;font-size:12.5px;color:var(--text-main);">
                        <b>Action Guidance:</b> ${esc(a.instruction)}
                    </div>
                    <div style="margin-top:9px;font-size:11.5px;color:var(--text-muted);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span>Urgency: ${esc(a.urgency || "Routine")}</span>
                        <a href="${esc(a.source_url || "https://mausam.imd.gov.in/")}" target="_blank" rel="noopener noreferrer" style="color:var(--primary);text-decoration:none;font-weight:600;">
                            Source: ${esc(a.source || "IMD / CAP Thresholds")} &#8599;
                        </a>
                    </div>
                </div>
            `).join("");
        }

        const nationalContainer = document.getElementById("national-alerts-container");
        if (nationalContainer) {
            nationalContainer.innerHTML = data.national_feed.map(f => {
                const articleUrl = f.link || f.source_url || "https://sachet.ndma.gov.in/";
                const sourceUrl = f.source_url || articleUrl;
                return `
                <div class="alert-card ${esc(f.color_code)}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px;">
                        <span style="font-weight:700;font-size:13.5px;color:var(--text-main);">${esc(f.region)}</span>
                        <span style="font-size:11px;color:var(--text-muted);white-space:nowrap;">${esc(f.valid_until)}</span>
                    </div>
                    <div style="font-size:13.5px;color:var(--primary);font-weight:600;margin-bottom:5px;">
                        <a href="${esc(articleUrl)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none;">
                            ${esc(f.event)}
                        </a>
                    </div>
                    <p style="font-size:12.5px;color:var(--text-secondary);line-height:1.55;">${esc(f.guidance)}</p>
                    <div style="margin-top:9px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--text-muted);">
                        <span>Source: <a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-main);font-weight:600;text-decoration:underline;">${esc(f.source || "Official Feed")}</a></span>
                        <a href="${esc(articleUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary);text-decoration:none;font-weight:600;">Open Source &#8599;</a>
                    </div>
                </div>
            `;
            }).join("");
        }
    } catch (e) {
        console.error("Alerts view error:", e);
    }
}

async function loadClimateData() {
    try {
        const resp = await fetch(`/api/climate?lat=${weatherAppState.lat}&lon=${weatherAppState.lon}&name=${encodeURIComponent(weatherAppState.cityName)}`);
        if (!resp.ok) return;
        const data = await resp.json();

        const rateEl = document.getElementById("climate-warming-rate");
        const netEl = document.getElementById("climate-net-warming");
        const heatEl = document.getElementById("climate-heat-days");
        const heatSubEl = document.getElementById("climate-heat-sub");
        const baseSubEl = document.getElementById("climate-baseline-sub");
        const insightsList = document.getElementById("climate-insights-list");

        const fmtSigned = (v) => `${v >= 0 ? "+" : ""}${v}`;
        if (rateEl) rateEl.innerText = `${fmtSigned(data.decadal_warming_rate_c)}°C / decade`;
        const latestAnom = data.latest_year_anomaly_c !== undefined ? data.latest_year_anomaly_c : data.net_warming_since_1995_c;
        if (netEl) netEl.innerText = `${fmtSigned(latestAnom)}°C`;
        if (baseSubEl && data.data_source) {
            baseSubEl.innerText = data.data_source;
        }
        if (heatEl && data.extreme_heat_days_per_year && data.extreme_heat_days_per_year.length > 1) {
            const arr = data.extreme_heat_days_per_year;
            heatEl.innerText = `${arr[0]} → ${arr[arr.length - 1]} days/yr`;
        }
        if (heatSubEl && data.years && data.years.length > 1) {
            heatSubEl.innerText = `${data.years[0]} vs ${data.years[data.years.length - 1]} Observed`;
        }
        if (insightsList) {
            insightsList.innerHTML = data.research_insights.map(i => `<li style="margin-bottom:8px;">${i}</li>`).join("");
        }

        window.renderClimateChart(data);
    } catch (e) {
        console.error("Climate load error:", e);
    }
}

function setLanguage(langKey) {
    weatherAppState.lang = langKey;
    const dict = window.I18N && window.I18N[langKey] ? window.I18N[langKey] : window.I18N["en"];

    document.querySelectorAll("[data-i18n]").forEach(el => {
        const key = el.getAttribute("data-i18n");
        if (dict[key]) {
            el.innerText = dict[key];
        }
    });

    const searchInput = document.getElementById("city-search-input");
    if (searchInput && dict.search_placeholder) {
        searchInput.placeholder = dict.search_placeholder;
    }

    const chatInput = document.getElementById("chat-query-input");
    if (chatInput && dict.chat_placeholder) {
        chatInput.placeholder = dict.chat_placeholder;
    }
}

// ==========================================================================
// Crisp SVG Weather Icons
// ==========================================================================
function getWeatherSvg(code, isDay = true, size = 48) {
    let iconKey = "cloud-sun";
    if (code === 0) iconKey = isDay ? "sun" : "moon";
    else if (code === 1) iconKey = isDay ? "sun-cloud" : "moon";
    else if (code === 2) iconKey = "cloud-sun";
    else if (code === 3) iconKey = "cloud";
    else if (code === 45 || code === 48) iconKey = "fog";
    else if ([51, 53, 55, 61, 63, 80, 81].includes(code)) iconKey = "cloud-rain";
    else if ([65, 82, 95, 96, 99].includes(code)) iconKey = "cloud-lightning";
    else if ([71, 73, 75].includes(code)) iconKey = "snowflake";
    return getWeatherSvgByIconName(iconKey, isDay, size);
}

function getWeatherSvgByIconName(iconName, isDay = true, size = 32) {
    const s = size;
    if (iconName === "sun") {
        return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="5" fill="#FBBF24"/>
            <g stroke="#FBBF24" stroke-width="2" stroke-linecap="round">
                <line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/>
                <line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/>
                <line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/>
                <line x1="4.93" y1="19.07" x2="6.34" y2="17.66"/><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"/>
            </g>
        </svg>`;
    }
    if (iconName === "moon" || (!isDay && (iconName === "sun-cloud"))) {
        return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" fill="#A5B4FC" stroke="#818CF8" stroke-width="1.5"/>
        </svg>`;
    }
    if (iconName === "sun-cloud" || iconName === "cloud-sun") {
        return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none">
            <circle cx="9" cy="9" r="4" fill="#FBBF24"/>
            <path d="M17.5 19H9a5 5 0 1 1 1.6-9.74A4.5 4.5 0 0 1 19 11.5a3.5 3.5 0 0 1-1.5 7.5Z" fill="#CBD5E1"/>
        </svg>`;
    }
    if (iconName === "cloud-rain" || iconName === "cloud-drizzle") {
        return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none">
            <path d="M17.5 15H8a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 19.3 8.5 3.5 3.5 0 0 1 17.5 15Z" fill="#94A3B8"/>
            <g stroke="#60A5FA" stroke-width="2" stroke-linecap="round">
                <line x1="9" y1="18" x2="8" y2="21"/><line x1="13" y1="18" x2="12" y2="21"/><line x1="17" y1="18" x2="16" y2="21"/>
            </g>
        </svg>`;
    }
    if (iconName === "cloud-lightning" || iconName === "cloud-lightning-rain" || iconName === "cloud-hail") {
        return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none">
            <path d="M17.5 15H8a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 19.3 8.5 3.5 3.5 0 0 1 17.5 15Z" fill="#64748B"/>
            <path d="M13 13l-2.5 4.5h3L11.5 22" stroke="#FBBF24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;
    }
    if (iconName === "snowflake") {
        return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="#BAE6FD" stroke-width="2" stroke-linecap="round">
            <line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/>
            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/><line x1="19.07" y1="4.93" x2="4.93" y2="19.07"/>
        </svg>`;
    }
    if (iconName === "fog") {
        return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2.2" stroke-linecap="round">
            <line x1="4" y1="9" x2="20" y2="9"/><line x1="2" y1="13" x2="18" y2="13"/><line x1="6" y1="17" x2="21" y2="17"/>
        </svg>`;
    }
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none">
        <path d="M17.5 18H8a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 19.3 11.5 3.5 3.5 0 0 1 17.5 18Z" fill="#94A3B8"/>
    </svg>`;
}

function getWeatherEmoji(code) {
    const emojis = {
        0: "☀️", 1: "🌤️", 2: "⛅", 3: "☁️",
        45: "🌫️", 48: "🌫️",
        51: "🌦️", 53: "🌧️", 55: "🌧️",
        61: "🌧️", 63: "🌧️", 65: "⛈️",
        71: "🌨️", 73: "❄️", 75: "❄️",
        80: "🌦️", 81: "🌧️", 82: "⛈️",
        95: "⚡", 96: "⛈️", 99: "⛈️"
    };
    return emojis[code] || "⛅";
}

function initWebSocket() {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${proto}//${window.location.host}/ws/alerts`;
    try {
        const ws = new WebSocket(wsUrl);
        ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                if (msg.type === "BROADCAST_ALERT") {
                    updateAlertTicker([{ color_code: "RED", event: "LIVE ALERT", headline: msg.headline, instruction: msg.instruction || "" }]);
                }
            } catch (e) {}
        };
        ws.onerror = () => {};
    } catch (e) {}
}

// ==========================================================================
// Real-Time Live Clock Engine
// ==========================================================================
function initClock() {
    updateLiveClock();
    setInterval(updateLiveClock, 1000);
}

function updateLiveClock() {
    const now = new Date();
    const timeOptions = { hour: '2-digit', minute: '2-digit', hour12: true };
    const dateOptions = { weekday: 'short', day: 'numeric', month: 'short' };

    const timeStr = now.toLocaleTimeString('en-US', timeOptions);
    const dateStr = now.toLocaleDateString('en-US', dateOptions);

    const navTimeEl = document.getElementById("nav-time-str");
    const navDateEl = document.getElementById("nav-date-str");
    if (navTimeEl) navTimeEl.innerText = timeStr;
    if (navDateEl) navDateEl.innerText = dateStr;

    const heroTimeEl = document.getElementById("hero-local-time");
    if (heroTimeEl) {
        let cityTimeStr = timeStr;
        let tzLabel = "IST";
        try {
            if (weatherAppState.timezone) {
                const cityDate = new Date(now.toLocaleString("en-US", { timeZone: weatherAppState.timezone }));
                cityTimeStr = cityDate.toLocaleTimeString('en-US', timeOptions);
                tzLabel = weatherAppState.timezone.replace(/_/g, " ");
            }
        } catch (e) {}
        heroTimeEl.innerText = `Local Time: ${cityTimeStr} (${tzLabel})`;
    }
}

// ==========================================================================
// Dynamic Weather Atmosphere System (Background & Subtle Particles)
// ==========================================================================
let currentAtmosphereType = "sunny";

function setWeatherAtmosphere(weatherCode, isDay = true) {
    let mode = "sunny";
    if (weatherCode !== undefined && weatherCode !== null) {
        if ([95, 96, 99, 65, 82].includes(weatherCode)) mode = "thunderstorm";
        else if ([51, 53, 55, 61, 63, 80, 81].includes(weatherCode)) mode = "rain";
        else if ([71, 73, 75].includes(weatherCode)) mode = "snow";
        else if ([45, 48].includes(weatherCode)) mode = "fog";
        else if ([2, 3].includes(weatherCode)) mode = "cloudy";
        else mode = isDay ? "sunny" : "clear-night";
    } else {
        mode = isDay ? "sunny" : "clear-night";
    }

    currentAtmosphereType = mode;
    weatherAppState.atmosphere = mode;

    const weatherClasses = [
        "weather-sunny", "weather-clear-night", "weather-cloudy",
        "weather-rain", "weather-thunderstorm", "weather-fog", "weather-snow"
    ];
    document.body.classList.remove(...weatherClasses);
    document.body.classList.add(`weather-${mode}`);

    const badgeText = document.getElementById("hero-atmosphere-text");
    const modeTitles = {
        "sunny": "Clear Daylight",
        "clear-night": "Clear Night",
        "cloudy": "Cloud Cover",
        "rain": "Rainfall Active",
        "thunderstorm": "Storm System",
        "fog": "Mist & Haze",
        "snow": "Snowfall"
    };
    if (badgeText) badgeText.innerText = modeTitles[mode] || "Atmosphere";

    if (window.rebuildAtmosphericParticles) {
        window.rebuildAtmosphericParticles();
    }
}

function initAtmosphericCanvas() {
    const canvas = document.getElementById("weather-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;

    window.addEventListener("resize", () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
        rebuildParticles();
    });

    let particles = [];
    function rebuildParticles() {
        particles = [];
        if (currentAtmosphereType === "rain" || currentAtmosphereType === "thunderstorm") {
            const count = currentAtmosphereType === "thunderstorm" ? 65 : 40;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    length: Math.random() * 14 + 12,
                    speedY: Math.random() * 7 + 8,
                    speedX: -(Math.random() * 1.4 + 0.6),
                    opacity: Math.random() * 0.3 + 0.15
                });
            }
        } else if (currentAtmosphereType === "clear-night") {
            for (let i = 0; i < 55; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    radius: Math.random() * 1.4 + 0.6,
                    phase: Math.random() * Math.PI * 2,
                    pulseSpeed: Math.random() * 0.025 + 0.015,
                    baseAlpha: Math.random() * 0.4 + 0.2
                });
            }
        } else if (currentAtmosphereType === "snow") {
            for (let i = 0; i < 45; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    radius: Math.random() * 2 + 1,
                    speedY: Math.random() * 1.1 + 0.8,
                    sway: Math.random() * Math.PI * 2,
                    swaySpeed: 0.025,
                    opacity: Math.random() * 0.35 + 0.2
                });
            }
        } else {
            for (let i = 0; i < 20; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    radius: Math.random() * 2 + 1,
                    speedY: -(Math.random() * 0.4 + 0.2),
                    sway: Math.random() * Math.PI * 2,
                    swaySpeed: 0.02,
                    opacity: Math.random() * 0.2 + 0.1
                });
            }
        }
    }

    window.rebuildAtmosphericParticles = rebuildParticles;
    rebuildParticles();

    function animate() {
        ctx.clearRect(0, 0, width, height);

        if (currentAtmosphereType === "rain" || currentAtmosphereType === "thunderstorm") {
            ctx.lineWidth = 1.2;
            for (const p of particles) {
                ctx.strokeStyle = `rgba(96, 165, 250, ${p.opacity})`;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x + p.speedX * 2, p.y + p.length);
                ctx.stroke();
                p.y += p.speedY;
                p.x += p.speedX;
                if (p.y > height) {
                    p.y = -p.length;
                    p.x = Math.random() * (width + 80);
                }
            }
        } else if (currentAtmosphereType === "clear-night") {
            for (const p of particles) {
                p.phase += p.pulseSpeed;
                const alpha = p.baseAlpha + Math.sin(p.phase) * 0.2;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(224, 231, 255, ${Math.max(0.08, alpha)})`;
                ctx.fill();
            }
        } else if (currentAtmosphereType === "snow") {
            for (const p of particles) {
                p.sway += p.swaySpeed;
                p.y += p.speedY;
                ctx.beginPath();
                ctx.arc(p.x + Math.sin(p.sway) * 1.2, p.y, p.radius, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(241, 245, 249, ${p.opacity})`;
                ctx.fill();
                if (p.y > height + 10) {
                    p.y = -10;
                    p.x = Math.random() * width;
                }
            }
        } else {
            for (const p of particles) {
                p.sway += p.swaySpeed;
                p.y += p.speedY;
                ctx.beginPath();
                ctx.arc(p.x + Math.sin(p.sway) * 0.8, p.y, p.radius, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(96, 165, 250, ${p.opacity})`;
                ctx.fill();
                if (p.y < -10) {
                    p.y = height + 10;
                    p.x = Math.random() * width;
                }
            }
        }
        requestAnimationFrame(animate);
    }

    animate();
}

function copyPhoneUrl() {
    const text = document.getElementById("phone-url-display").innerText;
    navigator.clipboard.writeText(text).then(() => {
        alert("Mobile URL copied to clipboard: " + text);
    });
}

function initTheme() {
    const savedTheme = localStorage.getItem("weathergpt_theme") || "dark";
    applyTheme(savedTheme);
}

function applyTheme(theme) {
    const iconEl = document.getElementById("theme-icon");
    const textEl = document.getElementById("theme-text");

    if (theme === "light") {
        document.body.setAttribute("data-theme", "light");
        if (iconEl) iconEl.innerText = "🌙";
        if (textEl) textEl.innerText = "Dark";
    } else {
        document.body.removeAttribute("data-theme");
        if (iconEl) iconEl.innerText = "☀️";
        if (textEl) textEl.innerText = "Light";
    }
    localStorage.setItem("weathergpt_theme", theme);

    if (window.refreshChartThemes) window.refreshChartThemes();
    if (window.updateMapBaseTiles) window.updateMapBaseTiles();
}

window.copyPhoneUrl = copyPhoneUrl;
window.initTheme = initTheme;
window.applyTheme = applyTheme;
window.setWeatherAtmosphere = setWeatherAtmosphere;
window.initClock = initClock;
window.getWeatherEmoji = getWeatherEmoji;
