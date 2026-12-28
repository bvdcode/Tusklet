// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models.Dto;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record CreateTaskList(Guid OwnerId, string Name) : IRequest<TaskListSummaryDto>;

    internal class CreateTaskListHandler(TuskletDbContext db, TaskWorkspacePublisher publisher)
        : IRequestHandler<CreateTaskList, TaskListSummaryDto>
    {
        public async Task<TaskListSummaryDto> Handle(CreateTaskList request, CancellationToken ct)
        {
            int? position = await db.TaskLists.Where(list => list.OwnerId == request.OwnerId)
                .MaxAsync(list => (int?)list.Position, ct);
            TaskList list = new() { OwnerId = request.OwnerId, Name = request.Name.Trim(), Position = (position ?? -1) + 1 };
            db.TaskLists.Add(list);
            await db.SaveChangesAsync(ct);
            await publisher.PublishAsync(request.OwnerId, listsChanged: true);
            return new TaskListSummaryDto
            {
                Id = list.Id,
                CreatedAt = list.CreatedAt,
                UpdatedAt = list.UpdatedAt,
                Name = list.Name,
                TaskCount = 0,
            };
        }
    }
}
