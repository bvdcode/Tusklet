using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Tusklet.Server.Migrations
{
    /// <inheritdoc />
    public partial class _20261204063550_RecordTaskCompletionAuthor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "completed_by_id",
                table: "task_items",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_task_items_completed_by_id",
                table: "task_items",
                column: "completed_by_id");

            migrationBuilder.AddForeignKey(
                name: "FK_task_items_users_completed_by_id",
                table: "task_items",
                column: "completed_by_id",
                principalTable: "users",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_task_items_users_completed_by_id",
                table: "task_items");

            migrationBuilder.DropIndex(
                name: "IX_task_items_completed_by_id",
                table: "task_items");

            migrationBuilder.DropColumn(
                name: "completed_by_id",
                table: "task_items");
        }
    }
}
