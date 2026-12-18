// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal static class ListAccessChanges
    {
        public static async Task SaveListAccessChangesAsync(this TuskletDbContext db, ILogger logger, CancellationToken ct)
        {
            while (true)
            {
                try
                {
                    await db.SaveChangesAsync(ct);
                    return;
                }
                catch (DbUpdateConcurrencyException ex) when (ex.Entries.Count > 0 && ex.Entries.All(entry =>
                    entry.State == EntityState.Deleted && entry.Entity is TaskListInvitation or TaskListMember or TaskMemberReminder))
                {
                    logger.LogDebug("A concurrent request already removed a list invitation or membership");
                    foreach (EntityEntry entry in ex.Entries)
                    {
                        entry.State = EntityState.Detached;
                    }
                }
            }
        }
    }
}
