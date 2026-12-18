// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record RenameTaskStep(Guid OwnerId, Guid TaskId, Guid StepId, string Title) : IRequest<bool>;

    internal class RenameTaskStepHandler(TuskletDbContext db, TaskWorkspacePublisher publisher) : IRequestHandler<RenameTaskStep, bool>
    {
        public async Task<bool> Handle(RenameTaskStep request, CancellationToken ct)
        {
            TaskStep? step = await db.StepsFor(request.OwnerId).Include(item => item.TaskItem).SingleOrDefaultAsync(item => item.Id == request.StepId
                && item.TaskItemId == request.TaskId, ct);
            if (step is null)
            {
                return false;
            }

            string title = request.Title.Trim();
            if (step.Title != title)
            {
                step.Title = title;
                await db.SaveChangesAsync(ct);
                await publisher.PublishListsAsync([step.TaskItem.TaskListId], false, ct, request.TaskId);
            }
            return true;
        }
    }
}
