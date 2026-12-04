import { createInstance } from "i18next";
import { isTaskDueFilter, tasksPath } from "../../features/tasks/taskRoutes";
import {
  isLanguagePreference,
  languages,
  resolveLanguage,
} from "./languagePreference";
import type en from "./locales/en.json";

const messages = import.meta.glob<typeof en.notification>("./locales/*.json", {
  eager: true,
  import: "notification",
});
const translator = createInstance();
void translator.init({
  initAsync: false,
  fallbackLng: "en",
  resources: Object.fromEntries(
    languages.map((language) => [
      language,
      { translation: messages[`./locales/${language}.json`] },
    ]),
  ),
  interpolation: { escapeValue: false },
});

function isTaskId(value: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function pushNotificationPath(data: object | null) {
  if (
    data !== null &&
    typeof data === "object" &&
    "due" in data &&
    typeof data.due === "string" &&
    isTaskDueFilter(data.due)
  ) {
    return `${tasksPath}?due=${data.due}`;
  }
  if (
    data !== null &&
    typeof data === "object" &&
    "taskId" in data &&
    typeof data.taskId === "string" &&
    isTaskId(data.taskId)
  ) {
    return `/tasks/${data.taskId}`;
  }
  return "/profile";
}

export function pushNotification(payload: object) {
  if (
    !("type" in payload) ||
    !("language" in payload) ||
    typeof payload.language !== "string" ||
    !isLanguagePreference(payload.language)
  ) {
    return null;
  }
  const language = resolveLanguage(payload.language);
  const t = translator.getFixedT(language);
  const options = {
    lang: language,
    icon: "/icons/tusklet-192.png",
    badge: "/icons/tusklet-badge-96.png",
  };
  switch (payload.type) {
    case "signIn": {
      if (
        !("occurredAt" in payload) ||
        typeof payload.occurredAt !== "string"
      ) {
        return null;
      }
      const time = Date.parse(payload.occurredAt);
      if (!Number.isFinite(time)) {
        return null;
      }
      const date = new Intl.DateTimeFormat(language, {
        dateStyle: "short",
        timeStyle: "short",
      }).format(time);
      return {
        title: t("signInTitle"),
        options: {
          ...options,
          body: t("signInBody", { date }),
          tag: "sign-in",
        },
      };
    }
    case "taskReminder":
    case "taskCreation":
    case "taskCompletion": {
      if (
        !("taskId" in payload) ||
        typeof payload.taskId !== "string" ||
        !isTaskId(payload.taskId) ||
        !("title" in payload) ||
        typeof payload.title !== "string"
      ) {
        return null;
      }
      const data = { taskId: payload.taskId };
      if (payload.type === "taskReminder") {
        return {
          title: t("taskReminderTitle"),
          options: {
            ...options,
            body: payload.title,
            tag: `task-reminder-${payload.taskId}`,
            data,
          },
        };
      }
      if (
        !("actor" in payload) ||
        typeof payload.actor !== "string" ||
        !payload.actor.trim()
      ) {
        return null;
      }
      if (payload.type === "taskCreation") {
        if (
          !("list" in payload) ||
          typeof payload.list !== "string" ||
          !payload.list.trim()
        ) {
          return null;
        }
        return {
          title: t("taskAddedTitle", { listName: payload.list }),
          options: {
            ...options,
            body: `${payload.title}\n${t("taskAddedBy", { name: payload.actor })}`,
            tag: `task-creation-${payload.taskId}`,
            data,
          },
        };
      }
      return {
        title: t("taskCompletedTitle"),
        options: {
          ...options,
          body: `${payload.title}\n${t("taskCompletedBy", { name: payload.actor })}`,
          tag: `task-completion-${payload.taskId}`,
          data,
        },
      };
    }
    case "reminderDigest": {
      if (
        !("today" in payload) ||
        !("overdue" in payload) ||
        typeof payload.today !== "number" ||
        !Number.isSafeInteger(payload.today) ||
        payload.today < 0 ||
        typeof payload.overdue !== "number" ||
        !Number.isSafeInteger(payload.overdue) ||
        payload.overdue < 0 ||
        payload.today + payload.overdue === 0
      ) {
        return null;
      }
      const parts: string[] = [];
      if (payload.today > 0) {
        parts.push(t("digestToday", { count: payload.today }));
      }
      if (payload.overdue > 0) {
        parts.push(t("digestOverdue", { count: payload.overdue }));
      }
      let due = "overdue";
      if (payload.today > 0) {
        due = payload.overdue > 0 ? "today-and-overdue" : "today";
      }
      return {
        title: t("digestTitle"),
        options: {
          ...options,
          body: parts.join(" · "),
          tag: "reminder-digest",
          data: { due },
        },
      };
    }
    default:
      return null;
  }
}
