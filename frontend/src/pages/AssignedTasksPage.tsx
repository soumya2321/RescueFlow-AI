import { useRescueStatusRefresh } from '../hooks/useRescueStatusRefresh';
import { DonationExpirationCountdown } from '../components/DonationExpirationCountdown';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { assignmentsApi, donationsApi } from '../api/services';
import { extractErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { AssignmentOtpVerifier } from '../components/AssignmentOtpVerifier';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/FeedbackStates';
import { StatusBadge } from '../components/Badges';
import type { Donation, VolunteerAssignment } from '../types';

interface TaskWithDonation {
  assignment: VolunteerAssignment;
  donation?: Donation;
}

export const AssignedTasksPage: React.FC = () => {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<TaskWithDonation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTasks = async () => {
    setLoading(true);
    setError('');
    try {
      const [assignments, donations] = await Promise.all([
        assignmentsApi.getMyAssignments(),
        donationsApi.getAll()
      ]);
      const map = new Map(donations.map((d) => [d.donationId, d]));
      setTasks(assignments.map((a) => ({ assignment: a, donation: map.get(a.donationId) })));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);


  useRescueStatusRefresh(
    async () => {
      const [assignments, donations] = await Promise.all([
        assignmentsApi.getMyAssignments(),
        donationsApi.getAll()
      ]);

      const map = new Map(
        donations.map(d => [d.donationId, d])
      );

      setTasks(assignments.map(a => ({
        assignment: a,
        donation: map.get(a.donationId)
      })));
    },
    !loading && !error,
    'assigned-tasks'
  );

  if (loading) return <LoadingSpinner label="Loading assigned pickup tasks..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadTasks} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Assigned Pickup &amp; Delivery Tasks</h1>
        <p className="text-sm text-slate-500">Verify food pickups and deliveries using four-digit OTPs.</p>
      </div>

      {tasks.length === 0 ? (
        <EmptyState title="No assigned tasks" description="When an NGO assigns you to a donation, it will appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tasks.map(({ assignment, donation }) => (
            <div key={assignment.assignmentId} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-slate-400">ASSIGNMENT #{assignment.assignmentId}</div>
                  <h3 className="font-bold text-slate-900">
                    {donation?.foodName || `Donation #${assignment.donationId}`}
                  </h3>
                  {donation && (
                    <div className="text-xs text-slate-500 mt-0.5">
                      {donation.quantity} {donation.unit} · {donation.foodCategory}
                    </div>
                  )}
                </div>
                <StatusBadge status={assignment.status} />
              </div>

              {donation && (
                <DonationExpirationCountdown donation={donation} />
              )}

              {donation && (
                <div className="text-xs text-slate-600 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{donation.pickupAddress}</span>
                </div>
              )}

              <div className="flex flex-col items-start gap-3 pt-3 border-t border-slate-100">
                <Link to={`/donations/${assignment.donationId}`} className="text-xs font-semibold text-emerald-600">
                  View Details →
                </Link>
                {assignment.status === 'Assigned' && (
                  <AssignmentOtpVerifier
                    key={`${assignment.assignmentId}-pickup`}
                    assignmentId={assignment.assignmentId}
                    purpose="pickup"
                    onVerified={async () => {
                      showToast('Pickup OTP verified successfully!', 'success');
                      await loadTasks();
                    }}
                  />
                )}
                {assignment.status === 'PickedUp' && (
                  <AssignmentOtpVerifier
                    key={`${assignment.assignmentId}-delivery`}
                    assignmentId={assignment.assignmentId}
                    purpose="delivery"
                    onVerified={async () => {
                      showToast('Delivery OTP verified successfully!', 'success');
                      await loadTasks();
                    }}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
