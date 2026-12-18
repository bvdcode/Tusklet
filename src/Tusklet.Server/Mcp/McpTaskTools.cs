// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using ModelContextProtocol;
using ModelContextProtocol.Server;
using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using Tusklet.Server.Auth;
using Tusklet.Server.Handlers.Tasks;
using Tusklet.Server.Models.Dto;
using Tusklet.Server.Models.Requests;

namespace Tusklet.Server.Mcp
{
    [McpServerToolType]
    public class McpTaskTools(IMediator mediator, IHttpContextAccessor http)
    {
        private const string OAuthSecurity = "[{\"type\":\"oauth2\",\"scopes\":[\"" + McpRoutes.Scope + "\"]}]";

        private HttpContext Context => http.HttpContext ?? throw new McpException("An active Tusklet session is required.");
        private Guid OwnerId => Session.GetUserId(Context.User) ?? throw new McpException("An active Tusklet session is required.");

        [McpServerTool(Name = "list_task_lists", ReadOnly = true, Destructive = false, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("List the signed-in user's task lists and task counts.")]
        public Task<List<TaskListSummaryDto>> ListTaskListsAsync(CancellationToken ct) => mediator.Send(new ReadTaskLists(OwnerId), ct);

        [McpServerTool(Name = "find_tasks", ReadOnly = true, Destructive = false, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Find the signed-in user's tasks by title or note, optionally within a list.")]
        public Task<List<TaskItemSummaryDto>> FindTasksAsync(CancellationToken ct,
            [Description("Words to find in the task title or note.")] string? search = null,
            Guid? listId = null, bool archived = false, int limit = 30)
        {
            if (search?.Length > 255 || search?.Contains('\0') == true || limit is < 1 or > 100)
            {
                throw new McpException("Search must be at most 255 characters and limit must be between 1 and 100.");
            }
            return mediator.Send(new ReadTaskItems(OwnerId, listId, archived, Search: search, Limit: limit), ct);
        }

        [McpServerTool(Name = "get_task", ReadOnly = true, Destructive = false, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Get a task by ID, including its note, checklist, and archived state.")]
        public async Task<TaskItemSummaryDto> GetTaskAsync(Guid taskId, CancellationToken ct)
        {
            List<TaskItemSummaryDto> items = await mediator.Send(new ReadTaskItems(OwnerId, null, null, TaskId: taskId), ct);
            return items.SingleOrDefault() ?? throw new McpException("Task not found.");
        }

        [McpServerTool(Name = "create_task", UseStructuredContent = true, ReadOnly = false, Destructive = false, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Create a task and return its direct URL and list name. Omit listId unless the user specifies a list. The user's default list applies when omitted. A null list name means no list.")]
        public async Task<CreatedTaskDto> CreateTaskAsync(string title, CancellationToken ct, Guid? listId = null, string? note = null,
            DateOnly? dueDate = null, bool isImportant = false)
        {
            CreateTaskInput input = new(listId, title, note, dueDate, isImportant);
            Validate(input);
            Guid ownerId = OwnerId;
            TaskItem task = await mediator.Send(new CreateTask(ownerId, input), ct)
                ?? throw new McpException("Task list not found.");
            bool unlisted = task.TaskListId == ownerId;
            return new CreatedTaskDto
            {
                Id = task.Id,
                Title = task.Title,
                ListId = unlisted ? null : task.TaskListId,
                ListName = unlisted ? null : task.TaskList.Name,
                Url = $"{McpProtocol.Origin(Context.Request)}/tasks/{task.Id}",
            };
        }

        [McpServerTool(Name = "update_task", ReadOnly = false, Destructive = false, Idempotent = true, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Update a task's title, note, date, list, importance, or archive status.")]
        public async Task<bool> UpdateTaskAsync(Guid taskId, UpdateTaskInput changes, CancellationToken ct)
        {
            Validate(changes);
            if (changes.Reminder is not null)
            {
                Validate(changes.Reminder);
            }
            return await mediator.Send(new UpdateTask(OwnerId, taskId, changes), ct) == UpdateTaskResult.Updated;
        }

        [McpServerTool(Name = "set_task_completion", ReadOnly = false, Destructive = false, Idempotent = true, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Complete or reopen a task.")]
        public Task<bool> SetTaskCompletionAsync(Guid taskId, bool completed, CancellationToken ct) =>
            mediator.Send(new SetTaskCompletion(OwnerId, taskId, completed), ct);

        private static void Validate(object input)
        {
            List<ValidationResult> errors = [];
            if (!Validator.TryValidateObject(input, new ValidationContext(input), errors, validateAllProperties: true))
            {
                throw new McpException(errors[0].ErrorMessage ?? "Invalid task data.");
            }
        }
    }
}
