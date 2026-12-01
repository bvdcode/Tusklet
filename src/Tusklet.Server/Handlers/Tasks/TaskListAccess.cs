// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Handlers.Tasks
{
    internal static class TaskListAccess
    {
        public static IQueryable<TaskList> ListsFor(this TuskletDbContext db, Guid userId) =>
            db.TaskLists.Where(list => list.OwnerId == userId || list.Members.Any(member => member.UserId == userId));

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
