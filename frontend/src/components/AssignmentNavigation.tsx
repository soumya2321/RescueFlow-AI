import { useEffect, useState } from 'react';
import { MapPin, Navigation, Truck } from 'lucide-react';
import { apiClient } from '../api/client';

interface NavigationDetails {
  donationId: number;
  pickupAddress: string;
  deliveryAddress: string;
  organizationName: string;
}

function mapsUrl(address: string): string {
  return 'https://www.google.com/maps/dir/?api=1&destination='
    + encodeURIComponent(address)
    + '&travelmode=driving';
}

export function AssignmentNavigation({
  donationId
}: {
  donationId: number;
}) {
  const [data, setData] =
    useState<NavigationDetails | null>(null);

  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    setData(null);
    setError(false);

    apiClient
      .get<NavigationDetails>(
        `/api/assignment-navigation/${donationId}`
      )
      .then(response => {
        if (active) setData(response.data);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, [donationId]);

  if (error) {
    return (
      <p className="text-sm text-slate-500">
        Navigation details are currently unavailable.
      </p>
    );
  }

  if (!data) {
    return <p>Loading navigation details...</p>;
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">

      <h2 className="flex items-center gap-2 font-bold text-lg">
        <Navigation className="w-5 h-5 text-emerald-600" />
        Pickup and Delivery Navigation
      </h2>

      <div className="grid md:grid-cols-2 gap-4">

        <div className="border rounded-xl p-4 space-y-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <MapPin className="w-5 h-5 text-emerald-600" />
            Pickup Location
          </h3>

          <p className="text-sm text-slate-600">
            {data.pickupAddress}
          </p>

          <a
            href={mapsUrl(data.pickupAddress)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold"
          >
            <Navigation className="w-4 h-4" />
            Navigate to Pickup
          </a>
        </div>

        <div className="border rounded-xl p-4 space-y-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <Truck className="w-5 h-5 text-blue-600" />
            Delivery Location
          </h3>

          <p className="font-medium text-sm">
            {data.organizationName}
          </p>

          <p className="text-sm text-slate-600">
            {data.deliveryAddress}
          </p>

          <a
            href={mapsUrl(data.deliveryAddress)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold"
          >
            <Navigation className="w-4 h-4" />
            Navigate to NGO
          </a>
        </div>

      </div>

      <p className="text-xs text-slate-500">
        Directions open in Google Maps.
        Confirm the destination before travelling.
      </p>

    </section>
  );
}
