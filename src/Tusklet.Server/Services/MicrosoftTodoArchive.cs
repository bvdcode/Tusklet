// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.IO.Compression;
using System.Text.Json;
using Tusklet.Server.Models;
using static Tusklet.Server.Services.MicrosoftTodoArchiveJson;

namespace Tusklet.Server.Services
{
    internal static class MicrosoftTodoArchive
    {
        public const int MaxUploadBytes = 25 * 1024 * 1024;
        private const int MaxExpandedBytes = 64 * 1024 * 1024;
        private const int MaxJsonBytes = 16 * 1024 * 1024;
        private const int MaxEntries = 10000;
        private const string Format = "microsoft-todo-export";

        public static async Task<TaskImportBatch> ReadAsync(Stream stream, Guid ownerId, CancellationToken ct)
        {
            using ZipArchive zip = new(stream, ZipArchiveMode.Read, leaveOpen: true);
            ValidateArchiveLimits(zip);
            Dictionary<string, ZipArchiveEntry> entries = ReadEntries(zip);
            if (!entries.TryGetValue("tasks.json", out ZipArchiveEntry? tasksFile) || tasksFile.Length > MaxJsonBytes)
            {
                throw new InvalidDataException("The archive must contain a supported tasks.json file.");
            }

            using JsonDocument document = JsonDocument.Parse(await MicrosoftTodoArchiveReader.ReadEntryAsync(tasksFile, ct));
            JsonElement root = document.RootElement;
            if (ReadString(root, "format") != Format
                || ReadInt(root, "formatVersion") != 1)
            {
                throw new InvalidDataException("The backup format is not supported.");
            }

            string account = ReadString(Property(root, "source"), "accountId", 512);
            Guid importId = CreateId(Format, ownerId.ToString("N"), account);
            MicrosoftTodoArchiveReader reader = new(ownerId, importId, entries);
            return await reader.ReadAsync(root, ct);
        }

        private static void ValidateArchiveLimits(ZipArchive zip)
        {
            if (zip.Entries.Count > MaxEntries || zip.Entries.Any(entry => entry.Length > MaxExpandedBytes)
                || zip.Entries.Sum(entry => entry.Length) > MaxExpandedBytes)
            {
                throw new InvalidDataException("The archive exceeds import limits.");
            }
        }

        private static Dictionary<string, ZipArchiveEntry> ReadEntries(ZipArchive zip)
        {
            Dictionary<string, ZipArchiveEntry> entries = new(StringComparer.Ordinal);
            foreach (ZipArchiveEntry entry in zip.Entries)
            {
                if (!entries.TryAdd(entry.FullName, entry))
                {
                    throw new InvalidDataException("The archive contains duplicate paths.");
                }
            }
            return entries;
        }

    }
}
