import { UI } from "./i18n.js";
import { initialLanguage, rememberLanguage } from "./language.js";
import { checkInput, blockFraming } from "./security.js";
import { createChat } from "./chat.js";
import { ask, checkStatus, RateLimitedError } from "./knowledge.js";

const $ = (id) => document.getElementById(id);

function start() {
  const log = $("log");
  const input = $("input");
  const send = $("send");
  const select = $("lang");
  const chat = createChat(log);

  // Session state lives in memory only.
  let lang = initialLanguage();
  let status = "connecting";
  let lastTopics = [];
  let busy = false;
  let welcome = null;

  const t = (key) => UI[lang][key];

  function setStatus(next) {
    status = next;
    $("status").dataset.state = next;
    $("status-text").textContent = t(next);
    $("notice").hidden = next !== "limited";
  }

  function renderLanguage() {
    document.documentElement.lang = lang;
    document.title = t("pageTitle");
    select.value = lang;
    for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
    for (const node of document.querySelectorAll("[data-i18n-placeholder]")) node.placeholder = t(node.dataset.i18nPlaceholder);
    $("chips").replaceChildren(
      ...t("chips").map((question) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = question;
        button.addEventListener("click", () => submit(question));
        return button;
      }),
    );
    welcome.textContent = t("welcome");
    welcome.lang = lang;
    setStatus(status);
  }

  async function submit(value) {
    if (busy) return;
    const { text, error } = checkInput(value);
    if (error) {
      chat.add("bot", t(error), { lang, error: true });
      return;
    }
    busy = true;
    send.disabled = true;
    input.value = "";
    autosize();
    chat.add("user", text);
    const typing = chat.typing(t("thinking"));
    try {
      const result = await ask(text, lang, lastTopics);
      typing.remove();
      chat.add("bot", result.answer, { lang: result.lang });
      if (result.topics?.length) lastTopics = result.topics;
      if (result.offline || result.degraded) setStatus("limited");
      else if (result.mode === "ai") setStatus("ai");
    } catch (failure) {
      typing.remove();
      chat.add("bot", t(failure instanceof RateLimitedError ? "errRate" : "errGeneric"), { lang, error: true });
    } finally {
      busy = false;
      send.disabled = false;
      chat.scroll();
    }
  }

  function autosize() {
    input.style.height = "auto";
    if (input.value) input.style.height = `${Math.min(input.scrollHeight + 2, 140)}px`;
  }

  $("form").addEventListener("submit", (event) => {
    event.preventDefault();
    submit(input.value);
  });
  input.addEventListener("input", autosize);
  input.addEventListener("keydown", (event) => {
    // Enter sends; Shift+Enter adds a line. Ignore Enter while an input method is composing.
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submit(input.value);
    }
  });
  select.addEventListener("change", () => {
    lang = select.value;
    rememberLanguage(lang);
    renderLanguage();
  });

  welcome = chat.add("bot", "");
  renderLanguage();
  checkStatus().then(setStatus);
}

if (!blockFraming()) start();
