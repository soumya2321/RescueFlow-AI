import { useEffect, useState } from 'react';
import {
  BrainCircuit,
  Building2,
  UserRound,
  MapPin,
  RefreshCw,
  Loader2,
  ChevronDown
} from 'lucide-react';

import {
  apiClient,
  extractErrorMessage
} from '../api/client';

interface MatchFactor {
  name: string;
  weight: number;
  earnedPoints: number;
  explanation: string;
}

interface MatchResult {
  score: number;
  level: string;
  distanceKm: number | null;
  factors: MatchFactor[];
}

interface NgoRecommendation {
  ngoUserId: number;
  organizationName: string;
  maximumCapacity: number;
  availableCapacity: number;
  capacityUnit: string;
  activeDonations: number;
  categoryCompatibilityVerified: boolean;
  match: MatchResult;
}

interface VolunteerRecommendation {
  volunteerId: number;
  fullName: string;
  isAvailableForPickup: boolean;
  hasFreshLocation: boolean;
  activeAssignments: number;
  completedAssignments: number;
  failedAssignments: number;
  match: MatchResult;
}

type Recommendation =
  NgoRecommendation | VolunteerRecommendation;

interface RecommendationResponse {
  donationId: number;
  totalEligible: number;
  maximumCurrentlyAchievableScore?: number;
  recommendations: Recommendation[];
}

interface Props {
  mode: 'ngos' | 'volunteers';
  donationId: number;
  selectedVolunteerId?: number;
  onSelectVolunteer?: (id: number) => void;
}

export function IntelligentRecommendations({
  mode,
  donationId,
  selectedVolunteerId,
  onSelectVolunteer
}: Props) {

  const [result, setResult] =
    useState<RecommendationResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  const [expanded, setExpanded] =
    useState<number[]>([]);

  const isNgoMode = mode === 'ngos';

  const refresh = () => {
    setRevision(value => value + 1);
  };

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError('');
    setResult(null);

    apiClient.get<RecommendationResponse>(
      `/api/matching-recommendations/${mode}/${donationId}`
    )
      .then(({ data }) => {
        if (!cancelled) setResult(data);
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

  }, [mode, donationId, revision]);

  useEffect(() => {
    const handleRefresh = () => {
      setRevision(value => value + 1);
    };

    window.addEventListener(
      'rescueflow-matching-changed',
      handleRefresh
    );

    window.addEventListener(
      'rescueflow-notifications-changed',
      handleRefresh
    );

    return () => {
      window.removeEventListener(
        'rescueflow-matching-changed',
        handleRefresh
      );

      window.removeEventListener(
        'rescueflow-notifications-changed',
        handleRefresh
      );
    };

  }, []);

  const toggleExpanded = (id: number) => {
    setExpanded(current =>
      current.includes(id)
        ? current.filter(value => value !== id)
        : [...current, id]
    );
  };

  const scoreColor = (score: number) =>
    score >= 85
      ? 'text-emerald-700 bg-emerald-50'
      : score >= 70
        ? 'text-teal-700 bg-teal-50'
        : score >= 50
          ? 'text-amber-700 bg-amber-50'
          : 'text-slate-600 bg-slate-100';

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">

      <div className="flex items-center justify-between gap-3">

        <div className="flex items-center gap-3">
          <BrainCircuit className="w-6 h-6 text-emerald-600" />

          <div>
            <h2 className="font-semibold text-slate-900">
              {isNgoMode
                ? 'Intelligent NGO Recommendations'
                : 'Intelligent Volunteer Recommendations'}
            </h2>

            <p className="text-xs text-slate-500 mt-1">
              Explainable weighted matching
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={refresh}
          className="inline-flex items-center gap-2 border rounded-lg px-3 py-2 text-sm disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>

      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-slate-500 py-4">
          <Loader2 className="w-4 h-4 animate-spin" />
          Calculating recommendations...
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && result && (
        <>

          <p className="text-sm text-slate-600">
            {result.totalEligible} eligible candidates.
            Showing {result.recommendations.length} recommendations.
          </p>

          {isNgoMode &&
            result.maximumCurrentlyAchievableScore !== undefined &&
            result.maximumCurrentlyAchievableScore < 100 && (
              <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                Food category compatibility is not yet verified.
                The maximum currently achievable score is
                {' '}{result.maximumCurrentlyAchievableScore}/100.
              </div>
          )}

          {result.recommendations.length === 0 && (
            <div className="rounded-xl border border-dashed p-5 text-center text-sm text-slate-500">
              No eligible candidates are currently available.
              Refresh after matching settings change.
            </div>
          )}

          {result.recommendations.map((item, index) => {

            const ngo =
              'ngoUserId' in item ? item : null;

            const volunteer =
              'volunteerId' in item ? item : null;

            const id = ngo
              ? ngo.ngoUserId
              : volunteer!.volunteerId;

            const name = ngo
              ? ngo.organizationName
              : volunteer!.fullName;

            const match = item.match;

            const isExpanded =
              expanded.includes(id);

            const selected =
              volunteer !== null &&
              selectedVolunteerId === id;

            return (
              <article
                key={id}
                className={`rounded-xl border p-4 space-y-4 ${
                  selected
                    ? 'border-emerald-500 bg-emerald-50/30'
                    : 'border-slate-200'
                }`}
              >

                <div className="flex items-start gap-3">

                  <div className="rounded-xl bg-slate-100 p-3">
                    {ngo ? (
                      <Building2 className="w-5 h-5 text-slate-700" />
                    ) : (
                      <UserRound className="w-5 h-5 text-slate-700" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">

                    <div className="text-xs text-slate-500">
                      Rank #{index + 1}
                    </div>

                    <h3 className="font-semibold text-slate-900 break-words">
                      {name}
                    </h3>

                    <p className="text-xs text-emerald-700 mt-1">
                      {ngo
                        ? 'Approved NGO'
                        : 'Available for pickup'}
                    </p>

                  </div>

                  <div className={`rounded-lg px-3 py-2 text-right ${scoreColor(match.score)}`}>
                    <div className="text-xl font-bold">
                      {match.score.toFixed(1)}
                    </div>
                    <div className="text-xs">
                      {match.level} / 100
                    </div>
                  </div>

                </div>

                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{
                      width: `${Math.max(0, Math.min(100, match.score))}%`
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">

                  <div>
                    <div className="text-xs text-slate-500">
                      Straight-line distance
                    </div>

                    <div className="font-semibold flex items-center gap-1 mt-1">
                      <MapPin className="w-4 h-4" />

                      {match.distanceKm === null
                        ? 'Unavailable'
                        : `${match.distanceKm.toFixed(1)} km`}
                    </div>
                  </div>

                  {ngo && (
                    <>
                      <div>
                        <div className="text-xs text-slate-500">
                          Estimated capacity left
                        </div>
                        <div className="font-semibold mt-1">
                          {ngo.availableCapacity} {ngo.capacityUnit}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-slate-500">
                          Active donations
                        </div>
                        <div className="font-semibold mt-1">
                          {ngo.activeDonations}
                        </div>
                      </div>
                    </>
                  )}

                  {volunteer && (
                    <>
                      <div>
                        <div className="text-xs text-slate-500">
                          Active assignments
                        </div>
                        <div className="font-semibold mt-1">
                          {volunteer.activeAssignments}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-slate-500">
                          Completed assignments
                        </div>
                        <div className="font-semibold mt-1">
                          {volunteer.completedAssignments}
                        </div>
                      </div>
                    </>
                  )}

                </div>

                {ngo && (
                  <p className={`rounded-lg px-3 py-2 text-xs ${
                    ngo.categoryCompatibilityVerified
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {ngo.categoryCompatibilityVerified
                      ? 'Food category matches NGO preferences (+20 points)'
                      : 'Food category compatibility not confirmed (0 points)'}
                  </p>
                )}

                {volunteer && !volunteer.hasFreshLocation && (
                  <p className="text-xs text-amber-700">
                    Location unavailable or outdated.
                    No proximity points awarded.
                  </p>
                )}

                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpanded(id)}
                  className="flex items-center justify-between w-full border-t pt-3 text-sm font-medium text-slate-700"
                >
                  Why this recommendation?

                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="space-y-4 rounded-lg bg-slate-50 p-3">

                    {match.factors.map(factor => (
                      <div key={factor.name} className="space-y-1">

                        <div className="flex justify-between gap-2 text-xs">

                          <span className="font-medium">
                            {factor.name}
                          </span>

                          <span>
                            {factor.earnedPoints.toFixed(2)}
                            {' / '}
                            {factor.weight}
                          </span>

                        </div>

                        <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full"
                            style={{
                              width: `${
                                factor.weight > 0
                                  ? Math.max(0, Math.min(
                                      100,
                                      factor.earnedPoints /
                                      factor.weight * 100
                                    ))
                                  : 0
                              }%`
                            }}
                          />
                        </div>

                        <p className="text-xs text-slate-500">
                          {factor.explanation}
                        </p>

                      </div>
                    ))}

                  </div>
                )}

                {volunteer && onSelectVolunteer && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectVolunteer(volunteer.volunteerId)
                    }
                    className={`w-full rounded-lg px-4 py-2 text-sm font-semibold ${
                      selected
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {selected
                      ? 'Selected for Assignment'
                      : 'Select This Volunteer'}
                  </button>
                )}

              </article>
            );
          })}

          <p className="text-xs text-slate-500">
            Recommendations are advisory and may change
            as availability and workload change.
            Scores are rule-based, not probabilities.
          </p>

        </>
      )}

    </section>
  );
}
