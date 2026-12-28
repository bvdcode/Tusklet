// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record ReadTaskLists(Guid OwnerId) : IRequest<List<TaskListSummaryDto>>;

    internal class ReadTaskListsHandler(TuskletDbContext db) : IRequestHandler<ReadTaskLists, List<TaskListSummaryDto>>
    {
        public Task<List<TaskListSummaryDto>> Handle(ReadTaskLists request, CancellationToken ct)
        {
            return db.ListsFor(request.OwnerId)
                .OrderBy(list => list.OwnerId != request.OwnerId).ThenBy(list => list.Position).ThenBy(list => list.Id)
                .Select(list => new TaskListSummaryDto
                {
                    Id = list.Id,
                    CreatedAt = list.CreatedAt,
                    UpdatedAt = list.UpdatedAt,
                    Name = list.Name,
                    Icon = list.Icon,
                    Color = list.Color,
                    IsMember = list.OwnerId != request.OwnerId,
                    IsShared = list.Members.Any(),
                    TaskCount = db.TaskItems.Count(task => task.TaskListId == list.Id),
                    OpenTaskCount = db.TaskItems.Count(task => task.TaskListId == list.Id
                        && task.CompletedAt == null && task.ArchivedAt == null),
                })
                .ToListAsync(ct);
        }
    }
}
