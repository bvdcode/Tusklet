// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Tusklet.Server.Auth;
using Tusklet.Server.Models.Requests;

namespace Tusklet.Server.Handlers.Auth
{
    internal record SignInWithPassword(Credentials Input) : IRequest<User?>;

    internal class SignInWithPasswordHandler(TuskletDbContext db, IPasswordHasher<User> passwords,
        DemoMode demo, TimeProvider clock, ILogger<SignInWithPasswordHandler> logger) : IRequestHandler<SignInWithPassword, User?>
    {
        public async Task<User?> Handle(SignInWithPassword request, CancellationToken ct)
        {
            string username = request.Input.Username.Trim();
            if (username.Length == 0 || username.Contains('\0')
                || await db.OpenIdProviders.AnyAsync(provider => provider.DisablePasswordSignIn, ct))
            {
                return null;
            }

            string normalizedUsername = username.ToUpperInvariant();
            User? user = await FindUserAsync(normalizedUsername, ct);
            if (user is null && demo.Enabled && !request.Input.ExistingAccountOnly)
            {
                User? guest = await TryCreateGuestAsync(username, normalizedUsername, request.Input, ct);
                if (guest is not null)
                {
                    return guest;
                }
                user = await FindUserAsync(normalizedUsername, ct);
            }

            if (user?.PasswordHash is not string passwordHash || (demo.Enabled && user.IsAdmin))
            {
                return null;
            }
            PasswordVerificationResult result = passwords.VerifyHashedPassword(
                user, passwordHash, request.Input.Password);
            if (result == PasswordVerificationResult.Failed)
            {
                return null;
            }
            if (result == PasswordVerificationResult.SuccessRehashNeeded)
            {
                user.PasswordHash = passwords.HashPassword(user, request.Input.Password);
                await db.SaveChangesAsync(ct);
            }
            return user;
        }

        private Task<User?> FindUserAsync(string normalizedUsername, CancellationToken ct)
        {
            return db.Users.SingleOrDefaultAsync(user => user.NormalizedUsername == normalizedUsername, ct);
        }

        private async Task<User?> TryCreateGuestAsync(string username, string normalizedUsername, Credentials credentials,
            CancellationToken ct)
        {
            User guest = new()
            {
                Username = username,
                NormalizedUsername = normalizedUsername,
                IsAdmin = false,
                Preferences = new() { ["taskGrouping"] = "status" },
            };
            guest.PasswordHash = passwords.HashPassword(guest, credentials.Password);
            db.Users.Add(guest);
            DemoWorkspace workspace = new(db, guest, clock.GetUtcNow().UtcDateTime, credentials.TimeZone);
            workspace.Add();

            try
            {
                await db.SaveChangesAsync(ct);
                return guest;
            }
            catch (DbUpdateException exception) when (exception.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_users_normalized_username" })
            {
                logger.LogInformation("Another sign-in created the demo account concurrently");
                db.ChangeTracker.Clear();
                return null;
            }
        }
    }
}
