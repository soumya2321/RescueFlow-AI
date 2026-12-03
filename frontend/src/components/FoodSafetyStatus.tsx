import { ShieldCheck, CheckCircle, AlertTriangle } from 'lucide-react';
import type { Donation } from '../types';

export function FoodSafetyStatus({
  donation
}: {
  donation: Donation;
}) {
  const checks = [
    {
      label: 'No visible spoilage',
      confirmed: donation.noVisibleSpoilage
    },
    {
      label: 'Appropriate storage',
      confirmed: donation.properStorageConfirmed
    },
    {
      label: 'Safe packaging',
      confirmed: donation.safePackagingConfirmed
    },
    {
      label: 'Within consumption period',
      confirmed: donation.withinConsumptionPeriod
    },
    {
      label: 'Food information confirmed',
      confirmed: donation.foodInformationConfirmed
    }
  ];

  const formatDate = (value?: string | null) => {
    if (!value) return 'Not provided';

    const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
      ? value
      : value + 'Z';

    return new Date(normalized).toLocaleString();
  };

  const completed =
    Boolean(donation.safetyDeclaredAt) &&
    Boolean(donation.preparedAt) &&
    Boolean(donation.foodExpiresAt) &&
    Boolean(donation.allergenInformation?.trim()) &&
    checks.every(check => check.confirmed === true);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">

      <h2 className="flex items-center gap-2 font-bold text-lg">
        <ShieldCheck className="w-6 h-6 text-emerald-600" />
        Food Safety Declaration
      </h2>

      <div className={
        completed
          ? 'rounded-lg bg-emerald-50 text-emerald-800 p-3 text-sm font-semibold'
          : 'rounded-lg bg-amber-50 text-amber-800 p-3 text-sm font-semibold'
      }>
        {completed
          ? 'Donor declaration completed'
          : 'Food safety declaration incomplete'}
      </div>

      <div className="space-y-3">
        {checks.map(check => (
          <div
            key={check.label}
            className="flex items-center gap-3 text-sm"
          >
            {check.confirmed ? (
              <CheckCircle className="w-5 h-5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-500" />
            )}

            <span>{check.label}</span>
          </div>
        ))}
      </div>

      <div className="rounded-lg bg-slate-50 p-3 space-y-2 text-sm">
        <p>
          <strong>Prepared at: </strong>
          {formatDate(donation.preparedAt)}
        </p>

        <p>
          <strong>Consumption deadline: </strong>
          {formatDate(donation.foodExpiresAt)}
        </p>

        <p>
          <strong>Allergens: </strong>
          {donation.allergenInformation || 'Not provided'}
        </p>
      </div>

      {donation.safetyDeclaredAt && (
        <p className="text-xs text-slate-500">
          Declared on: {
            new Date(
              /(?:Z|[+-]\d{2}:\d{2})$/i.test(donation.safetyDeclaredAt)
                ? donation.safetyDeclaredAt
                : donation.safetyDeclaredAt + 'Z'
            ).toLocaleString()
          }
        </p>
      )}

      <p className="text-xs text-slate-500">
        This information is declared by the donor.
        It is not independent food safety certification.
      </p>

    </section>
  );
}
