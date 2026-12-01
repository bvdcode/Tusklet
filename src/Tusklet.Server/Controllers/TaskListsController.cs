// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Tusklet.Server.Auth;
using Tusklet.Server.Handlers.Tasks;
using Tusklet.Server.Models.Requests;

namespace Tusklet.Server.Controllers
{
    [ApiController]
    [Authorize]
    [AutoValidateAntiforgeryToken]
    [Route("api/tasks/lists")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class TaskListsController(IMediator mediator) : ControllerBase
    {
        [HttpGet]
        public async Task<IActionResult> GetAsync(CancellationToken ct)
        {
            return Session.GetUserId(User) is Guid ownerId
                ? Ok(await mediator.Send(new ReadTaskLists(ownerId), ct))
                : Unauthorized();
        }

        [HttpPost]
        public async Task<IActionResult> CreateAsync(TaskListNameInput input, CancellationToken ct)
        {
            return Session.GetUserId(User) is Guid ownerId
                ? StatusCode(StatusCodes.Status201Created, await mediator.Send(new CreateTaskList(ownerId, input.Name), ct))
                : Unauthorized();
        }

        [HttpPut("{listId:guid}")]
        public async Task<IActionResult> RenameAsync(Guid listId, TaskListNameInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new RenameTaskList(ownerId, listId, input.Name), ct) ? NoContent() : NotFound();
        }

        [HttpPut("{listId:guid}/position")]
        public async Task<IActionResult> ReorderAsync(Guid listId, TaskListPositionInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new ReorderTaskList(ownerId, listId, input.TargetId, input.Before), ct)
                ? NoContent() : NotFound();
        }

        [HttpPut("{listId:guid}/icon")]
        public async Task<IActionResult> SetIconAsync(Guid listId, TaskListIconInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new SetTaskListIcon(ownerId, listId, input.Icon), ct) ? NoContent() : NotFound();
        }

        [HttpPut("{listId:guid}/color")]
        public async Task<IActionResult> SetColorAsync(Guid listId, TaskListColorInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new SetTaskListColor(ownerId, listId, input.Color), ct) ? NoContent() : NotFound();
        }

        [HttpDelete("{listId:guid}")]
        public async Task<IActionResult> DeleteAsync(Guid listId, [FromQuery] Guid? moveToListId, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            DeleteTaskListResult result = await mediator.Send(new DeleteTaskList(ownerId, listId, moveToListId), ct);
            return result switch
            {
                DeleteTaskListResult.Deleted => NoContent(),
                DeleteTaskListResult.NotFound => NotFound(),
                DeleteTaskListResult.DestinationRequired => Conflict(),
                _ => throw new ArgumentOutOfRangeException(nameof(result), result, null),
            };
        }
    }
}
