// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.EntityFrameworkCore;
using System.Collections.Concurrent;
using Tusklet.Server.Handlers.Notifications;

namespace Tusklet.Server.Notifications
{
    internal class PushDelivery(TuskletDbContext db, PushKeyStore keys, WebPushSender sender, IMediator mediator)
    {
        public Task<int> SendAsync(Guid userId, DateTime occurredAt, DateTime expiresAt, string topic, string payload,
            CancellationToken ct) => SendAsync(new Dictionary<Guid, string> { [userId] = payload }, occurredAt, expiresAt, topic, ct);

        public async Task<int> SendToUsersAsync(IQueryable<Guid> audience, string preferenceKey,
            Func<string, string> createPayload, DateTime occurredAt, DateTime expiresAt, string topic, CancellationToken ct,
            (Guid UserId, Guid SubscriptionId)? source = null)
        {
            var recipients = await db.Users.Where(user => audience.Contains(user.Id))
                .Select(user => new { user.Id, user.Preferences }).ToListAsync(ct);
            Dictionary<Guid, string> payloads = recipients.Where(user => user.Preferences?.GetValueOrDefault(preferenceKey) != "off")
                .ToDictionary(user => user.Id, user => createPayload(user.Preferences?.GetValueOrDefault("language") ?? "auto"));
            return await SendAsync(payloads, occurredAt, expiresAt, topic, ct, source);
        }

        private async Task<int> SendAsync(IReadOnlyDictionary<Guid, string> payloads, DateTime occurredAt, DateTime expiresAt,
            string topic, CancellationToken ct, (Guid UserId, Guid SubscriptionId)? source = null)
        {
            if (payloads.Count == 0)
            {
                return 0;
            }
            Guid[] userIds = [.. payloads.Keys];
            IQueryable<PushSubscription> subscriptions = db.PushSubscriptions.AsNoTracking()
                .Where(device => userIds.Contains(device.UserId) && device.CreatedAt <= occurredAt);
            if (source is { } origin)
            {
                subscriptions = subscriptions.Where(device => device.UserId != origin.UserId || device.Id != origin.SubscriptionId);
            }
            List<PushSubscription> targets = await subscriptions.ToListAsync(ct);
            if (targets.Count == 0)
            {
                return 0;
            }
            PushSigningKey key = await keys.GetAsync(ct);
            string privateKey = keys.ReadPrivateKey(key);
            ConcurrentBag<(Guid DeviceId, Guid UserId)> retired = [];
            int accepted = 0;
            await Parallel.ForEachAsync(targets, new ParallelOptions { MaxDegreeOfParallelism = 4, CancellationToken = ct },
                async (target, token) =>
                {
                    PushSendResult result = await sender.SendAsync(target, payloads[target.UserId], topic, expiresAt, key.PublicKey, privateKey, token);
                    if (result == PushSendResult.SubscriptionExpired)
                    {
                        retired.Add((target.Id, target.UserId));
                    }
                    if (result == PushSendResult.Accepted)
                    {
                        Interlocked.Increment(ref accepted);
                    }
                });
            foreach ((Guid deviceId, Guid userId) in retired)
            {
                await mediator.Send(new RemovePushDevice(deviceId, userId), ct);
            }
            return accepted;
        }
    }
}
