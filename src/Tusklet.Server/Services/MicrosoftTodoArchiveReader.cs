// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using static Tusklet.Server.Services.MicrosoftTodoArchiveJson;
using Tusklet.Server.Models;

namespace Tusklet.Server.Services
{
    internal class MicrosoftTodoArchiveReader(
        Guid ownerId,
        Guid importId,
        Dictionary<string, ZipArchiveEntry> entries)
    {
        private readonly HashSet<Guid> identities = [];
        private readonly HashSet<string> filePaths = new(StringComparer.Ordinal);
        private readonly TaskImportBatch batch = new();

        public async Task<TaskImportBatch> ReadAsync(JsonElement root, CancellationToken ct)
        {
            foreach (JsonElement sourceList in ReadArray(root, "lists", required: true))
            {
                TaskList list = new(RegisterId("list", sourceList))
                {
                    OwnerId = ownerId,
                    Name = ReadString(sourceList, "displayName", 255),
                    Position = batch.Lists.Count,
                };
                batch.Lists.Add(list);
                if (IsFlagSet(sourceList, "isShared"))
                {
                    batch.SharedLists++;
                }

                int position = 0;
                foreach (JsonElement sourceTask in ReadArray(sourceList, "tasks", required: true))
                {
                    ct.ThrowIfCancellationRequested();
                    TaskItem task = ReadTask(sourceTask, list.Id, position++);
                    batch.Tasks.Add(task);
                    ReadSteps(sourceTask, task.Id);
                    ReadLinks(sourceTask, task.Id);
                    foreach (JsonElement file in ReadArray(sourceTask, "attachments"))
                    {
                        batch.Attachments.Add(await ReadAttachmentAsync(file, task.Id, ct));
                    }
                }
            }
            return batch;
        }

        private TaskItem ReadTask(JsonElement source, Guid listId, int position)
        {
            string status = ReadString(source, "status");
            TaskProgress? progress = status switch
            {
                "completed" or "notStarted" => null,
                "inProgress" => TaskProgress.InProgress,
                "waitingOnOthers" => TaskProgress.WaitingOnOthers,
                "deferred" => TaskProgress.Deferred,
                _ => throw new InvalidDataException("Unrecognized Microsoft To Do task status."),
            };
            TaskPriority priority = ReadString(source, "importance") switch
            {
                "low" => TaskPriority.Low,
                "normal" => TaskPriority.Normal,
                "high" => TaskPriority.High,
                _ => throw new InvalidDataException("Unrecognized Microsoft To Do task priority."),
            };
            string? note = null;
            JsonElement body = Property(source, "body");
            bool unsupportedNote = false;
            if (body.ValueKind == JsonValueKind.Object)
            {
                JsonElement bodyContent = Property(body, "content");
                string? content = bodyContent.ValueKind == JsonValueKind.String ? bodyContent.GetString() : null;
                if (!string.IsNullOrWhiteSpace(content))
                {
                    if (content.Contains('\0'))
                    {
                        throw new InvalidDataException("A task note contains an invalid character.");
                    }
                    unsupportedNote = ReadString(body, "contentType") != "text";
                    if (!unsupportedNote)
                    {
                        note = content;
                    }
                }
            }

            if (unsupportedNote || ReadArray(source, "categories").Any())
            {
                batch.UnsupportedTasks++;
            }

            JsonElement due = Property(source, "dueDateTime");
            (DateTime? startsAt, string? startTimeZone) = ReadOptionalZonedDateTime(source, "startDateTime");
            (DateTime? reminderAt, string? reminderTimeZone) = ReadOptionalZonedDateTime(source, "reminderDateTime");
            bool isReminderOn = IsFlagSet(source, "isReminderOn");
            TaskItem task = new(RegisterId("task", source))
            {
                TaskListId = listId,
                Title = ReadString(source, "title", 255),
                Note = note,
                Priority = priority,
                Position = position,
                DueDate = due.ValueKind == JsonValueKind.Object ? DateOnly.FromDateTime(ReadLocalDateTime(due)) : null,
                CompletedAt = status == "completed" ? ReadZonedDateTime(Property(source, "completedDateTime")).Time : null,
                Progress = progress,
                StartsAt = startsAt,
                StartTimeZone = startTimeZone,
                ReminderAt = reminderAt,
                ReminderTimeZone = reminderTimeZone,
                ReminderEnabled = isReminderOn || reminderAt.HasValue ? isReminderOn : null,
                Recurrence = ReadRecurrence(source),
            };
            batch.CreationTimes.Add(task.Id, ReadTimestamp(source, "createdDateTime"));
            return task;
        }

        private JsonElement? ReadRecurrence(JsonElement source)
        {
            JsonElement recurrence = Property(source, "recurrence");
            if (recurrence.ValueKind is JsonValueKind.Undefined or JsonValueKind.Null)
            {
                return null;
            }
            JsonElement pattern = Property(recurrence, "pattern");
            JsonElement range = Property(recurrence, "range");
            string rangeType = ReadString(range, "type");
            if (ReadString(pattern, "type") is not ("daily" or "weekly" or "absoluteMonthly" or "relativeMonthly"
                    or "absoluteYearly" or "relativeYearly")
                || ReadInt(pattern, "interval") < 1
                || rangeType is not ("noEnd" or "endDate" or "numbered")
                || !IsCalendarDate(ReadString(range, "startDate"))
                || (rangeType == "endDate" && !IsCalendarDate(ReadString(range, "endDate")))
                || (rangeType == "numbered" && ReadInt(range, "numberOfOccurrences") < 1))
            {
                throw new InvalidDataException("A task contains an invalid recurrence rule.");
            }
            foreach (JsonElement day in ReadArray(pattern, "daysOfWeek"))
            {
                if (day.ValueKind != JsonValueKind.String || day.GetString() is not ("sunday" or "monday" or "tuesday"
                    or "wednesday" or "thursday" or "friday" or "saturday"))
                {
                    throw new InvalidDataException("A task contains an invalid recurrence weekday.");
                }
            }
            return recurrence.Clone();
        }

        private void ReadLinks(JsonElement source, Guid taskId)
        {
            foreach (JsonElement link in ReadArray(source, "linkedResources"))
            {
                batch.Links.Add(new TaskLink(RegisterId("link", link))
                {
                    TaskItemId = taskId,
                    Url = ReadString(link, "webUrl", 8192),
                    DisplayName = ReadOptionalString(link, "displayName", 255),
                    ApplicationName = ReadOptionalString(link, "applicationName", 255),
                    ExternalId = ReadOptionalString(link, "externalId", 512),
                });
            }
        }

        private void ReadSteps(JsonElement source, Guid taskId)
        {
            int position = 0;
            foreach (JsonElement item in ReadArray(source, "checklistItems"))
            {
                TaskStep step = new(RegisterId("step", item))
                {
                    TaskItemId = taskId,
                    Title = ReadString(item, "displayName", 255),
                    Position = position++,
                    CompletedAt = IsFlagSet(item, "isChecked") ? ReadTimestamp(item, "checkedDateTime") : null,
                };
                batch.CreationTimes.Add(step.Id, ReadTimestamp(item, "createdDateTime"));
                batch.Steps.Add(step);
            }
        }

        private async Task<TaskAttachment> ReadAttachmentAsync(JsonElement file, Guid taskId, CancellationToken ct)
        {
            JsonElement exportedFile = Property(file, "exportedFile");
            string path = ReadString(exportedFile, "path", 1024);
            if (!path.StartsWith("attachments/", StringComparison.Ordinal) || !filePaths.Add(path)
                || !entries.TryGetValue(path, out ZipArchiveEntry? entry) || entry.Name.Length == 0
                || entry.Length != ReadInt(exportedFile, "bytes"))
            {
                throw new InvalidDataException("An attachment does not match the archive.");
            }

            byte[] content = await ReadEntryAsync(entry, ct);
            string hash = Convert.ToHexString(SHA256.HashData(content));
            if (!hash.Equals(ReadString(exportedFile, "sha256", 64), StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidDataException("An attachment checksum does not match.");
            }

            return new TaskAttachment(RegisterId("attachment", file))
            {
                TaskItemId = taskId,
                FileName = ReadString(file, "name", 255),
                ContentType = ReadString(file, "contentType", 255),
                Content = content,
            };
        }

        internal static async Task<byte[]> ReadEntryAsync(ZipArchiveEntry entry, CancellationToken ct)
        {
            await using Stream data = await entry.OpenAsync(ct);
            byte[] content = new byte[entry.Length];
            await data.ReadExactlyAsync(content, ct);
            if (await data.ReadAsync(new byte[1], ct) != 0)
            {
                throw new InvalidDataException("An archive entry has an unexpected length.");
            }
            return content;
        }

        private Guid RegisterId(string type, JsonElement row)
        {
            Guid id = CreateId(importId.ToString("N"), type, ReadString(row, "id", 512));
            if (!identities.Add(id))
            {
                throw new InvalidDataException("The backup contains duplicate source identities.");
            }
            return id;
        }

        private (DateTime? Time, string? Zone) ReadOptionalZonedDateTime(JsonElement source, string name)
        {
            JsonElement value = Property(source, name);
            if (value.ValueKind is JsonValueKind.Undefined or JsonValueKind.Null)
            {
                return (null, null);
            }
            (DateTime time, string zone) = ReadZonedDateTime(value);
            return (time, zone);
        }

    }
}
