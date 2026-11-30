// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;

namespace Tusklet.Server.Models.Requests
{
    public record TaskReminderInput(DateTimeOffset? At, string? TimeZone) : IValidatableObject
    {
        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (At is not DateTimeOffset at)
            {
                yield break;
            }
            if (at <= DateTimeOffset.UtcNow || at.Year >= 9999)
            {
                yield return new ValidationResult("Choose a future reminder time.", [nameof(At)]);
            }
            if (TimeZone is null || !UserPreferences.IsValid("timeZone", TimeZone))
            {
                yield return new ValidationResult("Choose a valid time zone.", [nameof(TimeZone)]);
            }
        }
    }
}
