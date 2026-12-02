// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Tusklet.Server.Auth;
using Tusklet.Server.Extensions;
using Tusklet.Server.Handlers.Tasks.Sharing;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Server.Controllers
{
    [ApiController]
    [Authorize]
    [AutoValidateAntiforgeryToken]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [Route("api/tasks")]
    public class ListSharingController(IMediator mediator) : ControllerBase
    {
        private const string InvitationRoute = "invitations/" + InvitationToken.RouteParameter;

        private Guid UserId => Session.GetUserId(User) ?? throw new InvalidOperationException("Missing authenticated user.");

        [HttpGet("lists/{listId:guid}/sharing")]
        public async Task<IActionResult> SharingAsync(Guid listId, CancellationToken ct)
        {
            ListSharingDto? sharing = await mediator.Send(new ReadListSharing(UserId, listId), ct);
            return sharing is null ? NotFound() : Ok(sharing);
        }

        [HttpPost("lists/{listId:guid}/invitations")]
        public async Task<IActionResult> InviteAsync(Guid listId, CancellationToken ct)
        {
            CreatedInvitationDto? invitation = await mediator.Send(new CreateListInvitation(UserId, listId), ct);
            return invitation is null ? NotFound() : Ok(invitation);
        }

        [HttpDelete("lists/{listId:guid}/invitations")]
        public async Task<IActionResult> RevokeAsync(Guid listId, CancellationToken ct) =>
            await mediator.Send(new RevokeListInvitations(UserId, listId), ct) ? NoContent() : NotFound();

        [HttpDelete("lists/{listId:guid}/members/{memberId:guid}")]
        public async Task<IActionResult> RemoveMemberAsync(Guid listId, Guid memberId, CancellationToken ct) =>
            await mediator.Send(new RemoveListMember(UserId, listId, memberId), ct) ? NoContent() : NotFound();

        [HttpGet(InvitationRoute)]
        [EnableRateLimiting(AccountsRegistration.InvitationAccessRateLimit)]
        public async Task<IActionResult> PreviewAsync(string token, CancellationToken ct)
        {
            InvitedListDto? list = await mediator.Send(new ReadListInvitation(UserId, token), ct);
            return list is null ? NotFound() : Ok(list);
        }

        [HttpPost(InvitationRoute)]
        [EnableRateLimiting(AccountsRegistration.InvitationAccessRateLimit)]
        public async Task<IActionResult> JoinAsync(string token, CancellationToken ct)
        {
            Guid? listId = await mediator.Send(new AcceptListInvitation(UserId, token), ct);
            return listId is null ? NotFound() : Ok(new { listId });
        }
    }
}
