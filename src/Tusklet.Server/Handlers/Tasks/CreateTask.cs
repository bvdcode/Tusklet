// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql.EntityFrameworkCore.PostgreSQL;
using System.Data;
using Tusklet.Server.Handlers.Notifications;
using Tusklet.Server.Models.Requests;
using Tusklet.Server.Notifications;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record CreateTask(Guid OwnerId, CreateTaskInput Input) : IRequest<TaskItem?>;

    internal class CreateTaskHandler(TuskletDbContext db, TaskWorkspacePublisher publisher,
        PushNotifications notifications)
        : IRequestHandler<CreateTask, TaskItem?>
    {
        public async Task<TaskItem?> Handle(CreateTask request, CancellationToken ct)
        {
            TaskItem? task = request.Input.ListId.HasValue
                ? await CreateAsync(request, ct)
                : await new NpgsqlRetryingExecutionStrategy(db).ExecuteAsync(token => CreateInDefaultListAsync(request, token), ct);
            if (task is null)
            {
                return null;
            }

            Guid[] audience = await publisher.AudienceAsync([task.TaskListId], ct);
            if (audience.Length > 1)
            {
                await notifications.SendAsync(new SendTaskCreationPush(task.Id, task.TaskListId, request.OwnerId, task.CreatedAt, audience), ct);
            }
            await publisher.PublishAsync(audience, true);
            return task;
        }

        private async Task<TaskItem?> CreateInDefaultListAsync(CreateTask request, CancellationToken ct)
        {
            db.ChangeTracker.Clear();
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            TaskItem? task = await CreateAsync(request, ct);
            await transaction.CommitAsync(ct);
            return task;
        }

        private async Task<TaskItem?> CreateAsync(CreateTask request, CancellationToken ct)
        {
            CreateTaskInput input = request.Input;
            TaskList? list = await db.ResolveNewTaskListAsync(request.OwnerId, input.ListId, ct);
            if (list is null)
            {
                return null;
            }

            int? lastPosition = await db.TaskItems.Where(task => task.TaskListId == list.Id)
                .Select(task => (int?)task.Position).MaxAsync(ct);
            string? note = input.Note?.Trim();
            TaskItem task = new()
            {
                TaskList = list,
                Title = input.Title.Trim(),
                Note = string.IsNullOrEmpty(note) ? null : note,
                DueDate = input.DueDate,
                Priority = input.IsImportant ? TaskPriority.High : TaskPriority.Normal,
                Position = (lastPosition ?? -1) + 1,
            };
            db.TaskItems.Add(task);
            await db.SaveChangesAsync(ct);
            return task;
        }
    }
}
