import { useMemo } from "react";
import { divIcon } from "leaflet";
import "leaflet/dist/leaflet.css";
import { Clock, ExternalLink, MapPin } from "lucide-react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import type { ContactHeadquarters } from "../types/contact.types";

export interface ContactMapProps {
  headquarters: ContactHeadquarters;
}

/**
 * Renders the headquarters Leaflet map with a CSS pin marker (avoids broken
 * Vite PNG icon resolution) and an isolated stacking context below app dialogs.
 */
export function ContactMap({ headquarters }: ContactMapProps) {
  const position: [number, number] = [
    headquarters.latitude,
    headquarters.longitude,
  ];
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${headquarters.latitude},${headquarters.longitude}`;

  const pinIcon = useMemo(
    () =>
      divIcon({
        className: "",
        html: '<span class="block h-5 w-5 rounded-full border-[3px] border-white bg-primary shadow-md ring-4 ring-primary/25"></span>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
        popupAnchor: [0, -14],
      }),
    [],
  );

  return (
    <div className="relative isolate flex h-full min-h-[380px] w-full flex-col overflow-hidden rounded-xl border border-border bg-muted/30 lg:min-h-[480px]">
      <MapContainer
        center={position}
        zoom={14}
        scrollWheelZoom={false}
        className="h-full min-h-[380px] w-full flex-1 [&_.leaflet-tile-pane]:contrast-[1.03] [&_.leaflet-tile-pane]:grayscale-[35%]"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={position} icon={pinIcon}>
          <Popup>
            <div className="space-y-1 text-xs leading-relaxed">
              <p className="font-semibold">{headquarters.name}</p>
              <p>{headquarters.address}</p>
              <p>{headquarters.workingHours}</p>
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                Mở Google Maps
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </Popup>
        </Marker>
      </MapContainer>

      <div className="absolute bottom-3 left-3 right-3 z-10 rounded-lg border border-border bg-background/95 p-3.5 text-xs shadow-sm backdrop-blur sm:right-auto sm:max-w-xs">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{headquarters.name}</span>
        </p>
        <p className="mt-1 text-muted-foreground">{headquarters.address}</p>
        <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{headquarters.workingHours}</span>
        </p>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"
        >
          Chỉ đường trên Google Maps
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
