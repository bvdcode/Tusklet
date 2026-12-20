// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Text.Json;
using Tusklet.Server.Auth;
using Tusklet.Server.Handlers.Tasks;
using Tusklet.Server.Models.Requests;
using Tusklet.Server.Services;

namespace Tusklet.Server.Controllers
{
    [ApiController]
    [Authorize]
    [AutoValidateAntiforgeryToken]
    [Route("api/tasks")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class TasksController(IMediator mediator, ILogger<TasksController> logger) : ControllerBase
    {
        [HttpGet("{taskId:guid}/attachments/{attachmentId:guid}")]
        public async Task<IActionResult> DownloadAsync(Guid taskId, Guid attachmentId, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }
            TaskAttachment? file = await mediator.Send(new ReadTaskAttachment(userId, taskId, attachmentId), ct);
            return file is null ? NotFound() : File(file.Content, "application/octet-stream", file.FileName);
        }

        [HttpGet]
        public async Task<IActionResult> GetTasksAsync([FromQuery] Guid? listId, [FromQuery] bool? archived, [FromQuery] Guid? taskId, CancellationToken ct)
        {
            bool? archivedFilter = archived ?? (taskId.HasValue ? (bool?)null : false);
            return Session.GetUserId(User) is Guid ownerId
                ? Ok(await mediator.Send(new ReadTaskItems(ownerId, listId, archivedFilter, taskId), ct))
                : Unauthorized();
        }

        [HttpPost]
        public async Task<IActionResult> CreateAsync(CreateTaskInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            TaskItem? task = await mediator.Send(new CreateTask(ownerId, input), ct);
            return task is not null ? StatusCode(StatusCodes.Status201Created, new { ListId = task.TaskListId }) : NotFound();
        }

        [HttpPut("{taskId:guid}/completion")]
        public async Task<IActionResult> SetCompletionAsync(Guid taskId, TaskCompletionInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new SetTaskCompletion(ownerId, taskId, input.IsCompleted), ct) ? NoContent() : NotFound();
        }

        [HttpPatch("{taskId:guid}")]
        public async Task<IActionResult> UpdateAsync(Guid taskId, UpdateTaskInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            UpdateTaskResult result = await mediator.Send(new UpdateTask(ownerId, taskId, input), ct);
            return result switch
            {
                UpdateTaskResult.Updated => NoContent(),
                UpdateTaskResult.NotFound => NotFound(),
                UpdateTaskResult.ListChanged or UpdateTaskResult.Inactive => Conflict(),
                _ => throw new ArgumentOutOfRangeException(nameof(result), result, null),
            };
        }

        [HttpDelete("{taskId:guid}")]
        public async Task<IActionResult> DeleteAsync(Guid taskId, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new DeleteTask(ownerId, taskId), ct) ? NoContent() : NotFound();
        }

        [HttpPost("import")]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(MicrosoftTodoArchive.MaxUploadBytes + 1024 * 1024)]
        [RequestFormLimits(MultipartBodyLengthLimit = MicrosoftTodoArchive.MaxUploadBytes)]
        public async Task<IActionResult> ImportAsync(IFormFile file, [FromQuery] bool preview, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid ownerId)
            {
                return Unauthorized();
            }
            if (file.Length is 0 or > MicrosoftTodoArchive.MaxUploadBytes)
            {
                return BadRequest();
            }

            try
            {
                await using Stream archive = file.OpenReadStream();
                return Ok(await mediator.Send(new ImportMicrosoftTodo(ownerId, archive, preview), ct));
            }
            catch (Exception exception) when (exception is InvalidDataException or EndOfStreamException or JsonException)
            {
                logger.LogInformation("Rejected a Microsoft To Do backup ({ErrorType})", exception.GetType().Name);
                return BadRequest();
            }
        }
    }
}
