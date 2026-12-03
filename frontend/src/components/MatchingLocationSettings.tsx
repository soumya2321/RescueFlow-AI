import { useEffect, useState } from 'react';
import {
  MapPin,
  Navigation,
  Save,
  Loader2,
  ShieldCheck
} from 'lucide-react';

import { apiClient } from '../api/client';
import { extractErrorMessage } from '../api/client';

interface Props {
  mode: 'donation' | 'ngo' | 'volunteer';
  donationId?: number;
  initialLatitude?: number | null;
  initialLongitude?: number | null;
}

interface LocationResponse {
  latitude?: number | null;
  longitude?: number | null;
  pickupLatitude?: number | null;
  pickupLongitude?: number | null;
  isAvailableForPickup?: boolean;
  locationUpdatedAt?: string | null;
}

export function MatchingLocationSettings({
  mode,
  donationId,
  initialLatitude,
  initialLongitude
}: Props) {

  const [latitude, setLatitude] = useState(
    initialLatitude?.toString() ?? ''
  );

  const [longitude, setLongitude] = useState(
    initialLongitude?.toString() ?? ''
  );

  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(mode !== 'donation');
  const [ready, setReady] = useState(mode === 'donation');
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const endpoint = mode === 'donation'
    ? `/api/matching-location/donation/${donationId}`
    : `/api/matching-location/${mode}`;

  // Load the user's existing saved settings.

  useEffect(() => {
    let cancelled = false;

    if (mode === 'donation') {
      setLatitude(initialLatitude?.toString() ?? '');
      setLongitude(initialLongitude?.toString() ?? '');
      setReady(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setReady(false);
    setError('');

    apiClient.get<LocationResponse>(endpoint)
      .then(({ data }) => {
        if (cancelled) return;

        setLatitude(data.latitude?.toString() ?? '');
        setLongitude(data.longitude?.toString() ?? '');
        setAvailable(data.isAvailableForPickup ?? false);
        setReady(true);
      })
      .catch(err => {
        if (!cancelled) {
          setError(extractErrorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };

  }, [endpoint, mode, initialLatitude, initialLongitude]);

  // Request location only after explicit user interaction.

  const captureLocation = () => {
    setError('');
    setMessage('');

    if (!window.isSecureContext) {
      setError(
        'GPS requires HTTPS or localhost. Enter coordinates manually instead.'
      );
      return;
    }

    if (!navigator.geolocation) {
      setError(
        'Geolocation is unavailable. Enter coordinates manually.'
      );
      return;
    }

    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      position => {
        setLatitude(
          position.coords.latitude.toFixed(6)
        );

        setLongitude(
          position.coords.longitude.toFixed(6)
        );

        setLocating(false);

        setMessage(
          'Location captured. Verify the coordinates and save.'
        );
      },

      err => {
        setLocating(false);

        setError(
          err.code === 1
            ? 'Location permission denied. Manual entry is available.'
            : 'Unable to capture location. Try again or enter coordinates manually.'
        );
      },

      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  };

  const saveLocation = async (
    clearCoordinates = false
  ) => {
    setError('');
    setMessage('');

    if (!ready) return;

    if (mode === 'donation' && !donationId) {
      setError('Donation ID is missing.');
      return;
    }

    const removeLocation =
      clearCoordinates ||
      (mode === 'volunteer' && !available);

    const latText = removeLocation
      ? ''
      : latitude.trim();

    const lonText = removeLocation
      ? ''
      : longitude.trim();

    if (Boolean(latText) !== Boolean(lonText)) {
      setError(
        'Enter both latitude and longitude, or leave both empty.'
      );
      return;
    }

    const lat = latText === ''
      ? null
      : Number(latText);

    const lon = lonText === ''
      ? null
      : Number(lonText);

    if (
      (lat !== null &&
        (!Number.isFinite(lat) ||
         lat < -90 || lat > 90)) ||
      (lon !== null &&
        (!Number.isFinite(lon) ||
         lon < -180 || lon > 180))
    ) {
      setError('Invalid geographical coordinates.');
      return;
    }

    setSaving(true);

    try {
      const payload = mode === 'volunteer'
        ? {
            latitude: lat,
            longitude: lon,
            isAvailableForPickup: available
          }
        : {
            latitude: lat,
            longitude: lon
          };

      await apiClient.put(endpoint, payload);

      setLatitude(lat?.toString() ?? '');
      setLongitude(lon?.toString() ?? '');

      setMessage(
        removeLocation
          ? 'Stored location removed successfully.'
          : 'Matching settings saved successfully.'
      );

      window.dispatchEvent(
        new Event('rescueflow-matching-changed')
      );

    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const title = mode === 'donation'
    ? 'Donation Pickup Location'
    : mode === 'ngo'
      ? 'Organization Matching Location'
      : 'Volunteer Pickup Availability';

  const busy = loading || saving || locating;

  const locationDisabled =
    busy ||
    !ready ||
    (mode === 'volunteer' && !available);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">

      <div className="flex items-center gap-2">
        <MapPin className="w-5 h-5 text-emerald-600" />

        <h2 className="font-semibold text-slate-900">
          {title}
        </h2>
      </div>

      <p className="text-sm text-slate-600">
        Optional coordinates help RescueFlow calculate
        straight-line distances for intelligent recommendations.
      </p>

      {loading && (
        <p className="text-sm text-slate-500">
          Loading saved settings...
        </p>
      )}

      {mode === 'volunteer' && (
        <label className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">

          <input
            type="checkbox"
            checked={available}
            disabled={busy || !ready}
            onChange={e => {
              setAvailable(e.target.checked);
              setMessage('');
            }}
            className="w-4 h-4"
          />

          <span className="text-sm font-medium">
            I am available for food pickup
          </span>

        </label>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

        <label className="space-y-1">
          <span className="text-sm font-medium">
            Latitude
          </span>

          <input
            type="number"
            step="any"
            min="-90"
            max="90"
            value={latitude}
            disabled={locationDisabled}
            onChange={e => setLatitude(e.target.value)}
            placeholder="Enter latitude"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
          />
        </label>

        <label className="space-y-1">
          <span className="text-sm font-medium">
            Longitude
          </span>

          <input
            type="number"
            step="any"
            min="-180"
            max="180"
            value={longitude}
            disabled={locationDisabled}
            onChange={e => setLongitude(e.target.value)}
            placeholder="Enter longitude"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
          />
        </label>

      </div>

      <div className="flex flex-wrap gap-2">

        <button
          type="button"
          onClick={captureLocation}
          disabled={locationDisabled}
          className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 px-3 py-2 text-sm text-emerald-700 disabled:opacity-50"
        >
          {locating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Navigation className="w-4 h-4" />
          )}

          Use Current Location
        </button>

        <button
          type="button"
          disabled={busy || !ready}
          onClick={() => void saveLocation()}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}

          Save Settings
        </button>

        <button
          type="button"
          disabled={busy || !ready}
          onClick={() => void saveLocation(true)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
        >
          Remove Saved Location
        </button>

      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="text-sm text-emerald-700">
          {message}
        </p>
      )}

      <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3">

        <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />

        <p className="text-xs text-slate-600">
          Location sharing is optional. No continuous GPS
          tracking is performed.

          {mode === 'volunteer' &&
            ' Saving offline availability removes your stored coordinates.'}

          {mode === 'donation' &&
            ' Verify that these coordinates represent the actual food pickup location.'}

          {mode === 'ngo' &&
            ' Verify that these coordinates represent your organization.'}
        </p>

      </div>

    </section>
  );
}
