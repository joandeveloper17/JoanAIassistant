// Message list. Content is always inserted with textContent, never as HTML.
export function createChat(log) {
  const scroll = () => {
    log.scrollTop = log.scrollHeight;
  };
  const add = (role, text, { lang, error = false } = {}) => {
    const node = document.createElement("div");
    node.className = `msg ${role}${error ? " error" : ""}`;
    node.textContent = text;
    if (lang) node.lang = lang;
    log.append(node);
    scroll();
    return node;
  };
  return {
    add,
    scroll,
    typing(label) {
      const node = add("bot", "");
      node.classList.add("typing");
      node.setAttribute("aria-label", label);
      node.append(...[0, 1, 2].map(() => document.createElement("span")));
      return node;
    },
  };
}
