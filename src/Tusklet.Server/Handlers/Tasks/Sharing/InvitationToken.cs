// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Security.Cryptography;
using System.Text;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal static class InvitationToken
    {
        public static string Create() => Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));

        public static string Hash(string token) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    }
}
