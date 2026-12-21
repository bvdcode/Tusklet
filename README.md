<p align="center">
  <img src="src/tusklet.client/src/shared/assets/tusklet.svg" alt="" width="80" height="80">
</p>

<h1 align="center">Tusklet</h1>

<p align="center">A self-hosted task manager with Microsoft To Do import.</p>

[![Live Demo](https://img.shields.io/badge/Live_Demo-2ea44f?logo=googlechrome&logoColor=white)](https://tasks.splidex.com/?demo=true)
[![MIT License](https://img.shields.io/github/license/bvdcode/Tusklet)](LICENSE)
[![CI](https://github.com/bvdcode/Tusklet/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bvdcode/Tusklet/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/bvdcode/Tusklet)](https://github.com/bvdcode/Tusklet/releases/latest)
[![Docker Pulls](https://img.shields.io/docker/pulls/bvdcode/tusklet?logo=docker)](https://hub.docker.com/r/bvdcode/tusklet)
[![Docker Image Size](https://img.shields.io/docker/image-size/bvdcode/tusklet/latest?logo=docker)](https://hub.docker.com/r/bvdcode/tusklet/tags)
[![Support on Ko-fi](https://img.shields.io/badge/Support_on_Ko--fi-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/bvdcode)

## Quick start

Tusklet serves the web app and API from one Docker image and stores its data in PostgreSQL. Get the image from [Docker Hub](https://hub.docker.com/r/bvdcode/tusklet) or [GitHub Container Registry](https://github.com/bvdcode/Tusklet/pkgs/container/tusklet).

Tusklet applies database migrations at startup.

```sh
export TUSKLET_PG_HOST='<postgres host>'
export TUSKLET_PG_DATABASE=tusklet
export TUSKLET_PG_USERNAME=tusklet_client
export TUSKLET_PG_PASSWORD='<password>'
docker run -d --name tusklet -p 127.0.0.1:8080:8080 \
  -e TUSKLET_PG_HOST -e TUSKLET_PG_DATABASE \
  -e TUSKLET_PG_USERNAME -e TUSKLET_PG_PASSWORD bvdcode/tusklet:latest
```

Open [localhost:8080](http://localhost:8080) and choose a username and password. The first account created on an empty database becomes the administrator. For a non-default PostgreSQL port, pass `TUSKLET_PG_PORT` to the container. It defaults to `5432`.

For access from other devices, serve Tusklet over HTTPS and configure your reverse proxy to preserve the public `Host` header and pass WebSocket upgrades through to `/api/tasks/live`.

## Public demo | [Live](https://tasks.splidex.com/?demo=true)

Start a separate instance with its own empty PostgreSQL database and pass `-e TUSKLET_DEMO_MODE=true` to `docker run`. Link to `/?demo=true` to sign visitors in automatically with their own sample lists and tasks.

Visitors can also open `/` and choose a username and password to return to the same workspace across devices.

Demo mode disables administrator setup and refuses to start with a database containing an administrator account.

## Features

- See all tasks together or filter by list. Search titles, notes and linked resources, then sort or group the results.
- Edit titles, notes, due dates and priorities in task details. Open links directly from notes and use a right-click or long press for quick actions.
- Share a list with other Tusklet accounts and see task changes in real time across devices.
- Install the web app from the browser menu when served over HTTPS.
- Choose a light or dark theme and one of 11 interface languages in **Profile settings**. **Auto** follows the browser's preferred languages.

## Shared lists

Choose **… → Share…** beside a list in the sidebar, then create and copy an invitation link. When the sidebar is hidden, open the lists from **Task lists** in the toolbar. Each link admits one recipient and expires after seven days. The recipient signs in and returns to the invitation to select **Join list**. If OpenID account creation is enabled, the recipient can sign in for the first time directly from the invitation.

Members can edit tasks and checklist steps. The owner manages invitations and participants, renames or deletes the list, and moves tasks between their own lists. Members can leave from the list menu. Revoking invite links leaves current members in place. Removing a member ends their access.

## OpenID Connect

Configure one OpenID Connect provider per Tusklet instance.

1. Sign in as the administrator. Open the account menu and choose **Administration**. Copy the callback URL under **OpenID Connect**.
2. In Pocket ID or another OpenID Connect provider, create a confidential client. Enter that callback URL and enable authorization code flow with PKCE.
3. In Tusklet, enter the provider's HTTPS issuer URL, client ID, and client secret. Enable OpenID sign-in and save.
4. Choose **Profile settings** from the account menu, select **Link OpenID account**, and sign in with the provider. The next time you sign in to Tusklet you can choose **Sign in with OpenID**.

Enable **Create accounts on first sign-in** in **Administration** to let people with access to the provider sign in for the first time. Tusklet creates a regular account without a local password. To use an existing Tusklet account with OpenID, link it from **Profile settings**.

For an OpenID-only instance, sign in as the administrator through OpenID, then turn off **Allow password sign-in** in **Administration**. Turn it back on before changing the provider connection.

Under **Profile settings → Security**, you can change your local password and view active sessions and recent sign-ins.

If Tusklet runs behind a reverse proxy, open **Administration → Trusted proxy** and enter the proxy's IP address or CIDR. When connecting through your proxy, **Use address** fills in the address Tusklet sees on the connection. Once saved, Tusklet uses that proxy's forwarded client address and HTTPS scheme for new requests. The `TUSKLET_TRUSTED_PROXY_NETWORK` environment variable can provide the initial setting before it is saved in Administration.

## MCP

Enable **MCP → Allow MCP access** in **Profile settings**, copy the server URL, and add it to a client that supports Streamable HTTP with OAuth. Sign in to Tusklet and approve the connection when prompted. The client can read your task lists, find and inspect tasks, create or edit tasks, and complete or reopen them.

Choose a private list under **Profile settings → Tasks → Default list** to preselect it in **All tasks** and use it for MCP requests that omit the list. With **Auto**, new tasks go to the first private list in sidebar order. If there are no private lists, Tusklet creates an **Inbox**. You can rename it or move its tasks to another list when deleting it. `create_task` returns the list name and a direct link to the new task.

Access tokens last one hour. Each successful refresh renews the MCP session for 90 days and replaces the refresh token. The client must save the new token for the next refresh.

To disconnect a client, go to **Profile settings → Security → Active sessions**. Turning off MCP disconnects all MCP clients from your account.

## Sign-in notifications

Sign in and allow notifications when the browser asks. Tusklet registers browsers that already have permission automatically and sends sign-in alerts to every registered browser on the account. Alerts continue after signing out. Use HTTPS for a hosted instance. On iOS, open Tusklet from the Home Screen.

Tusklet signs and encrypts Web Push messages using keys stored in PostgreSQL. The browser displays them in the profile language, or its own language when the profile uses **Auto**. The push service retains the latest pending sign-in alert per browser for up to one day. Set the optional `TUSKLET_PUSH_CONTACT` to the instance operator's `mailto:` or HTTPS contact URI for push services.

Under **Profile settings → Reminders**, enable a daily summary for tasks due today, overdue tasks, or both. Tusklet sends a summary around 09:00 in your profile time zone when there are matching tasks.

## Import from Microsoft To Do

In **Profile settings**, choose a Microsoft To Do backup ZIP in `microsoft-todo-export` format (version 1). The archive contains `tasks.json` and its referenced attachment files. Review the preview, then choose **Import tasks** or **Restore details**. Repeat imports fill missing imported details on existing tasks and preserve edits in Tusklet.

The import stores text notes, dates, priorities, task statuses, checklist steps, attachments, linked resources, recurrence rules and reminder settings. Imported schedules and links are available in task details. Shared lists become personal copies. The preview identifies tasks with unsupported details.

## Development

Install the .NET 11 SDK and Node.js 26.

| Path | Contents |
| --- | --- |
| `src/Tusklet.slnx` | Solution containing all three projects |
| `src/Tusklet.Server` | ASP.NET Core API and static hosting |
| `src/tusklet.client` | React, TypeScript, and Vite client |
| `src/Tusklet.Tests` | API integration tests |

Point the `TUSKLET_PG_*` variables at a development PostgreSQL database and start the API from the repository root.

```sh
dotnet run --project src/Tusklet.Server
```

In a second terminal, start Vite and open [localhost:5173](http://localhost:5173).

```sh
cd src/tusklet.client
npm ci
npm run dev
```

Set `TUSKLET_TEST_POSTGRES` to a PostgreSQL server for integration tests. The test login needs permission to create isolated test databases. Run `dotnet test src/Tusklet.slnx -c Release` from the repository root. Run `npm run lint`, `npm test`, and `npm run build` from `src/tusklet.client`. Use `dotnet publish src/Tusklet.Server -c Release` to publish the API and client together.

To generate a migration, use `dotnet-ef` 11 and the `Migrations` configuration, which includes the migration code generator.

```sh
dotnet ef migrations add MigrationName --project src/Tusklet.Server \
  --configuration Migrations --output-dir Migrations
```

## Support

Report bugs and request features in [GitHub Issues](https://github.com/bvdcode/Tusklet/issues).

If Tusklet is useful to you, you can [support its development on Ko-fi](https://ko-fi.com/bvdcode).

## License

[MIT](LICENSE)
