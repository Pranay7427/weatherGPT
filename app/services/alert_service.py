import asyncio
import html
import re
import time
import uuid
import xml.etree.ElementTree as ET
from typing import Dict, Any, List
import httpx

_FEED_CACHE: Dict[str, Any] = {"timestamp": 0.0, "data": None}
_FEED_TTL_SECONDS = 300

def evaluate_weather_alerts(current: Dict[str, Any], daily: List[Dict[str, Any]], aqi: Dict[str, Any], location_name: str) -> List[Dict[str, Any]]:
    """
    Evaluates meteorological thresholds according to IMD / WMO early warning criteria:
    - Red Alert: Take Action (Severe life/property threat)
    - Orange Alert: Be Prepared (Disruption likely)
    - Yellow Alert: Be Updated (Severe weather possible)
    - Green Alert: Normal weather
    Returns a list of structured CAP-compliant alert objects.
    """
    alerts: List[Dict[str, Any]] = []
    temp = current.get("temperature", 28.0)
    wind_speed = current.get("wind_speed", 10.0)
    wind_gusts = current.get("wind_gusts", 15.0)
    precip = current.get("precipitation", 0.0)
    w_code = current.get("weather_code", 0)
    us_aqi = aqi.get("us_aqi", 70)

    # 1. Extreme Heatwave Warning
    if temp >= 44.0:
        alerts.append({
            "id": f"CAP-HW-{uuid.uuid4().hex[:8].upper()}",
            "headline": f"Severe Heatwave Warning for {location_name}",
            "event": "Severe Heatwave (लू)",
            "severity": "Extreme",
            "urgency": "Immediate",
            "certainty": "Observed",
            "color": "#ef4444",
            "color_code": "RED",
            "action": "Take Action",
            "description": f"Maximum temperature has soared to {temp}°C with high solar insolation.",
            "instruction": "Avoid outdoor exposure between 11 AM and 4 PM. Keep hydrated with ORS, buttermilk, and lemon water. Ensure shade for livestock.",
            "target_sectors": ["Public Health", "Agriculture", "Labor", "Power Grid"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })
    elif temp >= 40.0:
        alerts.append({
            "id": f"CAP-HW-{uuid.uuid4().hex[:8].upper()}",
            "headline": f"Heatwave Advisory for {location_name}",
            "event": "Heatwave",
            "severity": "Severe",
            "urgency": "Expected",
            "certainty": "Likely",
            "color": "#f97316",
            "color_code": "ORANGE",
            "action": "Be Prepared",
            "description": f"Daytime temperatures reaching {temp}°C. Vulnerable populations at risk of dehydration.",
            "instruction": "Wear loose cotton clothing, carry water bottles, schedule heavy fieldwork during early morning hours.",
            "target_sectors": ["Public Health", "Agriculture"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })

    # 2. Heavy Rainfall / Urban Inundation Warning
    daily_precip_max = max([d.get("precip_sum", 0.0) for d in daily[:2]], default=0.0)
    if precip >= 15.0 or daily_precip_max >= 65.0 or w_code in (65, 82):
        alerts.append({
            "id": f"CAP-RAIN-{uuid.uuid4().hex[:8].upper()}",
            "headline": f"Very Heavy Rainfall & Waterlogging Alert for {location_name}",
            "event": "Heavy Rainfall / Urban Flood Risk",
            "severity": "Severe",
            "urgency": "Immediate",
            "certainty": "Observed",
            "color": "#ef4444",
            "color_code": "RED",
            "action": "Take Action",
            "description": f"Heavy to very heavy downpours ({precip} mm/hr; up to {daily_precip_max} mm cumulative) likely to cause inundation.",
            "instruction": "Avoid low-lying underpasses and drains. Farmers should clear field drainage channels immediately to prevent root submersion.",
            "target_sectors": ["Disaster Management", "Traffic", "Agriculture", "Municipalities"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })
    elif precip >= 5.0 or daily_precip_max >= 25.0 or w_code in (63, 81):
        alerts.append({
            "id": f"CAP-RAIN-{uuid.uuid4().hex[:8].upper()}",
            "headline": f"Moderate to Heavy Rain Warning for {location_name}",
            "event": "Heavy Rain Watch",
            "severity": "Moderate",
            "urgency": "Expected",
            "certainty": "Likely",
            "color": "#eab308",
            "color_code": "YELLOW",
            "action": "Be Updated",
            "description": f"Continuous showers anticipated. Localized ponding of roads and slow traffic movement expected.",
            "instruction": "Check weather updates before traveling. Delay application of non-systemic agrochemicals.",
            "target_sectors": ["Traffic", "Agriculture"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })

    # 3. Severe Thunderstorm & Squall / Lightning Warning
    if w_code in (95, 96, 99) or wind_gusts >= 50.0:
        alerts.append({
            "id": f"CAP-TS-{uuid.uuid4().hex[:8].upper()}",
            "headline": f"Severe Thunderstorm, Lightning & High Gusts in {location_name}",
            "event": "Thunderstorm & Lightning (वज्रपात)",
            "severity": "Severe",
            "urgency": "Immediate",
            "certainty": "Observed",
            "color": "#f97316",
            "color_code": "ORANGE",
            "action": "Be Prepared",
            "description": f"Convective cloud formation with high lightning frequency and surface squalls up to {wind_gusts} km/h.",
            "instruction": "Seek shelter in sturdy pucca structures immediately. DO NOT take shelter under tall isolated trees or electric poles.",
            "target_sectors": ["Public Safety", "Aviation", "Power Distribution"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })

    # 4. Cyclone / Strong Coastal Wind Warning
    if wind_speed >= 45.0 or wind_gusts >= 65.0:
        alerts.append({
            "id": f"CAP-CYC-{uuid.uuid4().hex[:8].upper()}",
            "headline": f"Deep Gale & High Sea Surge Warning near {location_name}",
            "event": "Coastal Gale / Severe Storm Surge",
            "severity": "Extreme",
            "urgency": "Immediate",
            "certainty": "Observed",
            "color": "#ef4444",
            "color_code": "RED",
            "action": "Take Action",
            "description": f"Sustained gale winds of {wind_speed} km/h with gusts exceeding {wind_gusts} km/h.",
            "instruction": "Fishermen strictly advised not to venture into deep sea or coastal waters. Secure thatched roofs, boats, and coastal assets.",
            "target_sectors": ["Fisheries", "Marine / Ports", "Coast Guard", "Disaster Management"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })

    # 5. Air Quality & Smog Emergency
    if us_aqi >= 250:
        alerts.append({
            "id": f"CAP-AQI-{uuid.uuid4().hex[:8].upper()}",
            "headline": f"Severe Air Quality Health Emergency in {location_name}",
            "event": "Toxic Air Pollution (AQI > 250)",
            "severity": "Severe",
            "urgency": "Immediate",
            "certainty": "Observed",
            "color": "#7f1d1d",
            "color_code": "RED",
            "action": "Take Action",
            "description": f"Current AQI is {us_aqi} ({aqi.get('category')}). Fine particulate matter poses acute respiratory hazard.",
            "instruction": "Wear N95 masks outdoors. Keep windows shut. Children, asthmatics, and elderly must restrict all outdoor physical activities.",
            "target_sectors": ["Public Health", "Schools", "Urban Transport"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })

    # If no severe alerts triggered, return a standard Green advisory
    if not alerts:
        alerts.append({
            "id": f"CAP-NORM-{uuid.uuid4().hex[:8].upper()}",
            "headline": f"No Severe Weather Warnings for {location_name}",
            "event": "Normal Synoptic Conditions",
            "severity": "Minor",
            "urgency": "Future",
            "certainty": "Likely",
            "color": "#22c55e",
            "color_code": "GREEN",
            "action": "No Action Required",
            "description": f"Current weather is stable ({current.get('condition', 'Fair')}, {temp}°C). No meteorological hazard criteria met.",
            "instruction": "Routine outdoor agricultural and civic operations can proceed smoothly.",
            "target_sectors": ["General Public", "All Sectors"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })

    for alert in alerts:
        alert.setdefault("source", "IMD / WMO CAP Thresholds · Open-Meteo Telemetry")
        alert.setdefault("source_url", "https://mausam.imd.gov.in/")

    return alerts

def get_simulated_live_feed() -> List[Dict[str, Any]]:
    """Fallback static bulletins when external official feeds are unreachable."""
    return [
        {
            "region": "Coastal Odisha & West Bengal",
            "event": "Depression over Bay of Bengal (Low Pressure)",
            "color_code": "ORANGE",
            "severity": "Severe",
            "valid_until": "Next 48 Hours",
            "guidance": "Fishermen advised not to venture into southwest and westcentral Bay of Bengal. Squally wind speed 45-55 kmph gusting to 65 kmph.",
            "source": "IMD Fallback Bulletin",
            "link": "https://mausam.imd.gov.in/"
        },
        {
            "region": "Northwest India (Punjab, Haryana, Delhi)",
            "event": "Heatwave Conditions in Isolated Pockets",
            "color_code": "YELLOW",
            "severity": "Moderate",
            "valid_until": "Next 72 Hours",
            "guidance": "Maximum temperatures likely to remain 2-3°C above normal. Adequate hydration advised for outdoor labor.",
            "source": "IMD Fallback Bulletin",
            "link": "https://mausam.imd.gov.in/"
        },
        {
            "region": "Assam & Meghalaya",
            "event": "Heavy to Very Heavy Rainfall Activity",
            "color_code": "RED",
            "severity": "Extreme",
            "valid_until": "Next 24 Hours",
            "guidance": "Localized flooding in low-lying areas and landslide hazard in vulnerable hilly terrain. NDRF units on alert.",
            "source": "IMD Fallback Bulletin",
            "link": "https://mausam.imd.gov.in/"
        },
        {
            "region": "Konkan & Goa Coast",
            "event": "High Swell Waves & Sea Surge Alert",
            "color_code": "YELLOW",
            "severity": "Moderate",
            "valid_until": "Next 36 Hours",
            "guidance": "Swell surge height 2.2 to 2.8 meters during spring high tide. Small harbor craft to stay moored.",
            "source": "INCOIS Fallback Bulletin",
            "link": "https://sachet.ndma.gov.in/"
        }
    ]


def _map_color_code(raw_color: str) -> str:
    val = (raw_color or "").strip().upper()
    if val in ("RED", "ORANGE", "YELLOW", "GREEN"):
        return val
    return "YELLOW"


def _infer_news_color(headline: str) -> str:
    h = (headline or "").lower()
    if "red alert" in h or "cyclone" in h or "severe" in h or "flash flood" in h:
        return "RED"
    if "orange alert" in h or "heavy rain" in h or "heatwave" in h or "cold wave" in h:
        return "ORANGE"
    return "YELLOW"


async def _fetch_ndma_sachet_alerts(client: httpx.AsyncClient) -> List[Dict[str, Any]]:
    """Fetch real-time official CAP alerts from NDMA SACHET (aggregating IMD, INCOIS, SDMAs)."""
    url = "https://sachet.ndma.gov.in/cap_public_website/FetchAllAlertDetails"
    resp = await client.get(url, headers={"User-Agent": "WeatherGPT/2.0"})
    if resp.status_code != 200:
        return []

    raw_list = resp.json()
    if not isinstance(raw_list, list):
        return []

    items: List[Dict[str, Any]] = []
    seen_messages = set()
    for entry in raw_list:
        msg = (entry.get("warning_message") or "").strip()
        msg_key = msg.lower()
        if msg_key and msg_key in seen_messages:
            continue
        if msg_key:
            seen_messages.add(msg_key)

        color_code = _map_color_code(entry.get("severity_color", "yellow"))
        source = entry.get("alert_source") or "NDMA SACHET"
        area = entry.get("area_description") or "India"
        disaster = entry.get("disaster_type") or "Weather Watch"
        end_time = entry.get("effective_end_time") or "Active Now"

        items.append({
            "region": area,
            "event": f"{disaster} ({entry.get('severity', 'Watch')})",
            "color_code": color_code,
            "severity": entry.get("severity_level") or entry.get("severity") or "Watch",
            "valid_until": f"Until {end_time}",
            "guidance": msg or f"{disaster} alert issued by {source}.",
            "source": source,
            "source_url": "https://mausam.imd.gov.in/" if "IMD" in source.upper() else "https://sachet.ndma.gov.in/",
            "link": "https://sachet.ndma.gov.in/"
        })
        if len(items) >= 4:
            break

    return items


async def _fetch_imd_news_rss(client: httpx.AsyncClient) -> List[Dict[str, Any]]:
    """Fetch recent official IMD weather news & advisories via Google News RSS."""
    url = (
        "https://news.google.com/rss/search?"
        "q=IMD+weather+warning+OR+cyclone+OR+rainfall+India&hl=en-IN&gl=IN&ceid=IN:en"
    )
    resp = await client.get(url, headers={"User-Agent": "WeatherGPT/2.0"})
    if resp.status_code != 200:
        return []

    root = ET.fromstring(resp.text)
    items: List[Dict[str, Any]] = []
    for node in root.findall(".//item")[:4]:
        raw_title = html.unescape(node.findtext("title") or "").strip()
        pub_date = (node.findtext("pubDate") or "").strip()
        link = (node.findtext("link") or "").strip()
        source_el = node.find("source")
        source_name = (source_el.text.strip() if source_el is not None and source_el.text else "IMD News Feed")
        publisher_url = source_el.attrib.get("url", "").strip() if source_el is not None else ""

        # Trim trailing " - Publisher" from Google News title if present
        clean_title = re.sub(r"\s+-\s+[^-]+$", "", raw_title).strip() or raw_title
        short_date = " ".join(pub_date.split()[:4]) if pub_date else "Recent Bulletin"

        items.append({
            "region": f"IMD Bulletin · {source_name}",
            "event": clean_title,
            "color_code": _infer_news_color(clean_title),
            "severity": "Bulletin",
            "valid_until": short_date,
            "guidance": f"News report covering IMD weather guidance via {source_name}.",
            "source": source_name,
            "source_url": publisher_url or "https://mausam.imd.gov.in/",
            "link": link or publisher_url or "https://mausam.imd.gov.in/"
        })
    return items


async def get_live_national_feed() -> List[Dict[str, Any]]:
    """
    Retrieves live national weather bulletins from official NDMA SACHET (IMD/SDMA CAP)
    and recent IMD weather news RSS, with a 5-minute TTL cache and safe fallback.
    """
    now = time.time()
    if _FEED_CACHE["data"] is not None and (now - _FEED_CACHE["timestamp"] < _FEED_TTL_SECONDS):
        return _FEED_CACHE["data"]

    combined: List[Dict[str, Any]] = []
    try:
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=True) as client:
            sachet_res, news_res = await asyncio.gather(
                _fetch_ndma_sachet_alerts(client),
                _fetch_imd_news_rss(client),
                return_exceptions=True
            )
            if isinstance(sachet_res, list):
                combined.extend(sachet_res)
            if isinstance(news_res, list):
                combined.extend(news_res)
    except Exception as e:
        print(f"Live national feed error: {e}")

    if not combined:
        combined = get_simulated_live_feed()

    _FEED_CACHE["timestamp"] = now
    _FEED_CACHE["data"] = combined
    return combined
