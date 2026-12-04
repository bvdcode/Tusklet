// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;

namespace Tusklet.Server.Handlers.Tasks
{
    internal static class TaskListAccess
    {
        public static async Task<TaskList> GetOrCreateDefaultListAsync(this TuskletDbContext db, Guid ownerId, CancellationToken ct)
        {
            TaskList? list = await db.TaskLists.SingleOrDefaultAsync(item => item.Id == ownerId && item.OwnerId == ownerId, ct);
            if (list is null)
            {
                list = new TaskList(ownerId) { OwnerId = ownerId, Name = "Inbox" };
                db.TaskLists.Add(list);
            }
            return list;
        }

        public static IQueryable<TaskList> ListsFor(this TuskletDbContext db, Guid userId) =>
            db.TaskLists.Where(list => list.OwnerId == userId || list.Members.Any(member => member.UserId == userId));

        public static IQueryable<Guid> ListAudience(this TuskletDbContext db, Guid[] listIds) =>
            db.TaskLists.Where(list => listIds.Contains(list.Id)).Select(list => list.OwnerId)
                .Union(db.TaskListMembers.Where(member => listIds.Contains(member.TaskListId)).Select(member => member.UserId));

        public static IQueryable<TaskItem> TasksFor(this TuskletDbContext db, Guid userId)
        {
            IQueryable<Guid> lists = db.ListsFor(userId).Select(list => list.Id);
            return db.TaskItems.Where(item => lists.Contains(item.TaskListId));
        }

        public static IQueryable<TaskStep> StepsFor(this TuskletDbContext db, Guid userId)
        {
            IQueryable<Guid> lists = db.ListsFor(userId).Select(list => list.Id);
            return db.TaskSteps.Where(step => lists.Contains(step.TaskItem.TaskListId));
        }
    }
}
