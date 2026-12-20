// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models;

namespace Tusklet.Server.Handlers.Tasks
{
    internal static class TaskListAccess
    {
        public static IQueryable<TaskList> PersonalListsFor(this TuskletDbContext db, Guid ownerId) =>
            db.TaskLists.Where(list => list.OwnerId == ownerId && !list.Members.Any());

        public static async Task<TaskList?> ResolveNewTaskListAsync(this TuskletDbContext db, Guid ownerId, Guid? listId, CancellationToken ct)
        {
            if (listId is Guid destination)
            {
                return await db.ListsFor(ownerId).SingleOrDefaultAsync(list => list.Id == destination, ct);
            }

            TaskList? personal = await db.PersonalListsFor(ownerId)
                .OrderByDescending(list => list.Owner.Preferences != null && list.Owner.Preferences[UserPreferences.DefaultTaskListId] == list.Id.ToString())
                .ThenBy(list => list.Position).ThenBy(list => list.Id)
                .FirstOrDefaultAsync(ct);
            return personal ?? new TaskList { OwnerId = ownerId, Name = "Inbox" };
        }

        public static IQueryable<TaskList> ListsFor(this TuskletDbContext db, Guid userId) =>
            db.TaskLists.Where(list => list.OwnerId == userId || list.Members.Any(member => member.UserId == userId));

        public static async Task MoveRemindersAsync(this TuskletDbContext db, IQueryable<TaskItem> tasks, Guid destinationId, CancellationToken ct)
        {
            var reminders = await db.TaskMemberReminders
                .Where(item => tasks.Any(task => task.Id == item.TaskItemId))
                .Select(item => new { Reminder = item, item.Member.UserId })
                .ToListAsync(ct);
            if (reminders.Count == 0)
            {
                return;
            }

            Dictionary<Guid, Guid> members = await db.TaskListMembers.Where(member => member.TaskListId == destinationId)
                .ToDictionaryAsync(member => member.UserId, member => member.Id, ct);
            foreach (var item in reminders)
            {
                if (members.TryGetValue(item.UserId, out Guid memberId))
                {
                    item.Reminder.MemberId = memberId;
                }
                else
                {
                    db.TaskMemberReminders.Remove(item.Reminder);
                }
            }
        }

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
