// Leaflet GIS Map & RainViewer Precipitation Radar Integration
let mapInstance = null;
let baseTileLayer = null;
let refTileLayer = null;
let radarLayers = [];
let activeRadarIndex = 0;
let radarAnimationTimer = null;
let currentMarker = null;
let alertZoneCircle = null;
let layerState = { rain: true, wind: true, alerts: true };

function initWeatherMap(lat = 28.6139, lon = 77.2090, cityName = "New Delhi") {
    const mapContainer = document.getElementById("radar-map");
    if (!mapContainer || !window.L) return;

    if (!mapInstance) {
        mapInstance = L.map('radar-map', {
            center: [lat, lon],
            zoom: 7,
            zoomControl: true
        });

        updateMapBaseTiles();
        loadRainViewerRadar();
    } else {
        mapInstance.setView([lat, lon], 7);
        setTimeout(() => mapInstance.invalidateSize(), 120);
    }

    // Update station marker & wind vector
    if (currentMarker) {
        mapInstance.removeLayer(currentMarker);
    }
    if (alertZoneCircle) {
        mapInstance.removeLayer(alertZoneCircle);
        alertZoneCircle = null;
    }

    const state = window.weatherAppState || {};
    const curr = state.currentWeather ? state.currentWeather.current : null;
    const alerts = state.currentWeather ? state.currentWeather.alerts : [];
    const windSpeed = curr ? curr.wind_speed : 12;
    const windDir = curr ? curr.wind_direction : 180;
    const tempStr = curr ? `${Math.round(curr.temperature)}°C` : "--";
    const condStr = curr ? curr.condition : "Monitoring";

    const customIcon = L.divIcon({
        className: 'custom-map-pin',
        html: `<div style="background:#60A5FA;width:16px;height:16px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 16px #60A5FA;"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8]
    });

    currentMarker = L.marker([lat, lon], { icon: customIcon }).addTo(mapInstance);
    currentMarker.bindPopup(`<b>${cityName}</b><br>${tempStr} · ${condStr}<br>Wind: ${windSpeed} km/h`);

    // Alert zone circle if warning active
    const topAlert = alerts && alerts.length ? alerts[0] : null;
    const hasWarning = topAlert && topAlert.color_code !== "GREEN";
    if (layerState.alerts) {
        const zoneColor = hasWarning ? (topAlert.color || "#EF4444") : "#22C55E";
        alertZoneCircle = L.circle([lat, lon], {
            color: zoneColor,
            fillColor: zoneColor,
            fillOpacity: hasWarning ? 0.16 : 0.06,
            weight: 1.5,
            radius: hasWarning ? 45000 : 25000
        }).addTo(mapInstance);
    }

    updateMapHUD(windSpeed, windDir, topAlert);
}

function updateMapBaseTiles() {
    if (!mapInstance || !window.L) return;
    if (baseTileLayer) {
        mapInstance.removeLayer(baseTileLayer);
        baseTileLayer = null;
    }
    if (refTileLayer) {
        mapInstance.removeLayer(refTileLayer);
        refTileLayer = null;
    }

    const isLight = document.body.getAttribute("data-theme") === "light";
    if (isLight) {
        baseTileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors &copy; RainViewer',
            maxZoom: 19,
            zIndex: 1
        }).addTo(mapInstance);
    } else {
        baseTileLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
            attribution: '&copy; Esri &copy; OpenStreetMap &copy; RainViewer',
            maxZoom: 16,
            zIndex: 1
        }).addTo(mapInstance);

        refTileLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 16,
            zIndex: 2,
            pane: 'overlayPane'
        }).addTo(mapInstance);
    }
}

function updateMapHUD(windSpeed, windDir, topAlert) {
    const windSpeedEl = document.getElementById("map-wind-speed");
    const windArrowEl = document.getElementById("map-wind-arrow");
    const alertStatusEl = document.getElementById("map-alert-status");
    const hudBox = document.getElementById("map-wind-hud");

    if (hudBox) {
        hudBox.style.display = layerState.wind ? "flex" : "none";
    }
    if (windSpeedEl) windSpeedEl.innerText = `${windSpeed} km/h`;
    if (windArrowEl) windArrowEl.style.transform = `rotate(${windDir}deg)`;

    if (alertStatusEl) {
        if (topAlert && topAlert.color_code !== "GREEN") {
            alertStatusEl.innerText = `${topAlert.color_code}: ${topAlert.event}`;
            alertStatusEl.style.color = topAlert.color || "#EF4444";
        } else {
            alertStatusEl.innerText = "Normal · No active alerts";
            alertStatusEl.style.color = "#22C55E";
        }
    }
}

async function loadRainViewerRadar() {
    try {
        const resp = await fetch("https://api.rainviewer.com/public/weather-maps.json");
        if (!resp.ok) return;
        const data = await resp.json();

        radarLayers.forEach(item => {
            if (mapInstance && item.layer) mapInstance.removeLayer(item.layer);
        });
        radarLayers = [];

        const pastFrames = data.radar ? data.radar.past : [];
        if (!pastFrames || pastFrames.length === 0) return;

        const selectedFrames = pastFrames.slice(-6);
        selectedFrames.forEach((frame) => {
            const layer = L.tileLayer(`https://tilecache.rainviewer.com${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, {
                tileSize: 256,
                opacity: 0.65,
                zIndex: 10
            });
            radarLayers.push({ layer, time: frame.time });
        });

        renderTimelineDots();

        if (radarLayers.length > 0) {
            setRadarFrame(radarLayers.length - 1);
        }
    } catch (e) {
        console.warn("RainViewer radar tiles unavailable:", e);
    }
}

function renderTimelineDots() {
    const track = document.getElementById("radar-timeline-dots");
    if (!track) return;
    track.innerHTML = radarLayers.map((_, idx) => `
        <div class="radar-frame-dot ${idx === activeRadarIndex ? 'active' : ''}" onclick="setRadarFrame(${idx})" title="Frame ${idx + 1}"></div>
    `).join("");
}

function setRadarFrame(index) {
    if (!mapInstance || radarLayers.length === 0) return;
    if (radarLayers[activeRadarIndex] && mapInstance.hasLayer(radarLayers[activeRadarIndex].layer)) {
        mapInstance.removeLayer(radarLayers[activeRadarIndex].layer);
    }
    activeRadarIndex = index;
    if (layerState.rain && radarLayers[activeRadarIndex]) {
        radarLayers[activeRadarIndex].layer.addTo(mapInstance);
    }
    updateRadarTimeDisplay(radarLayers[activeRadarIndex].time);
    renderTimelineDots();
}

function updateRadarTimeDisplay(timestamp) {
    const el = document.getElementById("radar-time-label");
    if (el && timestamp) {
        const d = new Date(timestamp * 1000);
        el.innerText = `Frame: ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
}

function toggleRadarAnimation() {
    const playBtn = document.getElementById("btn-radar-play");
    if (radarAnimationTimer) {
        clearInterval(radarAnimationTimer);
        radarAnimationTimer = null;
        if (playBtn) playBtn.innerHTML = "▶ Play Radar";
    } else {
        if (radarLayers.length === 0) return;
        if (playBtn) playBtn.innerHTML = "⏸ Pause";
        radarAnimationTimer = setInterval(() => {
            const nextIdx = (activeRadarIndex + 1) % radarLayers.length;
            setRadarFrame(nextIdx);
        }, 1100);
    }
}

function toggleMapLayer(layerKey) {
    layerState[layerKey] = !layerState[layerKey];
    const btn = document.getElementById(`layer-btn-${layerKey}`);
    if (btn) btn.classList.toggle("active", layerState[layerKey]);

    if (layerKey === "rain" && mapInstance && radarLayers[activeRadarIndex]) {
        if (layerState.rain) {
            radarLayers[activeRadarIndex].layer.addTo(mapInstance);
        } else {
            mapInstance.removeLayer(radarLayers[activeRadarIndex].layer);
        }
    } else {
        const state = window.weatherAppState || {};
        initWeatherMap(state.lat || 28.6139, state.lon || 77.2090, state.cityName || "New Delhi");
    }
}

window.initWeatherMap = initWeatherMap;
window.toggleRadarAnimation = toggleRadarAnimation;
window.toggleMapLayer = toggleMapLayer;
window.setRadarFrame = setRadarFrame;
window.updateMapBaseTiles = updateMapBaseTiles;
