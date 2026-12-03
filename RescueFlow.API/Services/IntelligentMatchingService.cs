namespace RescueFlow.API.Services
{
    public sealed record MatchFactor(
        string Name,
        double Weight,
        double EarnedPoints,
        string Explanation
    );

    public sealed record MatchResult(
        double Score,
        string Level,
        double? DistanceKm,
        IReadOnlyList<MatchFactor> Factors
    );

    public sealed class IntelligentMatchingService
    {
        private const double EarthRadiusKm = 6371.0;

        public static bool ValidCoordinates(
            double? latitude,
            double? longitude)
        {
            if (!latitude.HasValue &&
                !longitude.HasValue)
            {
                return true;
            }

            return latitude.HasValue &&
                   longitude.HasValue &&
                   double.IsFinite(latitude.Value) &&
                   double.IsFinite(longitude.Value) &&
                   latitude.Value >= -90 &&
                   latitude.Value <= 90 &&
                   longitude.Value >= -180 &&
                   longitude.Value <= 180;
        }

        private static double ToRadians(double degrees)
        {
            return degrees * Math.PI / 180.0;
        }

        // ==========================================
        // HAVERSINE DISTANCE
        // ==========================================

        public double? CalculateDistanceKm(
            double? latitude1,
            double? longitude1,
            double? latitude2,
            double? longitude2)
        {
            if (!ValidCoordinates(latitude1, longitude1) ||
                !ValidCoordinates(latitude2, longitude2) ||
                !latitude1.HasValue ||
                !longitude1.HasValue ||
                !latitude2.HasValue ||
                !longitude2.HasValue)
            {
                return null;
            }

            var lat1 = ToRadians(latitude1.Value);
            var lat2 = ToRadians(latitude2.Value);

            var deltaLat = ToRadians(
                latitude2.Value - latitude1.Value);

            var deltaLon = ToRadians(
                longitude2.Value - longitude1.Value);

            var a =
                Math.Pow(Math.Sin(deltaLat / 2), 2) +
                Math.Cos(lat1) *
                Math.Cos(lat2) *
                Math.Pow(Math.Sin(deltaLon / 2), 2);

            a = Math.Clamp(a, 0.0, 1.0);

            var c = 2 * Math.Asin(Math.Sqrt(a));

            return EarthRadiusKm * c;
        }

        // ==========================================
        // NORMALIZED DISTANCE SCORE
        // ==========================================

        private static double DistanceScore(
            double? distanceKm)
        {
            if (!distanceKm.HasValue ||
                !double.IsFinite(distanceKm.Value) ||
                distanceKm.Value < 0)
            {
                return 0;
            }

            var distance = distanceKm.Value;

            if (distance <= 2) return 1.0;
            if (distance <= 5) return 0.85;
            if (distance <= 10) return 0.65;
            if (distance <= 20) return 0.40;
            if (distance <= 50) return 0.15;

            return 0.0;
        }

        private static string DistanceExplanation(
            double? distanceKm)
        {
            return distanceKm.HasValue &&
                   double.IsFinite(distanceKm.Value) &&
                   distanceKm.Value >= 0
                ? $"{distanceKm.Value:F1} km straight-line distance."
                : "Location unavailable; no proximity points awarded.";
        }

        // ==========================================
        // WORKLOAD SCORE
        // ==========================================

        private static double WorkloadScore(
            int activeAssignments)
        {
            return 1.0 /
                (1.0 + Math.Max(0, activeAssignments));
        }

        private static double Normalize(double value)
        {
            return double.IsFinite(value)
                ? Math.Clamp(value, 0.0, 1.0)
                : 0.0;
        }

        private static MatchFactor Factor(
            string name,
            double weight,
            double normalizedScore,
            string explanation)
        {
            return new MatchFactor(
                name,
                weight,
                Math.Round(
                    weight * Normalize(normalizedScore),
                    2),
                explanation
            );
        }

        private static MatchResult BuildResult(
            double? distanceKm,
            List<MatchFactor> factors)
        {
            var score = Math.Round(
                Math.Clamp(
                    factors.Sum(f => f.EarnedPoints),
                    0.0,
                    100.0),
                2);

            var level = score >= 85
                ? "Excellent"
                : score >= 70
                    ? "Good"
                    : score >= 50
                        ? "Moderate"
                        : "Low";

            var safeDistance =
                distanceKm.HasValue &&
                double.IsFinite(distanceKm.Value) &&
                distanceKm.Value >= 0
                    ? Math.Round(distanceKm.Value, 2)
                    : (double?)null;

            return new MatchResult(
                score,
                level,
                safeDistance,
                factors.AsReadOnly()
            );
        }

        // ==========================================
        // NGO MATCHING
        // ==========================================

        public MatchResult ScoreNgo(
            double? distanceKm,
            decimal donationQuantity,
            decimal availableCapacity,
            bool compatibleUnit,
            bool categoryCompatible,
            int activeDonations,
            double urgencyScore)
        {
            var proximity = DistanceScore(distanceKm);

            var capacityScore = 0.0;

            if (compatibleUnit &&
                donationQuantity > 0 &&
                availableCapacity > 0)
            {
                capacityScore = (double)Math.Min(
                    1m,
                    availableCapacity / donationQuantity);
            }

            var urgency = Normalize(
                urgencyScore / 100.0);

            // Urgent donations benefit more from nearby NGOs.
            // Urgency alone must not increase every NGO's rank.

            var urgencyFit =
                urgency * proximity +
                (1.0 - urgency) * 0.5;

            var factors = new List<MatchFactor>
            {
                Factor(
                    "Geographical proximity",
                    35,
                    proximity,
                    DistanceExplanation(distanceKm)
                ),

                Factor(
                    "Available capacity",
                    25,
                    capacityScore,
                    !compatibleUnit
                        ? "Capacity units are incompatible."
                        : availableCapacity >= donationQuantity
                            ? "Available capacity can handle the donation."
                            : "Available capacity is insufficient."
                ),

                Factor(
                    "Food category compatibility",
                    20,
                    categoryCompatible ? 1 : 0,
                    categoryCompatible
                        ? "NGO accepts this food category."
                        : "Food category compatibility not confirmed."
                ),

                Factor(
                    "Current workload",
                    10,
                    WorkloadScore(activeDonations),
                    $"{activeDonations} active donations."
                ),

                Factor(
                    "Urgency suitability",
                    10,
                    urgencyFit,
                    "Urgency evaluated together with proximity."
                )
            };

            return BuildResult(distanceKm, factors);
        }

        // ==========================================
        // VOLUNTEER MATCHING
        // ==========================================

        public MatchResult ScoreVolunteer(
            double? distanceKm,
            int activeAssignments,
            bool isAvailable,
            int completedAssignments,
            int failedAssignments)
        {
            var completed = Math.Max(
                0, completedAssignments);

            var failed = Math.Max(
                0, failedAssignments);

            // Smoothed completion rate.
            // New volunteers receive a neutral baseline.

            var completionRate =
                (completed + 1.0) /
                ((double)completed + failed + 2.0);

            var factors = new List<MatchFactor>
            {
                Factor(
                    "Pickup proximity",
                    40,
                    DistanceScore(distanceKm),
                    DistanceExplanation(distanceKm)
                ),

                Factor(
                    "Current workload",
                    30,
                    WorkloadScore(activeAssignments),
                    $"{activeAssignments} active assignments."
                ),

                Factor(
                    "Availability",
                    20,
                    isAvailable ? 1 : 0,
                    isAvailable
                        ? "Volunteer is available for pickup."
                        : "Volunteer is not currently available."
                ),

                Factor(
                    "Completion record",
                    10,
                    completionRate,
                    completed + (long)failed == 0
                        ? "New volunteer; neutral completion baseline."
                        : $"{completed} completed and {failed} failed assignments."
                )
            };

            return BuildResult(distanceKm, factors);
        }
    }
}
