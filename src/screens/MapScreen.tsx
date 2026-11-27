import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Check,
  Copy,
  ExternalLink,
  Hospital,
  MapPin,
  Navigation,
  Phone,
  Pill,
  RefreshCw,
  Shield,
} from 'lucide-react';
import type { EmergencyPlace, EmergencyServiceCategory, LocationFix } from '../models/types';
import {
  buildGoogleMapsDirectionsLink,
  buildGoogleMapsLocationLink,
  formatCoordinates,
  formatDistance,
  haversineDistanceMeters,
} from '../utils/safetyLogic';

interface MapScreenProps {
  mapsApiKey: string;
  location: LocationFix;
  isLocating: boolean;
  initialCategory?: EmergencyServiceCategory;
  emergencyNumber: string;
  onRefreshLocation: () => void;
  onOpenCallModal: () => void;
}

const CATEGORIES: Array<{
  id: EmergencyServiceCategory;
  label: string;
  icon: typeof Hospital;
}> = [
  { id: 'hospital', label: 'Hospitals', icon: Hospital },
  { id: 'police', label: 'Police', icon: Shield },
  { id: 'pharmacy', label: 'Pharmacies', icon: Pill },
];

interface RouteSummary {
  placeId: string;
  placeName: string;
  distanceMeters: number;
  durationMinutes: number;
}

function FacilityMarker({
  place,
  selected,
  onSelect,
  onNavigateRoute,
}: {
  place: EmergencyPlace;
  selected: boolean;
  onSelect: () => void;
  onNavigateRoute: (place: EmergencyPlace) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: place.latitude, lng: place.longitude }}
        onClick={onSelect}
        title={place.name}
      >
        <Pin
          background={selected ? '#EF4444' : '#0F172A'}
          borderColor={selected ? '#FCA5A5' : '#64748B'}
          glyphColor="#FFFFFF"
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onSelect}>
          <div className="text-slate-900 p-1 max-w-[220px] space-y-1.5">
            <div className="font-bold text-sm leading-tight">{place.name}</div>
            <div className="text-xs text-slate-600">{place.address}</div>
            <button
              type="button"
              onClick={() => onNavigateRoute(place)}
              className="mt-1 px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold"
            >
              Show Route
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface PolylineLike {
  setOptions: (opts: { strokeColor?: string; strokeWeight?: number; strokeOpacity?: number }) => void;
  setMap: (map: unknown) => void;
}

interface LatLngBoundsLike {
  [key: string]: unknown;
}

function MapController({
  location,
  places,
  selectedPlaceId,
  routeTarget,
  onSelectPlace,
  onRouteComputed,
  onRouteError,
}: {
  location: LocationFix;
  places: EmergencyPlace[];
  selectedPlaceId: string | null;
  routeTarget: EmergencyPlace | null;
  onSelectPlace: (id: string | null) => void;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onRouteError: (msg: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<PolylineLike[]>([]);

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: location.latitude, lng: location.longitude });
  }, [map, location.latitude, location.longitude]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    onRouteError(null);

    if (!routesLib || !map || !routeTarget) {
      onRouteComputed(null);
      return;
    }

    let cancelled = false;
    const request = {
      origin: { lat: location.latitude, lng: location.longitude },
      destination: { lat: routeTarget.latitude, lng: routeTarget.longitude },
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    const RouteClass = (routesLib as unknown as {
      Route?: {
        computeRoutes: (req: unknown) => Promise<{
          routes?: Array<{
            distanceMeters?: number;
            durationMillis?: number;
            viewport?: LatLngBoundsLike;
            createPolylines: () => PolylineLike[];
          }>;
        }>;
      };
    }).Route;

    if (!RouteClass || typeof RouteClass.computeRoutes !== 'function') {
      onRouteError('Routes service is initializing. Use Open in Google Maps for directions.');
      return;
    }

    RouteClass.computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        const primary = routes?.[0];
        if (!primary) {
          onRouteError('No driving route returned for this destination.');
          return;
        }
        const lines = primary.createPolylines();
        lines.forEach((line) => {
          line.setOptions({
            strokeColor: '#EF4444',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          line.setMap(map);
        });
        polylinesRef.current = lines;
        if (primary.viewport) {
          (map as unknown as { fitBounds: (b: LatLngBoundsLike) => void }).fitBounds(
            primary.viewport
          );
        }
        onRouteComputed({
          placeId: routeTarget.id,
          placeName: routeTarget.name,
          distanceMeters: primary.distanceMeters ?? 0,
          durationMinutes: Math.max(1, Math.round((primary.durationMillis ?? 0) / 60000)),
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteError('Unable to draw in-map route. Use Open in Google Maps for turn-by-turn directions.');
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [
    routesLib,
    map,
    routeTarget,
    location.latitude,
    location.longitude,
    onRouteComputed,
    onRouteError,
  ]);

  return (
    <>
      <AdvancedMarker
        position={{ lat: location.latitude, lng: location.longitude }}
        title="Your Location"
      >
        <div className="w-5 h-5 rounded-full bg-sky-500 border-2 border-white shadow-lg" />
      </AdvancedMarker>

      {places.map((place) => (
        <FacilityMarker
          key={place.id}
          place={place}
          selected={place.id === selectedPlaceId}
          onSelect={() => onSelectPlace(place.id === selectedPlaceId ? null : place.id)}
          onNavigateRoute={() => onSelectPlace(place.id)}
        />
      ))}
    </>
  );
}

function InteractiveMapCanvas({
  location,
  places,
  selectedPlaceId,
  routeTarget,
  onSelectPlace,
  onRouteComputed,
  onRouteError,
}: {
  location: LocationFix;
  places: EmergencyPlace[];
  selectedPlaceId: string | null;
  routeTarget: EmergencyPlace | null;
  onSelectPlace: (id: string | null) => void;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onRouteError: (msg: string | null) => void;
}) {
  const status = useApiLoadingStatus();

  if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
    return (
      <div className="h-[380px] lg:h-[500px] w-full bg-[#070D19] border border-slate-800 rounded-2xl flex flex-col items-center justify-center p-6 text-center space-y-2">
        <MapPin className="w-8 h-8 text-slate-400" aria-hidden="true" />
        <h3 className="text-base font-semibold text-white">Interactive Map Unavailable</h3>
        <p className="text-xs text-slate-400 max-w-sm">
          Google Maps failed to initialize in this browser context. Coordinates and external Google
          Maps links remain available below.
        </p>
      </div>
    );
  }

  return (
    <div className="h-[380px] lg:h-[500px] w-full rounded-2xl overflow-hidden border border-slate-800 bg-[#070D19]">
      <GoogleMap
        defaultCenter={{ lat: location.latitude, lng: location.longitude }}
        defaultZoom={13}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        disableDefaultUI={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <MapController
          location={location}
          places={places}
          selectedPlaceId={selectedPlaceId}
          routeTarget={routeTarget}
          onSelectPlace={onSelectPlace}
          onRouteComputed={onRouteComputed}
          onRouteError={onRouteError}
        />
      </GoogleMap>
    </div>
  );
}

export function MapScreen({
  mapsApiKey,
  location,
  isLocating,
  initialCategory = 'hospital',
  emergencyNumber,
  onRefreshLocation,
  onOpenCallModal,
}: MapScreenProps) {
  const [category, setCategory] = useState<EmergencyServiceCategory>(initialCategory);
  const [places, setPlaces] = useState<EmergencyPlace[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [routeTarget, setRouteTarget] = useState<EmergencyPlace | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const mapsLink = buildGoogleMapsLocationLink(location.latitude, location.longitude);

  const fetchNearbyPlaces = useCallback(async () => {
    setLoadingPlaces(true);
    setPlacesError(null);
    setRouteTarget(null);
    setRouteSummary(null);

    try {
      const res = await fetch('/api/maps/nearby-emergency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: location.latitude,
          lng: location.longitude,
          category,
          radiusMeters: 8000,
        }),
      });

      const data = (await res.json()) as {
        places?: EmergencyPlace[];
        error?: string;
        quotaExceeded?: boolean;
      };

      if (res.status === 429 || data.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        throw new Error('Google Maps quota limit reached. Use direct emergency call if needed.');
      }

      if (!res.ok) {
        throw new Error(data.error || `Unable to search nearby ${category} facilities.`);
      }

      const enriched = (data.places || []).map((p) => ({
        ...p,
        distanceMeters: haversineDistanceMeters(
          location.latitude,
          location.longitude,
          p.latitude,
          p.longitude
        ),
      }));
      setPlaces(enriched);
    } catch (err) {
      setPlaces([]);
      setPlacesError(
        err instanceof Error ? err.message : 'Unable to fetch nearby emergency services.'
      );
    } finally {
      setLoadingPlaces(false);
    }
  }, [category, location.latitude, location.longitude]);

  useEffect(() => {
    fetchNearbyPlaces();
  }, [fetchNearbyPlaces]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(mapsLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-white">Live Location &amp; Nearby Emergency Services</h1>
          <p className="text-sm text-slate-400 mt-1">
            Share your real-time Google Maps pin or locate nearby hospitals, police, and pharmacies.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCallModal}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Phone className="w-4 h-4" aria-hidden="true" />
          Call {emergencyNumber}
        </button>
      </div>

      {/* Live Coordinates & Share Bar */}
      <section className="bg-[#0E1729] border border-slate-800 rounded-2xl p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-400">
            {location.isFallback
              ? 'Preview Center (Grant Location Permission for Live GPS)'
              : `Live GPS Fix${location.accuracyMeters ? ` · ±${location.accuracyMeters} m` : ''}`}
          </div>
          <p className="text-sm font-medium text-white">{location.address}</p>
          <p className="text-xs font-mono tabular-nums text-slate-400">
            {formatCoordinates(location.latitude, location.longitude)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRefreshLocation}
            disabled={isLocating}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
            Refresh GPS
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
          >
            {copiedLink ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedLink ? 'Link Copied' : 'Copy Maps Link'}
          </button>
          <a
            href={mapsLink}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Maps
          </a>
        </div>
      </section>

      {/* Main Map + Nearby Facilities Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Map Column */}
        <div className="lg:col-span-7 space-y-3">
          {mapsApiKey ? (
            <APIProvider apiKey={mapsApiKey} libraries={['places', 'routes', 'marker']}>
              <InteractiveMapCanvas
                location={location}
                places={places}
                selectedPlaceId={selectedPlaceId}
                routeTarget={routeTarget}
                onSelectPlace={setSelectedPlaceId}
                onRouteComputed={setRouteSummary}
                onRouteError={setRouteError}
              />
            </APIProvider>
          ) : (
            <div className="h-[380px] lg:h-[500px] w-full bg-[#0E1729] border border-slate-800 rounded-2xl flex flex-col items-center justify-center p-6 text-center space-y-2">
              <MapPin className="w-8 h-8 text-slate-400" aria-hidden="true" />
              <h3 className="text-base font-semibold text-white">Google Maps Key Pending</h3>
              <p className="text-xs text-slate-400 max-w-md">
                Configure <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span> or restart the
                server after provisioning to load the interactive map canvas.
              </p>
            </div>
          )}

          {routeSummary && (
            <div className="rounded-2xl bg-[#0E1729] border border-slate-800 px-4 py-3 flex items-center justify-between gap-4 text-sm">
              <div>
                <span className="text-slate-400">Route to </span>
                <span className="font-semibold text-white">{routeSummary.placeName}</span>
              </div>
              <div className="font-mono tabular-nums text-xs text-red-400 font-semibold whitespace-nowrap">
                {formatDistance(routeSummary.distanceMeters)} · {routeSummary.durationMinutes} min
              </div>
            </div>
          )}

          {routeError && (
            <p className="text-xs text-amber-300">{routeError}</p>
          )}
        </div>

        {/* Nearby Services List Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-1.5 p-1 bg-[#0E1729] border border-slate-800 rounded-xl">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex-1 min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    active ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-3 max-h-[452px] overflow-y-auto pr-1">
            {loadingPlaces ? (
              <div className="bg-[#0E1729] border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">
                Searching nearby {category} facilities…
              </div>
            ) : placesError ? (
              <div className="bg-[#0E1729] border border-slate-800 rounded-2xl p-6 space-y-3">
                <p className="text-sm text-amber-300">{placesError}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={fetchNearbyPlaces}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
                  >
                    Retry Search
                  </button>
                  <a
                    href={`https://www.google.com/maps/search/${category}/@${location.latitude},${location.longitude},14z`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Search in Google Maps
                  </a>
                </div>
              </div>
            ) : places.length === 0 ? (
              <div className="bg-[#0E1729] border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">
                No nearby {category} results found within 8 km. Try expanding in Google Maps or
                calling {emergencyNumber}.
              </div>
            ) : (
              places.map((place) => {
                const isSelected = selectedPlaceId === place.id;
                const directionsHref = buildGoogleMapsDirectionsLink(
                  location.latitude,
                  location.longitude,
                  place.latitude,
                  place.longitude
                );
                return (
                  <article
                    key={place.id}
                    className={`bg-[#0E1729] border rounded-2xl p-4 space-y-3 transition-colors ${
                      isSelected ? 'border-red-500/60' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-bold text-white">{place.name}</h2>
                        <p className="text-xs text-slate-400 mt-0.5">{place.address}</p>
                        <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
                          {formatDistance(place.distanceMeters)}
                          {place.openNow !== null && place.openNow !== undefined && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span className={place.openNow ? 'text-emerald-400' : 'text-amber-300'}>
                                {place.openNow ? 'Open now' : 'Closed'}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlaceId(place.id);
                          setRouteTarget(place);
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                        Directions
                      </button>

                      <a
                        href={directionsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        Maps App
                      </a>

                      {place.phoneNumber && (
                        <a
                          href={`tel:${place.phoneNumber.replace(/\s+/g, '')}`}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                          Call
                        </a>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
