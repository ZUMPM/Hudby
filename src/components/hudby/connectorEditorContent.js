export function renderConnectorEditor(root, tokens) {
  const fragment = document.createDocumentFragment();
  if (tokens[0]?.type === "mention") fragment.append(document.createTextNode("\u200b"));
  tokens.forEach((token) => {
    if (token.type === "text") {
      fragment.append(document.createTextNode(token.content));
      return;
    }
    const pill = document.createElement("span");
    pill.className = "connector-input-mention";
    pill.contentEditable = "false";
    pill.draggable = false;
    pill.dataset.connectorMention = token.trigger + token.name;
    const icon = document.createElement("span");
    icon.className = "connector-editor-icon";
    const image = document.createElement("img");
    const providerUrl = token.connector?.provider_url || "";
    const domain = URL.canParse(providerUrl) ? new URL(providerUrl).hostname : "";
    const imageUrl = token.connector?.favicon_url || (domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=64` : "");
    image.alt = "";
    image.draggable = false;
    if (imageUrl) image.src = imageUrl;
    else image.hidden = true;
    image.onerror = () => { image.hidden = true; };
    icon.append(image);
    pill.append(icon, document.createTextNode(token.name));
    fragment.append(pill);
  });
  const last = tokens[tokens.length - 1];
  // A zero-width text position lets the native caret sit outside a final pill
  // or on a trailing empty line. It is never included in saved/copied text.
  if (last?.type === "mention" || last?.content?.endsWith("\n")) fragment.append(document.createTextNode("\u200b"));
  root.replaceChildren(fragment);
}