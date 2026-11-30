// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Collections.Concurrent;
using System.Text.Json;
using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Notifications;

namespace Tusklet.Server.Handlers.Notifications
{
    internal record SendSignInPush(Guid UserId, DateTime OccurredAt, string Language) : IRequest<int>;

    internal class SendSignInPushHandler(TuskletDbContext db, PushKeyStore keys, WebPushSender sender, IMediator mediator)
        : IRequestHandler<SendSignInPush, int>
    {
        private static readonly TimeSpan Lifetime = TimeSpan.FromDays(1);

        public async Task<int> Handle(SendSignInPush request, CancellationToken ct)
        {
            List<PushSubscription> targets = await db.PushSubscriptions.AsNoTracking()
                .Where(device => device.UserId == request.UserId && device.CreatedAt <= request.OccurredAt).ToListAsync(ct);
            if (targets.Count == 0)
            {
                return 0;
            }
            PushSigningKey key = await keys.GetAsync(ct);
            string privateKey = keys.ReadPrivateKey(key);
            DateTime expiresAt = request.OccurredAt + Lifetime;
            string payload = JsonSerializer.Serialize(new
            {
                type = "signIn", language = request.Language, occurredAt = request.OccurredAt,
            });
            ConcurrentBag<Guid> retired = [];
            await Parallel.ForEachAsync(targets, new ParallelOptions { MaxDegreeOfParallelism = 4, CancellationToken = ct },
                async (target, token) =>
                {
                    PushSendResult result = await sender.SendAsync(target, payload, expiresAt, key.PublicKey, privateKey, token);
                    if (result == PushSendResult.SubscriptionExpired)
                    {
                        retired.Add(target.Id);
                    }
                });
            foreach (Guid id in retired)
            {
                await mediator.Send(new RemovePushDevice(id, request.UserId), ct);
            }
            return targets.Count;
        }
    }
}
