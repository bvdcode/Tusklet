// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;

namespace Tusklet.Server.Services
{
    internal static class MicrosoftTodoArchiveJson
    {
        internal static Guid CreateId(params string[] parts)
        {
            byte[] hash = SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(parts));
            hash[6] = (byte)((hash[6] & 0x0F) | 0x80);
            hash[8] = (byte)((hash[8] & 0x3F) | 0x80);
            return new Guid(hash.AsSpan(0, 16), bigEndian: true);
        }

        internal static JsonElement Property(JsonElement value, string name) =>
            value.ValueKind == JsonValueKind.Object && value.TryGetProperty(name, out JsonElement property) ? property : default;

        internal static string ReadString(JsonElement value, string name, int maxLength = 255)
        {
            JsonElement property = Property(value, name);
            string? text = property.ValueKind == JsonValueKind.String ? property.GetString() : null;
            return !string.IsNullOrWhiteSpace(text) && text.Length <= maxLength && !text.Contains('\0')
                ? text : throw new InvalidDataException("The backup contains an invalid text field.");
        }

        internal static IEnumerable<JsonElement> ReadArray(JsonElement value, string name, bool required = false)
        {
            JsonElement property = Property(value, name);
            return property.ValueKind switch
            {
                JsonValueKind.Array => property.EnumerateArray(),
                JsonValueKind.Undefined or JsonValueKind.Null when !required => [],
                _ => throw new InvalidDataException("The backup contains an invalid collection."),
            };
        }

        internal static int ReadInt(JsonElement value, string name)
        {
            JsonElement property = Property(value, name);
            return property.ValueKind == JsonValueKind.Number && property.TryGetInt32(out int result)
                ? result : throw new InvalidDataException("The backup contains an invalid number.");
        }

        internal static DateTime ReadTimestamp(JsonElement value, string name)
        {
            JsonElement property = Property(value, name);
            if (property.ValueKind != JsonValueKind.String || !property.TryGetDateTimeOffset(out DateTimeOffset dateTime))
            {
                throw new InvalidDataException("The backup contains an invalid timestamp.");
            }
            return dateTime.UtcDateTime;
        }

        internal static bool IsFlagSet(JsonElement value, string name) => Property(value, name).ValueKind == JsonValueKind.True;

        internal static (DateTime Time, string Zone) ReadZonedDateTime(JsonElement value)
        {
            DateTime local = ReadLocalDateTime(value);
            string zoneId = ReadString(value, "timeZone");
            if (!TimeZoneInfo.TryFindSystemTimeZoneById(zoneId, out TimeZoneInfo? zone)
                || zone.IsInvalidTime(local))
            {
                throw new InvalidDataException("A task contains an invalid time zone.");
            }
            return (TimeZoneInfo.ConvertTimeToUtc(local, zone), zoneId);
        }

        internal static DateTime ReadLocalDateTime(JsonElement value)
        {
            if (!DateTime.TryParseExact(ReadString(value, "dateTime"), "yyyy-MM-dd'T'HH:mm:ss.FFFFFFF",
                CultureInfo.InvariantCulture, DateTimeStyles.None, out DateTime dateTime))
            {
                throw new InvalidDataException("A task contains an invalid date.");
            }
            return dateTime;
        }

        internal static bool IsCalendarDate(string value) =>
            DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

        internal static string? ReadOptionalString(JsonElement value, string name, int maxLength)
        {
            JsonElement property = Property(value, name);
            if (property.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            {
                return null;
            }
            string? text = property.ValueKind == JsonValueKind.String ? property.GetString() : null;
            return text is not null && text.Length <= maxLength && !text.Contains('\0')
                ? text : throw new InvalidDataException("The backup contains an invalid text field.");
        }
    }
}
