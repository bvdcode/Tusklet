// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Npgsql;
using Npgsql.EntityFrameworkCore.PostgreSQL;

namespace Tusklet.Server.Handlers.Tasks
{
    internal class DefaultListWriteStrategy(TuskletDbContext db) : NpgsqlRetryingExecutionStrategy(db)
    {
        protected override bool ShouldRetryOn(Exception? exception) =>
            exception is DbUpdateException
            {
                InnerException: PostgresException
                {
                    SqlState: PostgresErrorCodes.UniqueViolation,
                    ConstraintName: "PK_task_lists"
                }
            } || base.ShouldRetryOn(exception);
    }
}
