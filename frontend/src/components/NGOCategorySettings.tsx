import { useEffect, useState } from 'react';
import {
  Utensils,
  Save,
  Loader2
} from 'lucide-react';

import {
  apiClient,
  extractErrorMessage
} from '../api/client';

interface CategoryResponse {
  availableCategories: string[];
  selectedCategories: string[];
  verificationStatus: string;
}

export function NGOCategorySettings() {
  const [categories, setCategories] =
    useState<string[]>([]);

  const [selected, setSelected] =
    useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get<CategoryResponse>('/api/ngo/categories')
      .then(({ data }) => {
        if (cancelled) return;

        setCategories(data.availableCategories);
        setSelected(data.selectedCategories);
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
  }, []);

  const toggle = (category: string) => {
    setSelected(current =>
      current.includes(category)
        ? current.filter(value => value !== category)
        : [...current, category]
    );

    setMessage('');
    setError('');
  };

  const save = async () => {
    if (!ready || saving) return;

    setSaving(true);
    setError('');
    setMessage('');

    try {
      const { data } = await apiClient.put<{
        selectedCategories: string[];
      }>('/api/ngo/categories', {
        categories: selected
      });

      setSelected(data.selectedCategories);

      setMessage(
        'Food category preferences saved successfully.'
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

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">

      <div className="flex items-center gap-2">
        <Utensils className="w-5 h-5 text-emerald-600" />

        <h2 className="font-semibold text-slate-900">
          Accepted Food Categories
        </h2>
      </div>

      <p className="text-sm text-slate-600">
        Select the food categories your organization
        is equipped to accept.
        Matching categories contribute up to 20 points
        to intelligent NGO recommendations.
      </p>

      {loading && (
        <p className="text-sm text-slate-500">
          Loading category preferences...
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

        {categories.map(category => (
          <label
            key={category}
            className={`flex items-center gap-3 rounded-lg border p-3 ${
              selected.includes(category)
                ? 'border-emerald-400 bg-emerald-50'
                : 'border-slate-200'
            }`}
          >
            <input
              type="checkbox"
              checked={selected.includes(category)}
              disabled={!ready || saving}
              onChange={() => toggle(category)}
              className="w-4 h-4 accent-emerald-600"
            />

            <span className="text-sm font-medium">
              {category}
            </span>
          </label>
        ))}

      </div>

      {ready && selected.length === 0 && (
        <p className="text-xs text-amber-700">
          No categories selected.
          Category compatibility points will not be awarded.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">

        <button
          type="button"
          disabled={!ready || loading || saving}
          onClick={() => void save()}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {saving
            ? <Loader2 className="w-4 h-4 animate-spin" />
            : <Save className="w-4 h-4" />}

          Save Categories
        </button>

        <span className="text-xs text-slate-500">
          {selected.length} categories selected
        </span>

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

      <p className="text-xs text-slate-500">
        Preferences improve recommendation rankings.
        They do not automatically accept or reject donations.
      </p>

    </section>
  );
}