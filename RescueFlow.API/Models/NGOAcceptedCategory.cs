using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RescueFlow.API.Models;

[Table("NGOAcceptedCategories", Schema = "dbo")]
public sealed class NGOAcceptedCategory
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int NGOAcceptedCategoryId { get; set; }

    public int NGOProfileId { get; set; }

    [Required]
    [MaxLength(50)]
    public string FoodCategory { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;
}