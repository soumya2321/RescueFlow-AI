using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace RescueFlow.API.Services
{
    public sealed class AssignmentOtpService
    {
        public const int OtpLength = 4;

        public const int MaxAttempts = 3;

        public const int MaxGenerations = 3;

        public static readonly TimeSpan Validity =
            TimeSpan.FromMinutes(10);

        private readonly byte[] _key;

        public AssignmentOtpService(IConfiguration configuration)
        {
            var secret = configuration["Otp:Key"]
                ?? configuration["Jwt:Key"];

            if (string.IsNullOrWhiteSpace(secret) ||
                Encoding.UTF8.GetByteCount(secret) < 32)
            {
                throw new InvalidOperationException(
                    "A secure OTP signing key is required.");
            }

            // Derive a purpose-specific key.
            _key = HMACSHA256.HashData(
                Encoding.UTF8.GetBytes(secret),
                Encoding.UTF8.GetBytes(
                    "RescueFlow.AssignmentOtp.v1"));
        }

        public string Generate()
        {
            return RandomNumberGenerator
                .GetInt32(1000, 10000)
                .ToString("D4", CultureInfo.InvariantCulture);
        }

        public bool IsValidFormat(string? otp)
        {
            return otp is not null &&
                   otp.Length == OtpLength &&
                   otp.All(c => c >= '0' && c <= '9');
        }

        public string Hash(
            int assignmentId,
            string purpose,
            int generation,
            string otp)
        {
            var message = FormattableString.Invariant(
                $"{assignmentId}:{purpose}:{generation}:{otp}");

            var hash = HMACSHA256.HashData(
                _key,
                Encoding.UTF8.GetBytes(message));

            return Convert.ToHexString(hash);
        }

        public bool Verify(
            int assignmentId,
            string purpose,
            int generation,
            string? otp,
            string? storedHash)
        {
            if (!IsValidFormat(otp) ||
                string.IsNullOrWhiteSpace(storedHash))
            {
                return false;
            }

            try
            {
                var expected = Convert.FromHexString(storedHash);

                var actual = Convert.FromHexString(
                    Hash(
                        assignmentId,
                        purpose,
                        generation,
                        otp!));

                return CryptographicOperations.FixedTimeEquals(
                    expected,
                    actual);
            }
            catch (FormatException)
            {
                return false;
            }
        }
    }
}
