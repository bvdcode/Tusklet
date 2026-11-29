// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Tusklet.Server.Auth;
using Tusklet.Server.Handlers.Tasks;
using Tusklet.Server.Models.Dto;
using Tusklet.Server.Models.Requests;

namespace Tusklet.Server.Controllers
{
    [ApiController]
    [Authorize]
    [AutoValidateAntiforgeryToken]
    [Route("api/tasks/{taskId:guid}/steps")]
    public class TaskStepsController(IMediator mediator) : ControllerBase
    {
        [HttpPost]
        public async Task<IActionResult> CreateAsync(Guid taskId, TaskStepTitleInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            TaskStepDto? step = await mediator.Send(new CreateTaskStep(ownerId, taskId, input.Title), ct);
            return step is null ? NotFound() : StatusCode(StatusCodes.Status201Created, step);
        }

        [HttpPut("{stepId:guid}/completion")]
        public async Task<IActionResult> SetCompletionAsync(Guid taskId, Guid stepId, TaskCompletionInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            bool? taskCompleted = await mediator.Send(new SetTaskStepCompletion(ownerId, taskId, stepId, input.IsCompleted), ct);
            return taskCompleted is bool completed ? Ok(new { TaskCompleted = completed }) : NotFound();
        }

        [HttpPatch("{stepId:guid}")]
        public async Task<IActionResult> RenameAsync(Guid taskId, Guid stepId, TaskStepTitleInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new RenameTaskStep(ownerId, taskId, stepId, input.Title), ct) ? NoContent() : NotFound();
        }

        [HttpDelete("{stepId:guid}")]
        public async Task<IActionResult> DeleteAsync(Guid taskId, Guid stepId, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new DeleteTaskStep(ownerId, taskId, stepId), ct) ? NoContent() : NotFound();
        }
    }
}
