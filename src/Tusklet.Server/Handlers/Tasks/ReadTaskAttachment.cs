// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record ReadTaskAttachment(Guid UserId, Guid TaskId, Guid AttachmentId) : IRequest<TaskAttachment?>;

    internal class ReadTaskAttachmentHandler(TuskletDbContext db) : IRequestHandler<ReadTaskAttachment, TaskAttachment?>
    {
        public Task<TaskAttachment?> Handle(ReadTaskAttachment request, CancellationToken ct)
        {
            IQueryable<TaskItem> accessible = db.TasksFor(request.UserId);
            return db.TaskAttachments.AsNoTracking().SingleOrDefaultAsync(file => file.Id == request.AttachmentId
                && file.TaskItemId == request.TaskId && accessible.Any(task => task.Id == file.TaskItemId), ct);
        }
    }
}
