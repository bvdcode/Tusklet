// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Quartz.Extensions;
using Tusklet.Server.Extensions;
using Tusklet.Server.Mcp;
using Tusklet.Server.Services;

namespace Tusklet.Server
{
    public class Program
    {
        public static Task Main(string[] args)
        {
            WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
            builder.Services.AddControllersWithViews();
            builder.Services.AddHealthChecks();
            builder.Services.AddMediator();
            builder.Services.AddAccounts();
            builder.Services.AddTuskletMcp();
            builder.Services.AddClientAddressForwarding();
            builder.Services.AddQuartzJobs(configureService: options =>
            {
                options.AwaitApplicationStarted = false;
                options.StartDelay = null;
            });
            builder.Services.AddTaskRealtime();
            builder.Services.AddSingleton<CounterState>();

            WebApplication app = builder.Build();
            app.UseClientAddressForwarding();
            app.UseMcpOriginValidation();
            app.UseDefaultFiles();
            app.UseStaticFiles();
            app.UseRouting();
            app.MapTaskRealtime();
            app.UseAuthentication();
            app.UseRateLimiter();
            app.UseAuthorization();
            app.MapControllers();
            app.MapTuskletMcp();
            app.MapHealthChecks("/health");
            app.MapFallbackToFile("/tasks", "index.html");
            app.MapFallbackToFile("/tasks/{taskId:guid}", "index.html");
            app.MapFallbackToFile("/lists", "index.html");
            app.MapFallbackToFile("/invite/{token}", "index.html");
            app.MapFallbackToFile("/profile", "index.html");
            app.MapFallbackToFile("/admin", "index.html");
            app.MapFallbackToFile(McpRoutes.ConsentPage, "index.html");

            return app.RunAsync();
        }
    }
}
