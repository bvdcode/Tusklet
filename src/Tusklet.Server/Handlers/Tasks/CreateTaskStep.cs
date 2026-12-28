// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models.Dto;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record CreateTaskStep(Guid OwnerId, Guid TaskId, string Title) : IRequest<TaskStepDto?>;

    internal class CreateTaskStepHandler(TuskletDbContext db, TaskWorkspacePublisher publisher) : IRequestHandler<CreateTaskStep, TaskStepDto?>
    {
        public async Task<TaskStepDto?> Handle(CreateTaskStep request, CancellationToken ct)
        {
            var task = await db.TasksFor(request.OwnerId).Where(item => item.Id == request.TaskId)
                .Select(item => new
                {
                    item.Id,
                    item.TaskListId,
                    LastPosition = db.TaskSteps.Where(step => step.TaskItemId == item.Id).Max(step => (int?)step.Position),
                }).SingleOrDefaultAsync(ct);
            if (task is null)
            {
                return null;
            }

            TaskStep step = new()
            {
                TaskItemId = task.Id,
                Title = request.Title.Trim(),
                Position = (task.LastPosition ?? -1) + 1,
            };
            db.TaskSteps.Add(step);
            await db.SaveChangesAsync(ct);
            await publisher.PublishListsAsync([task.TaskListId], false, ct, request.TaskId);
            return new TaskStepDto
            {
                Id = step.Id,
                CreatedAt = step.CreatedAt,
                UpdatedAt = step.UpdatedAt,
                Title = step.Title,
                IsCompleted = false,
            };
        }
    }
}
