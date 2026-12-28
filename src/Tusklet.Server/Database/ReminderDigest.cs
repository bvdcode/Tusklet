// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations.Schema;

namespace Tusklet.Server.Database
{
    [Table("reminder_digests")]
    [Index(nameof(UserId), nameof(Date), IsUnique = true)]
    public class ReminderDigest : BaseEntity<Guid>
    {
        [Column("user_id")]
        public Guid UserId { get; set; }

        [ForeignKey(nameof(UserId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public User User { get; set; } = null!;

        [Column("date")]
        public DateOnly Date { get; set; }

        [Column("accepted_at")]
        public DateTime? AcceptedAt { get; set; }
    }
}
