import { useEffect, useRef, useState } from "react";
import L, { type Map as LeafletMap, type Marker, type TileErrorEvent, type TileEvent } from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  DRIVER_GPS_DEFAULT_CENTER,
  DRIVER_GPS_MAP_ATTRIBUTION,
  DRIVER_GPS_MAP_TILE_URL,
} from "../driverGpsMonitor.constants";
import { createDriverGpsPopupContent } from "../driverGpsMonitor.popup";
import { isValidCoordinate } from "../driverGpsMonitor.schema";
import type { DriverGpsDriver } from "../driverGpsMonitor.types";

interface DriverGpsMapProps {
  drivers: DriverGpsDriver[];
  selectedDriverId: string | null;
  onSelect: (driverId: string) => void;
}

export function DriverGpsMap({ drivers, selectedDriverId, onSelect }: DriverGpsMapProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef(new Map<string, Marker>());
  const didInitialFit = useRef(false);
  const [tileUnavailable, setTileUnavailable] = useState(false);

  useEffect(() => {
    if (!hostRef.current) return;
    const markers = new Map<string, Marker>();
    markersRef.current = markers;
    const map = L.map(hostRef.current, { zoomControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView(DRIVER_GPS_DEFAULT_CENTER, 11);
    mapRef.current = map;
    const failedTiles = new Set<string>();
    const tileLayer = L.tileLayer(DRIVER_GPS_MAP_TILE_URL, { attribution: DRIVER_GPS_MAP_ATTRIBUTION, maxZoom: 19 });
    const onTileError = (event: TileErrorEvent) => {
      failedTiles.add(event.tile.src);
      setTileUnavailable(true);
    };
    const onTileLoad = (event: TileEvent) => {
      failedTiles.delete(event.tile.src);
      setTileUnavailable(failedTiles.size > 0);
    };
    tileLayer.on("tileerror", onTileError);
    tileLayer.on("tileload", onTileLoad);
    tileLayer.addTo(map);
    return () => {
      map.stop();
      tileLayer.off("tileerror", onTileError);
      tileLayer.off("tileload", onTileLoad);
      markers.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current.clear();
    const located = drivers.filter((driver) => isValidCoordinate(driver.latitude, driver.longitude));
    for (const driver of located) {
      const marker = L.marker([driver.latitude!, driver.longitude!], {
        icon: L.divIcon({ className: "gps-marker-icon", html: '<span class="gps-marker-dot"></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
        title: `${driver.full_name} (${driver.employee_code})`,
      }).addTo(map);
      marker.bindPopup(createDriverGpsPopupContent(driver));
      marker.on("click", () => onSelect(driver.driver_id));
      markersRef.current.set(driver.driver_id, marker);
    }
    if (!didInitialFit.current && located.length > 0) {
      const bounds = L.latLngBounds(located.map((driver) => [driver.latitude!, driver.longitude!] as [number, number]));
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
      didInitialFit.current = true;
    }
  }, [drivers, onSelect]);

  useEffect(() => {
    if (!selectedDriverId) return;
    const marker = markersRef.current.get(selectedDriverId);
    if (marker) {
      mapRef.current?.panTo(marker.getLatLng());
      marker.openPopup();
    }
  }, [selectedDriverId, drivers]);

  return (
    <div className="driver-gps-map-shell">
      <div ref={hostRef} className="driver-gps-map" role="application" aria-label="Bản đồ vị trí GPS tài xế" />
      {tileUnavailable && <div className="driver-gps-tile-alert" role="status" aria-live="polite">Không tải được một số ảnh nền OpenStreetMap. Danh sách tài xế và vị trí mẫu vẫn dùng được.</div>}
    </div>
  );
}
