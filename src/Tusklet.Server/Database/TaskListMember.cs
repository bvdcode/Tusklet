// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations.Schema;

namespace Tusklet.Server.Database
{
    [Table("task_list_members")]
    [Index(nameof(UserId), nameof(TaskListId), IsUnique = true)]
    public class TaskListMember : BaseEntity<Guid>
    {
        [Column("task_list_id")]
        public Guid TaskListId { get; set; }

        [ForeignKey(nameof(TaskListId))]
        [DeleteBehavior(DeleteBehavior.Restrict)]
        public TaskList TaskList { get; set; } = null!;

        [Column("user_id")]
        public Guid UserId { get; set; }

        [ForeignKey(nameof(UserId))]
        [DeleteBehavior(DeleteBehavior.Restrict)]
        public User User { get; set; } = null!;
    }
}
