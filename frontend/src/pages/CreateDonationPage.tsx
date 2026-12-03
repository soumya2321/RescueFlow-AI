import { useAuth } from '../context/AuthContext';
import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, PlusCircle } from 'lucide-react';
import { donationsApi } from '../api/services';
import { extractErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

export const CreateDonationPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();

  const isEditing = Boolean(id);

  const [loadingDonation, setLoadingDonation] =
    useState(isEditing);

  const [editBlocked, setEditBlocked] = useState(false);
  const { showToast } = useToast();

  const [foodName, setFoodName] = useState('');
  const [foodCategory, setFoodCategory] = useState('Cooked Food');
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState('kg');
const [foodCondition, setFoodCondition] = useState('Fresh');
const [storageType, setStorageType] = useState('Room Temperature');
const [pickupDeadline, setPickupDeadline] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [description, setDescription] = useState('');
  const [preparedAt, setPreparedAt] = useState('');
  const [foodExpiresAt, setFoodExpiresAt] = useState('');
  const [allergenInformation, setAllergenInformation] = useState('');

  const [safety, setSafety] = useState({
    noVisibleSpoilage: false,
    properStorageConfirmed: false,
    safePackagingConfirmed: false,
    withinConsumptionPeriod: false,
    foodInformationConfirmed: false
  });

  const safetyLabels: Record<keyof typeof safety, string> = {
    noVisibleSpoilage: 'Food has no visible signs of spoilage.',
    properStorageConfirmed: 'Food has been stored under appropriate conditions.',
    safePackagingConfirmed: 'Food is packed in clean and suitable containers.',
    withinConsumptionPeriod: 'Food is within its safe consumption period.',
    foodInformationConfirmed: 'Food preparation and expiry information is accurate.'
  };

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toLocalInput = (value?: string | null) => {
    if (!value) return '';

    const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
      ? value
      : value + 'Z';

    const date = new Date(normalized);

    if (!Number.isFinite(date.getTime())) return '';

    return new Date(
      date.getTime() - date.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 16);
  };

  useEffect(() => {
    if (!id) {
      setLoadingDonation(false);
      setEditBlocked(false);
      return;
    }

    let active = true;

    setLoadingDonation(true);
    setEditBlocked(false);
    setError('');

    donationsApi.getById(Number(id))
      .then(donation => {
        if (!active) return;

        if (
          donation.status !== 'Available' ||
          donation.donorId !== user?.userId
        ) {
          setEditBlocked(true);
          setError('Only your available donations can be edited.');
          return;
        }

        setFoodName(donation.foodName);
        setFoodCategory(donation.foodCategory);
        setQuantity(String(donation.quantity));
        setUnit(donation.unit);
        setFoodCondition(donation.foodCondition);
        setStorageType(donation.storageType);
        setPickupDeadline(toLocalInput(donation.pickupDeadline));
        setPickupAddress(donation.pickupAddress);
        setDescription(donation.description || '');

        setPreparedAt(toLocalInput(donation.preparedAt));
        setFoodExpiresAt(toLocalInput(donation.foodExpiresAt));
        setAllergenInformation(donation.allergenInformation || '');

        setSafety({
          noVisibleSpoilage: false,
          properStorageConfirmed: false,
          safePackagingConfirmed: false,
          withinConsumptionPeriod: false,
          foodInformationConfirmed: false
        });
      })
      .catch(err => {
        if (!active) return;

        setEditBlocked(true);
        setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingDonation(false);
      });

    return () => {
      active = false;
    };
  }, [id, user?.userId]);

  const handleSubmit = async (e: React.FormEvent) => {
    if (loadingDonation || editBlocked) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    setError('');

    const qtyNum = Number(quantity);
    if (!foodName.trim()) return setError('Food name is required.');
    if (!qtyNum || qtyNum <= 0) return setError('Quantity must be greater than zero.');
    if (!pickupDeadline) return setError('Pickup deadline is required.');
    const deadlineIso = new Date(pickupDeadline).toISOString();
    if (new Date(deadlineIso).getTime() <= Date.now()) {
      return setError('Pickup deadline must be in the future.');
    }
    if (!pickupAddress.trim()) return setError('Pickup address is required.');

    if (!preparedAt || !foodExpiresAt) {
      return setError('Preparation and expiry times are required.');
    }

    const preparedTime = new Date(preparedAt).getTime();
    const expiryTime = new Date(foodExpiresAt).getTime();

    if (
      !Number.isFinite(preparedTime) ||
      !Number.isFinite(expiryTime) ||
      preparedTime > Date.now() ||
      expiryTime <= Date.now() ||
      expiryTime <= preparedTime ||
      new Date(pickupDeadline).getTime() >= expiryTime
    ) {
      return setError('Check preparation, expiry and pickup deadline.');
    }

    if (!allergenInformation.trim()) {
      return setError('Provide known allergens or enter Unknown.');
    }

    if (!Object.values(safety).every(Boolean)) {
      return setError('Confirm all food safety declarations.');
    }

    setSubmitting(true);
    try {
      const payload = {
        foodName: foodName.trim(),
        foodCategory,
        quantity: qtyNum,
        unit,
        preparedAt: new Date(preparedAt).toISOString(),
        foodExpiresAt: new Date(foodExpiresAt).toISOString(),
        allergenInformation: allergenInformation.trim(),
        ...safety,
        foodCondition,
        storageType,
        pickupDeadline: deadlineIso,
        pickupAddress: pickupAddress.trim(),
        description: description.trim() || undefined
      };

      const created = isEditing
        ? await donationsApi.update(Number(id), payload)
        : await donationsApi.create(payload);
      showToast(`Donation #${created.donationId} ${isEditing ? "updated" : "created"} (Urgency: ${created.urgencyScore} Â· ${created.urgencyLevel})!`, 'success');
      navigate(`/donations/${created.donationId}`);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{isEditing ? "Edit Food Donation" : "Create Surplus Food Donation"}</h1>
        <p className="text-sm text-slate-500">
          Your Donor ID is automatically attached from your JWT session. The backend calculates the AI urgency score on submission.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      {loadingDonation && (
        <p className="text-sm text-slate-500">
          Loading donation...
        </p>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <fieldset className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
          <legend className="font-bold text-emerald-800 px-2">
            Food Safety Declaration
          </legend>

          <p className="text-sm text-slate-600">
            Confirm every declaration before submitting.
            Do not donate food if its safety is uncertain.
          </p>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm font-medium">
              Prepared or Packaged At *
              <input
                type="datetime-local"
                required
                value={preparedAt}
                onChange={e => setPreparedAt(e.target.value)}
                className="block w-full border rounded-lg p-2 mt-1"
              />
            </label>

            <label className="text-sm font-medium">
              Consumption Deadline *
              <input
                type="datetime-local"
                required
                value={foodExpiresAt}
                onChange={e => setFoodExpiresAt(e.target.value)}
                className="block w-full border rounded-lg p-2 mt-1"
              />
            </label>
          </div>

          <label className="block text-sm font-medium">
            Allergen Information *
            <textarea
              required
              maxLength={500}
              rows={2}
              value={allergenInformation}
              onChange={e => setAllergenInformation(e.target.value)}
              placeholder="Known allergens, e.g. milk, wheat, peanuts; or Unknown"
              className="block w-full border rounded-lg p-2 mt-1"
            />
          </label>

          {(Object.keys(safety) as Array<keyof typeof safety>).map(key => (
            <label
              key={key}
              className="flex items-start gap-3 text-sm text-slate-700"
            >
              <input
                type="checkbox"
                required
                checked={safety[key]}
                onChange={e =>
                  setSafety(previous => ({
                    ...previous,
                    [key]: e.target.checked
                  }))
                }
                className="mt-1 accent-emerald-600"
              />
              <span>{safetyLabels[key]}</span>
            </label>
          ))}

          <p className="text-xs text-slate-500">
            This is a donor declaration, not independent
            food safety certification.
          </p>
        </fieldset>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Food Name *</label>
            <input
              type="text"
              required
              maxLength={200}
              value={foodName}
              onChange={(e) => setFoodName(e.target.value)}
              placeholder="e.g., Veg Pulao & Raita"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Food Category *</label>
            <select
              value={foodCategory}
              onChange={(e) => setFoodCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="Cooked Food">Cooked Food</option>
              <option value="Raw Vegetables">Raw Vegetables</option>
              <option value="Bakery Items">Bakery Items</option>
              <option value="Dairy & Beverages">Dairy &amp; Beverages</option>
              <option value="Packaged Dry Goods">Packaged Dry Goods</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="kg">kg</option>
              <option value="meals">meals</option>
              <option value="packets">packets</option>
              <option value="litres">litres</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Food Condition *</label>
            <select
              value={foodCondition}
              onChange={(e) => setFoodCondition(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
            <option value="Fresh">Fresh</option>
<option value="Packed">Packed</option>
<option value="Leftover">Leftover</option>
<option value="Near Expiry">Near Expiry</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Storage Type *</label>
            <select
              value={storageType}
              onChange={(e) => setStorageType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
             <option value="Room Temperature">Room Temperature</option>
<option value="Refrigerated">Refrigerated</option>
<option value="Frozen">Frozen</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pickup Deadline *</label>
            <input
              type="datetime-local"
              required
              value={pickupDeadline}
              onChange={(e) => setPickupDeadline(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Pickup Address *</label>
          <input
            type="text"
            required
            maxLength={500}
            value={pickupAddress}
            onChange={(e) => setPickupAddress(e.target.value)}
            placeholder="Street, landmark, city"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Notes</label>
          <textarea
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Packaging details, allergens, or pickup instructions..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || loadingDonation || editBlocked}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
            <span>{submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Submit Donation'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
