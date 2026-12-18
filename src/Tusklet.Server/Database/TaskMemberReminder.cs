// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Tusklet.Server.Database
{
    [Table("task_member_reminders")]
    [Index(nameof(TaskItemId), nameof(MemberId), IsUnique = true)]
    [Index(nameof(At))]
    public class TaskMemberReminder : BaseEntity<Guid>
    {
        [Column("task_item_id")]
        public Guid TaskItemId { get; set; }

        [ForeignKey(nameof(TaskItemId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public TaskItem TaskItem { get; set; } = null!;

        [Column("member_id")]
        public Guid MemberId { get; set; }

        [ForeignKey(nameof(MemberId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public TaskListMember Member { get; set; } = null!;

        [Column("at")]
        public DateTime At { get; set; }

        [Column("time_zone"), MaxLength(255)]
        public string TimeZone { get; set; } = null!;

        [Column("enabled")]
        public bool Enabled { get; set; }

        [Column("delivered_at")]
        public DateTime? DeliveredAt { get; set; }
    }
}
