// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.WebUtilities;
using System.Security.Cryptography;
using System.Text;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal static class InvitationToken
    {
        public const string RouteParameter = "{token:length(8,64)}";

        public static string Create() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(6));

        public static string Hash(string token) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    }
}
