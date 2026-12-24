// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Handlers.Tasks;
using Tusklet.Server.Models;

namespace Tusklet.Server.Handlers.Auth
{
    internal record UpdateUserPreference(Guid UserId, string Key, string Value, bool OnlyIfMissing = false) : IRequest<PreferenceUpdateResult>;

    internal class UpdateUserPreferenceHandler(TuskletDbContext db) : IRequestHandler<UpdateUserPreference, PreferenceUpdateResult>
    {
        public Task<PreferenceUpdateResult> Handle(UpdateUserPreference request, CancellationToken ct)
        {
            if (!UserPreferences.IsValid(request.Key, request.Value))
            {
                return Task.FromResult(PreferenceUpdateResult.Invalid);
            }

            return new PreferenceWriteStrategy(db).ExecuteAsync(async cancellationToken =>
            {
                db.ChangeTracker.Clear();
                User? user = await db.Users.SingleOrDefaultAsync(user => user.Id == request.UserId, cancellationToken);
                if (user is null)
                {
                    return PreferenceUpdateResult.MissingUser;
                }

                string value = request.Value;
                if (request.Key == UserPreferences.DefaultTaskListId && value.Length > 0)
                {
                    Guid listId = Guid.Parse(value);
                    if (!await db.PersonalListsFor(request.UserId).AnyAsync(list => list.Id == listId, cancellationToken))
                    {
                        return PreferenceUpdateResult.Invalid;
                    }
                    value = listId.ToString();
                }

                if (UserPreferences.TryGetDueDateListId(request.Key, out Guid dueDateListId)
                    && !await db.ListsFor(request.UserId).AnyAsync(list => list.Id == dueDateListId, cancellationToken))
                {
                    return PreferenceUpdateResult.Invalid;
                }

                Dictionary<string, string> preferences = user.Preferences ?? [];
                if (preferences.TryGetValue(request.Key, out string? savedValue) && (request.OnlyIfMissing || savedValue == value))
                {
                    return PreferenceUpdateResult.Updated;
                }

                user.Preferences = new(preferences) { [request.Key] = value };
                await db.SaveChangesAsync(cancellationToken);
                return PreferenceUpdateResult.Updated;
            }, ct);
        }
    }
}
