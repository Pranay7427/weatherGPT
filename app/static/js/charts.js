// Chart.js Visualization Orchestrator for WeatherGPT
let hourlyChartInstance = null;
let nwpChartInstance = null;
let climateChartInstance = null;
let lastNwpData = null;
let currentNwpMode = "temp"; // "temp" | "precip"

function getChartThemeTokens() {
    const isLight = document.body.getAttribute("data-theme") === "light";
    return {
        isLight,
        gridColor: isLight ? "rgba(15, 23, 42, 0.07)" : "rgba(255, 255, 255, 0.06)",
        tickColor: isLight ? "#475569" : "#94A3B8",
        legendColor: isLight ? "#334155" : "#CBD5E1",
        tooltipBg: isLight ? "#0F172A" : "#111D30",
        consensusLine: isLight ? "#0F172A" : "#F8FAFC"
    };
}

function renderHourlyChart(hourlyData) {
    const canvas = document.getElementById("hourlyChart");
    if (!canvas || !window.Chart || !hourlyData || hourlyData.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (hourlyChartInstance) {
        hourlyChartInstance.destroy();
    }

    const theme = getChartThemeTokens();
    const labels = hourlyData.map(h => {
        const d = new Date(h.time);
        return `${d.getHours().toString().padStart(2, '0')}:00`;
    });
    const temps = hourlyData.map(h => h.temperature);
    const rainProbs = hourlyData.map(h => h.precipitation_prob);

    const tempGradient = ctx.createLinearGradient(0, 0, 0, 210);
    tempGradient.addColorStop(0, "rgba(96, 165, 250, 0.30)");
    tempGradient.addColorStop(1, "rgba(96, 165, 250, 0.0)");

    hourlyChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Temperature (°C)',
                    data: temps,
                    borderColor: '#60A5FA',
                    backgroundColor: tempGradient,
                    fill: true,
                    tension: 0.4,
                    borderWidth: 2.8,
                    pointRadius: 2.5,
                    pointHoverRadius: 6,
                    yAxisID: 'y'
                },
                {
                    label: 'Rain Probability (%)',
                    data: rainProbs,
                    borderColor: '#8B5CF6',
                    backgroundColor: 'rgba(139, 92, 246, 0.12)',
                    borderDash: [4, 4],
                    fill: false,
                    tension: 0.25,
                    borderWidth: 2,
                    pointRadius: 2,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    labels: { color: theme.legendColor, font: { family: 'Inter', size: 12 }, usePointStyle: true }
                },
                tooltip: {
                    backgroundColor: theme.tooltipBg,
                    titleColor: '#F8FAFC',
                    bodyColor: '#CBD5E1',
                    padding: 10,
                    cornerRadius: 10
                }
            },
            scales: {
                x: {
                    grid: { color: theme.gridColor },
                    ticks: { color: theme.tickColor, maxTicksLimit: 8, font: { family: 'Inter', size: 11 } }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    grid: { color: theme.gridColor },
                    ticks: { color: '#60A5FA', callback: v => `${v}°`, font: { family: 'Inter', size: 11 } }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    grid: { drawOnChartArea: false },
                    ticks: { color: '#8B5CF6', callback: v => `${v}%`, font: { family: 'Inter', size: 11 } },
                    min: 0,
                    max: 100
                }
            }
        }
    });
}

function renderNWPChart(nwpData, mode = currentNwpMode) {
    lastNwpData = nwpData;
    currentNwpMode = mode;

    const canvas = document.getElementById("nwpChart");
    if (!canvas || !window.Chart || !nwpData) return;

    const ctx = canvas.getContext("2d");
    if (nwpChartInstance) {
        nwpChartInstance.destroy();
    }

    const theme = getChartThemeTokens();
    const times = nwpData.times.map(t => {
        const d = new Date(t);
        return `${d.getHours().toString().padStart(2, '0')}:00`;
    });

    if (mode === "precip") {
        const gfsP = nwpData.models.GFS.precip || [];
        const ecmwfP = nwpData.models.ECMWF.precip || [];
        const iconP = nwpData.models.ICON.precip || [];
        const wrfP = nwpData.models.WRF.precip || [];
        const consensusP = nwpData.consensus.precip_curve || [];

        nwpChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: times,
                datasets: [
                    { label: 'NOAA GFS (mm)', data: gfsP, backgroundColor: 'rgba(96, 165, 250, 0.7)', borderRadius: 4 },
                    { label: 'ECMWF IFS (mm)', data: ecmwfP, backgroundColor: 'rgba(34, 197, 94, 0.7)', borderRadius: 4 },
                    { label: 'DWD ICON (mm)', data: iconP, backgroundColor: 'rgba(245, 158, 11, 0.7)', borderRadius: 4 },
                    { label: 'Mesoscale WRF (mm)', data: wrfP, backgroundColor: 'rgba(139, 92, 246, 0.7)', borderRadius: 4 },
                    {
                        label: 'Ensemble Mean',
                        data: consensusP,
                        type: 'line',
                        borderColor: theme.consensusLine,
                        borderWidth: 2.5,
                        tension: 0.3,
                        pointRadius: 2
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { position: 'top', labels: { color: theme.legendColor, font: { family: 'Inter', size: 12 }, usePointStyle: true } },
                    tooltip: { backgroundColor: theme.tooltipBg, titleColor: '#F8FAFC', bodyColor: '#CBD5E1', cornerRadius: 10 }
                },
                scales: {
                    x: { grid: { color: theme.gridColor }, ticks: { color: theme.tickColor, maxTicksLimit: 8 } },
                    y: { beginAtZero: true, grid: { color: theme.gridColor }, ticks: { color: theme.tickColor, callback: v => `${v} mm` } }
                }
            }
        });
        return;
    }

    // Temperature + Divergence Envelope Mode
    const gfs = nwpData.models.GFS.temps;
    const ecmwf = nwpData.models.ECMWF.temps;
    const icon = nwpData.models.ICON.temps;
    const wrf = nwpData.models.WRF.temps;
    const consensus = nwpData.consensus.temperature_curve;
    const minCurve = nwpData.consensus.min_curve || consensus;
    const maxCurve = nwpData.consensus.max_curve || consensus;

    nwpChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: times,
            datasets: [
                {
                    label: 'Model Upper Bound',
                    data: maxCurve,
                    borderColor: 'transparent',
                    backgroundColor: 'rgba(96, 165, 250, 0.14)',
                    pointRadius: 0,
                    fill: '+1',
                    tension: 0.35
                },
                {
                    label: 'Model Lower Bound',
                    data: minCurve,
                    borderColor: 'transparent',
                    backgroundColor: 'rgba(96, 165, 250, 0.14)',
                    pointRadius: 0,
                    fill: false,
                    tension: 0.35
                },
                {
                    label: 'NOAA GFS (13km)',
                    data: gfs,
                    borderColor: '#60A5FA',
                    borderWidth: 2,
                    tension: 0.35,
                    pointRadius: 2
                },
                {
                    label: 'ECMWF IFS (9km)',
                    data: ecmwf,
                    borderColor: '#22C55E',
                    borderWidth: 2,
                    tension: 0.35,
                    pointRadius: 2
                },
                {
                    label: 'DWD ICON (13km)',
                    data: icon,
                    borderColor: '#F59E0B',
                    borderWidth: 2,
                    tension: 0.35,
                    pointRadius: 2
                },
                {
                    label: 'Mesoscale WRF (3km)',
                    data: wrf,
                    borderColor: '#8B5CF6',
                    borderWidth: 2,
                    tension: 0.35,
                    pointRadius: 2
                },
                {
                    label: 'Consensus Mean',
                    data: consensus,
                    borderColor: theme.consensusLine,
                    borderWidth: 3,
                    borderDash: [6, 4],
                    tension: 0.35,
                    pointRadius: 2.5
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        color: theme.legendColor,
                        font: { family: 'Inter', size: 12 },
                        usePointStyle: true,
                        filter: item => !item.text.includes('Bound')
                    }
                },
                tooltip: {
                    backgroundColor: theme.tooltipBg,
                    titleColor: '#F8FAFC',
                    bodyColor: '#CBD5E1',
                    cornerRadius: 10
                }
            },
            scales: {
                x: {
                    grid: { color: theme.gridColor },
                    ticks: { color: theme.tickColor, maxTicksLimit: 8 }
                },
                y: {
                    grid: { color: theme.gridColor },
                    ticks: { color: theme.tickColor, callback: v => `${v}°C` }
                }
            }
        }
    });
}

function switchNWPChartMode(mode) {
    document.querySelectorAll("[data-nwp-mode]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.nwpMode === mode);
    });
    if (lastNwpData) {
        renderNWPChart(lastNwpData, mode);
    }
}

function renderClimateChart(climateData) {
    const canvas = document.getElementById("climateChart");
    if (!canvas || !window.Chart || !climateData) return;

    const ctx = canvas.getContext("2d");
    if (climateChartInstance) {
        climateChartInstance.destroy();
    }

    const theme = getChartThemeTokens();
    const years = climateData.years;
    const anomalies = climateData.temperature_anomalies;

    climateChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: years,
            datasets: [{
                label: 'Temperature Anomaly vs 1991–2020 Baseline (°C)',
                data: anomalies,
                backgroundColor: anomalies.map(v => v >= 0 ? 'rgba(239, 68, 68, 0.78)' : 'rgba(96, 165, 250, 0.78)'),
                borderColor: anomalies.map(v => v >= 0 ? '#EF4444' : '#60A5FA'),
                borderWidth: 1.5,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: theme.legendColor, font: { family: 'Inter', size: 12 } }
                },
                tooltip: {
                    backgroundColor: theme.tooltipBg,
                    titleColor: '#F8FAFC',
                    bodyColor: '#CBD5E1',
                    cornerRadius: 10
                }
            },
            scales: {
                x: {
                    grid: { color: theme.gridColor },
                    ticks: { color: theme.tickColor }
                },
                y: {
                    grid: { color: theme.gridColor },
                    ticks: { color: theme.tickColor, callback: v => `${v > 0 ? '+' : ''}${v}°C` }
                }
            }
        }
    });
}

function refreshChartThemes() {
    const state = window.weatherAppState;
    if (state && state.currentWeather && state.currentWeather.hourly) {
        renderHourlyChart(state.currentWeather.hourly.slice(0, 24));
    }
    if (lastNwpData) {
        renderNWPChart(lastNwpData, currentNwpMode);
    }
}

window.renderHourlyChart = renderHourlyChart;
window.renderNWPChart = renderNWPChart;
window.switchNWPChartMode = switchNWPChartMode;
window.renderClimateChart = renderClimateChart;
window.refreshChartThemes = refreshChartThemes;
