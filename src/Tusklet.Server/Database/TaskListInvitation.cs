// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Tusklet.Server.Database
{
    [Table("task_list_invitations")]
    [Index(nameof(TokenHash), IsUnique = true)]
    public class TaskListInvitation : BaseEntity<Guid>
    {
        [Column("task_list_id")]
        public Guid TaskListId { get; set; }

        [ForeignKey(nameof(TaskListId))]
        [DeleteBehavior(DeleteBehavior.Restrict)]
        public TaskList TaskList { get; set; } = null!;

        [Column("token_hash")]
        [MaxLength(64)]
        public string TokenHash { get; set; } = null!;

        [Column("expires_at")]
        public DateTime ExpiresAt { get; set; }
    }
}
