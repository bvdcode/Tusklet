using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Tusklet.Server.Migrations
{
    /// <inheritdoc />
    public partial class _20261130235517_AddMcpAndTrustedProxy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "McpRevision",
                table: "users",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "McpClientName",
                table: "account_sessions",
                type: "character varying(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "McpRefreshTokenId",
                table: "account_sessions",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "trusted_proxy_settings",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    Network = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_trusted_proxy_settings", x => x.id);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "trusted_proxy_settings");

            migrationBuilder.DropColumn(
                name: "McpRevision",
                table: "users");

            migrationBuilder.DropColumn(
                name: "McpClientName",
                table: "account_sessions");

            migrationBuilder.DropColumn(
                name: "McpRefreshTokenId",
                table: "account_sessions");
        }
    }
}
