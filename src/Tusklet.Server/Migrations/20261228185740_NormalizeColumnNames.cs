using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Tusklet.Server.Migrations
{
    /// <inheritdoc />
    public partial class _20261228185740_NormalizeColumnNames : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_account_sessions_users_UserId",
                table: "account_sessions");

            migrationBuilder.DropForeignKey(
                name: "FK_reminder_digests_users_UserId",
                table: "reminder_digests");

            migrationBuilder.RenameColumn(
                name: "Preferences",
                table: "users",
                newName: "preferences");

            migrationBuilder.RenameColumn(
                name: "McpRevision",
                table: "users",
                newName: "mcp_revision");

            migrationBuilder.RenameColumn(
                name: "Network",
                table: "trusted_proxy_settings",
                newName: "network");

            migrationBuilder.RenameColumn(
                name: "Date",
                table: "reminder_digests",
                newName: "date");

            migrationBuilder.RenameColumn(
                name: "UserId",
                table: "reminder_digests",
                newName: "user_id");

            migrationBuilder.RenameColumn(
                name: "AcceptedAt",
                table: "reminder_digests",
                newName: "accepted_at");

            migrationBuilder.RenameIndex(
                name: "IX_reminder_digests_UserId_Date",
                table: "reminder_digests",
                newName: "IX_reminder_digests_user_id_date");

            migrationBuilder.RenameColumn(
                name: "Method",
                table: "account_sessions",
                newName: "method");

            migrationBuilder.RenameColumn(
                name: "UserId",
                table: "account_sessions",
                newName: "user_id");

            migrationBuilder.RenameColumn(
                name: "UserAgent",
                table: "account_sessions",
                newName: "user_agent");

            migrationBuilder.RenameColumn(
                name: "McpRefreshTokenId",
                table: "account_sessions",
                newName: "mcp_refresh_token_id");

            migrationBuilder.RenameColumn(
                name: "McpClientName",
                table: "account_sessions",
                newName: "mcp_client_name");

            migrationBuilder.RenameColumn(
                name: "IpAddress",
                table: "account_sessions",
                newName: "ip_address");

            migrationBuilder.RenameColumn(
                name: "ExpiresAt",
                table: "account_sessions",
                newName: "expires_at");

            migrationBuilder.RenameColumn(
                name: "EndedAt",
                table: "account_sessions",
                newName: "ended_at");

            migrationBuilder.RenameIndex(
                name: "IX_account_sessions_UserId_created_at",
                table: "account_sessions",
                newName: "IX_account_sessions_user_id_created_at");

            migrationBuilder.AddForeignKey(
                name: "FK_account_sessions_users_user_id",
                table: "account_sessions",
                column: "user_id",
                principalTable: "users",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_reminder_digests_users_user_id",
                table: "reminder_digests",
                column: "user_id",
                principalTable: "users",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_account_sessions_users_user_id",
                table: "account_sessions");

            migrationBuilder.DropForeignKey(
                name: "FK_reminder_digests_users_user_id",
                table: "reminder_digests");

            migrationBuilder.RenameColumn(
                name: "preferences",
                table: "users",
                newName: "Preferences");

            migrationBuilder.RenameColumn(
                name: "mcp_revision",
                table: "users",
                newName: "McpRevision");

            migrationBuilder.RenameColumn(
                name: "network",
                table: "trusted_proxy_settings",
                newName: "Network");

            migrationBuilder.RenameColumn(
                name: "date",
                table: "reminder_digests",
                newName: "Date");

            migrationBuilder.RenameColumn(
                name: "user_id",
                table: "reminder_digests",
                newName: "UserId");

            migrationBuilder.RenameColumn(
                name: "accepted_at",
                table: "reminder_digests",
                newName: "AcceptedAt");

            migrationBuilder.RenameIndex(
                name: "IX_reminder_digests_user_id_date",
                table: "reminder_digests",
                newName: "IX_reminder_digests_UserId_Date");

            migrationBuilder.RenameColumn(
                name: "method",
                table: "account_sessions",
                newName: "Method");

            migrationBuilder.RenameColumn(
                name: "user_id",
                table: "account_sessions",
                newName: "UserId");

            migrationBuilder.RenameColumn(
                name: "user_agent",
                table: "account_sessions",
                newName: "UserAgent");

            migrationBuilder.RenameColumn(
                name: "mcp_refresh_token_id",
                table: "account_sessions",
                newName: "McpRefreshTokenId");

            migrationBuilder.RenameColumn(
                name: "mcp_client_name",
                table: "account_sessions",
                newName: "McpClientName");

            migrationBuilder.RenameColumn(
                name: "ip_address",
                table: "account_sessions",
                newName: "IpAddress");

            migrationBuilder.RenameColumn(
                name: "expires_at",
                table: "account_sessions",
                newName: "ExpiresAt");

            migrationBuilder.RenameColumn(
                name: "ended_at",
                table: "account_sessions",
                newName: "EndedAt");

            migrationBuilder.RenameIndex(
                name: "IX_account_sessions_user_id_created_at",
                table: "account_sessions",
                newName: "IX_account_sessions_UserId_created_at");

            migrationBuilder.AddForeignKey(
                name: "FK_account_sessions_users_UserId",
                table: "account_sessions",
                column: "UserId",
                principalTable: "users",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_reminder_digests_users_UserId",
                table: "reminder_digests",
                column: "UserId",
                principalTable: "users",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
