// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Quartz.Attributes;
using Quartz;
using Tusklet.Server.Handlers.Notifications;

namespace Tusklet.Server.Jobs
{
    [JobTrigger(seconds: 30)]
    [PersistJobDataAfterExecution]
    public class TaskReminderJob(IMediator mediator) : IJob
    {
        private const string RetryAfterKey = "ReminderRetryAfter";
        private const string CursorKey = "ReminderCursor";

        public async Task Execute(IJobExecutionContext context)
        {
            JobDataMap data = context.JobDetail.JobDataMap;
            if (!data.TryGetValue(RetryAfterKey, out object? value) || value is not Dictionary<(Guid Id, bool IsMember), DateTime> retryAfter)
            {
                retryAfter = [];
                data[RetryAfterKey] = retryAfter;
            }
            (DateTime At, Guid TaskId, Guid UserId)? after = data.TryGetValue(CursorKey, out object? cursor)
                && cursor is ValueTuple<DateTime, Guid, Guid> previous ? previous : null;
            if (await mediator.Send(new SendTaskReminders(retryAfter, after), context.CancellationToken) is { } next)
            {
                data[CursorKey] = next;
            }
            else
            {
                data.Remove(CursorKey);
            }
        }
    }
}
