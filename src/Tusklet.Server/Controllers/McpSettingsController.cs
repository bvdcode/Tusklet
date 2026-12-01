// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Tusklet.Server.Auth;
using Tusklet.Server.Handlers.Auth;
using Tusklet.Server.Handlers.Auth.Mcp;
using Tusklet.Server.Mcp;
using Tusklet.Server.Models.Dto;
using Tusklet.Server.Models.Requests;

namespace Tusklet.Server.Controllers
{
    [ApiController]
    [Authorize(AuthenticationSchemes = Session.Scheme)]
    [AutoValidateAntiforgeryToken]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [Route("api/auth/mcp")]
    public class McpSettingsController(IMediator mediator) : ControllerBase
    {
        [HttpGet]
        public async Task<IActionResult> GetAsync(CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }
            Guid? revision = await mediator.Send(new ReadMcpRevision(userId), ct);
            return Ok(new McpSettingsDto(revision.HasValue, McpProtocol.Resource(Request)));
        }

        [HttpPut]
        public async Task<IActionResult> PutAsync(McpSettingsInput settings, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new SetMcpEnabled(userId, settings.Enabled), ct) ? NoContent() : NotFound();
        }

        [HttpDelete("sessions/{id:guid}")]
        public async Task<IActionResult> RevokeAsync(Guid id, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new EndAccountSession(userId, id, SignInMethod.Mcp), ct) ? NoContent() : NotFound();
        }
    }
}
