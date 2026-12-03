
using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RescueFlow.API.Models
{
    [Table("VolunteerAssignments")]
    public class VolunteerAssignment
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int AssignmentId { get; set; }

        [Required]
        public int DonationId { get; set; }

        [Required]
        public int VolunteerId { get; set; }

        [Required]
        public int AssignedByNgoId { get; set; }

        [Required]
        public DateTime AssignedAt { get; set; } = DateTime.UtcNow;

        [Required]
        [MaxLength(20)]
        public string Status { get; set; } = "Assigned";

        // Pickup OTP

        [System.Text.Json.Serialization.JsonIgnore]
        [MaxLength(128)]
        public string? PickupOtpHash { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public DateTime? PickupOtpExpiresAt { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public int PickupOtpAttempts { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public int PickupOtpGenerationCount { get; set; }

        public DateTime? PickupVerifiedAt { get; set; }

        // Delivery OTP

        [System.Text.Json.Serialization.JsonIgnore]
        [MaxLength(128)]
        public string? DeliveryOtpHash { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public DateTime? DeliveryOtpExpiresAt { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public int DeliveryOtpAttempts { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public int DeliveryOtpGenerationCount { get; set; }

        public DateTime? DeliveryVerifiedAt { get; set; }

        // Protect OTP operations against concurrent updates.

        [ConcurrencyCheck]
        [System.Text.Json.Serialization.JsonIgnore]
        public Guid OtpVersion { get; set; } = Guid.NewGuid();
    }
}
