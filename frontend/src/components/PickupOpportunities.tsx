import { useEffect, useState } from 'react';
import { Truck, RefreshCw } from 'lucide-react';
import { apiClient, extractErrorMessage } from '../api/client';

interface Opportunity {
  donationId: number;
  foodName: string;
  foodCategory: string;
  quantity: number;
  unit: string;
  pickupDeadline: string;
  urgencyLevel: string;
}

export function PickupOpportunities() {
  const [items, setItems] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const response = await apiClient.get<Opportunity[]>(
        '/api/pickup-opportunities'
      );
      setItems(response.data);
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();

    const timer = window.setInterval(load, 15000);

    window.addEventListener(
      'rescueflow-notifications-changed', load
    );

    return () => {
      window.clearInterval(timer);
      window.removeEventListener(
        'rescueflow-notifications-changed', load
      );
    };
  }, []);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Truck className="w-5 h-5 text-emerald-600" />
          Available Pickup Opportunities
        </h2>

        <button
          onClick={() => void load()}
          className="p-2 rounded-lg hover:bg-slate-100"
          aria-label="Refresh opportunities"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <p className="text-sm text-slate-500">
        Donations accepted by NGOs and awaiting volunteer assignment.
      </p>

      {loading && <p>Loading pickup opportunities...</p>}

      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}

      {!loading && !error && items.length === 0 && (
        <p className="text-sm text-slate-500">
          No pickup opportunities available right now.
        </p>
      )}

      {!error && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map(item => (
            <article
              key={item.donationId}
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2"
            >
              <h3 className="font-bold text-slate-900">
                {item.foodName}
              </h3>

              <p className="text-sm text-slate-600">
                {item.foodCategory}
              </p>

              <p className="text-sm">
                Quantity: {item.quantity} {item.unit}
              </p>

              <p className="text-sm">
                Urgency: {item.urgencyLevel}
              </p>

              <p className="text-sm">
                Pickup deadline: {
                  new Date(
                    /(?:Z|[+-]\d{2}:\d{2})$/i.test(item.pickupDeadline)
                      ? item.pickupDeadline
                      : item.pickupDeadline + 'Z'
                  ).toLocaleString()
                }
              </p>

              <div className="text-xs font-semibold text-emerald-700">
                Awaiting NGO assignment
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
