using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RescueFlow.API.Models;

[Table("Users")]
public class User
{
    [Key]
    public int UserId { get; set; }

    [Required]
    [MaxLength(100)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [MaxLength(255)]
    public string Email { get; set; } = string.Empty;

    [Required]
    [MaxLength(500)]
    public string PasswordHash { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string Role { get; set; } = "Donor";

    [MaxLength(20)]
    public string? Phone { get; set; }

    public bool IsActive { get; set; } = true;

    [Range(-90.0, 90.0)]
    [System.Text.Json.Serialization.JsonIgnore]
    public double? VolunteerLatitude { get; set; }

    [Range(-180.0, 180.0)]
    [System.Text.Json.Serialization.JsonIgnore]
    public double? VolunteerLongitude { get; set; }

    public bool IsAvailableForPickup { get; set; } = false;

    [System.Text.Json.Serialization.JsonIgnore]
    public DateTime? VolunteerLocationUpdatedAt { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
