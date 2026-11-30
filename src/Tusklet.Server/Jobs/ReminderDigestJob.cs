// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Quartz.Attributes;
using Quartz;
using Tusklet.Server.Handlers.Notifications;

namespace Tusklet.Server.Jobs
{
    [JobTrigger(minutes: 5)]
    public class ReminderDigestJob(IMediator mediator) : IJob
    {
        public async Task Execute(IJobExecutionContext context)
        {
            await mediator.Send(new SendReminderDigests(), context.CancellationToken);
        }
    }
}
