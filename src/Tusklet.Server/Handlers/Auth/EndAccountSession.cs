// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Tusklet.Server.Handlers.Auth
{
    internal record EndAccountSession(Guid UserId, Guid Id) : IRequest<bool>;

    internal class EndAccountSessionHandler(TuskletDbContext db) : IRequestHandler<EndAccountSession, bool>
    {
        public async Task<bool> Handle(EndAccountSession request, CancellationToken ct)
        {
            AccountSession? session = await db.AccountSessions.SingleOrDefaultAsync(item =>
                item.UserId == request.UserId && item.Id == request.Id, ct);
            if (session is null)
            {
                return false;
            }
            session.End(DateTime.UtcNow);
            await db.SaveChangesAsync(ct);
            return true;
        }
    }
}
