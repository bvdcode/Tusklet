// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Tusklet.Server.Models.Requests;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record CreateTask(Guid OwnerId, CreateTaskInput Input) : IRequest<TaskItem?>;

    internal class CreateTaskHandler(TuskletDbContext db, ILogger<CreateTaskHandler> logger, TaskWorkspacePublisher publisher)
        : IRequestHandler<CreateTask, TaskItem?>
    {
        public async Task<TaskItem?> Handle(CreateTask request, CancellationToken ct)
        {
            try
            {
                return await CreateAsync(request, ct);
            }
            catch (DbUpdateException exception) when (request.Input.ListId is null && exception.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "PK_task_lists" })
            {
                logger.LogInformation("Reusing the task list created by a concurrent request");
                db.ChangeTracker.Clear();
                return await CreateAsync(request, ct);
            }
        }

        private async Task<TaskItem?> CreateAsync(CreateTask request, CancellationToken ct)
        {
            CreateTaskInput input = request.Input;
            IQueryable<TaskList> lists = db.ListsFor(request.OwnerId);
            TaskList? list = input.ListId is Guid listId
                ? await lists.SingleOrDefaultAsync(list => list.Id == listId, ct)
                : await lists.Where(list => list.OwnerId == request.OwnerId).OrderBy(list => list.Id != request.OwnerId)
                    .ThenBy(list => list.Position).ThenBy(list => list.Id).FirstOrDefaultAsync(ct);
            if (list is null)
            {
                if (input.ListId.HasValue)
                {
                    return null;
                }
                list = new TaskList(request.OwnerId) { OwnerId = request.OwnerId, Name = "Inbox" };
                db.TaskLists.Add(list);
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
            await publisher.PublishListsAsync([task.TaskListId], true, ct);
            return task;
        }
    }
}
