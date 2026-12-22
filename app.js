const chat = document.getElementById("chat");
const textInput = document.getElementById("textInput");
const sendButton = document.getElementById("sendButton");
const clearButton = document.getElementById("clearButton");
const statusText = document.getElementById("status");
const notebookSelect = document.getElementById("notebookSelect");
const notebookName = document.getElementById("notebookName");
const addNotebook = document.getElementById("addNotebook");
const sourceFile = document.getElementById("sourceFile");
const addSource = document.getElementById("addSource");

const storageKey = "jarvis-web-history-v2";
const profileKey = "jarvis-web-profile-v1";
const conversationKey = "jarvis-web-conversation-v1";
const notebooksKey = "jarvis-web-notebooks-v1";
const apiUrl = window.JARVIS_CONFIG?.apiUrl || "";

let profile = JSON.parse(localStorage.getItem(profileKey) || "{}");
let conversation = JSON.parse(localStorage.getItem(conversationKey) || "[]");
let awaitingName = false;
let notebooks = JSON.parse(localStorage.getItem(notebooksKey) || "[]");

function renderNotebooks() {
  notebookSelect.innerHTML = '<option value="">General</option>';
  for (const notebook of notebooks) {
    const option = document.createElement("option");
    option.value = notebook.id;
    option.textContent = notebook.name;
    notebookSelect.appendChild(option);
  }
}

renderNotebooks();

addNotebook.addEventListener("click", () => {
  const name = notebookName.value.trim();
  if (!name) return;
  notebooks.push({ id: crypto.randomUUID(), name, sources: [] });
  localStorage.setItem(notebooksKey, JSON.stringify(notebooks));
  notebookName.value = "";
  renderNotebooks();
  notebookSelect.value = notebooks.at(-1).id;
});

addSource.addEventListener("click", async () => {
  const notebookId = notebookSelect.value;
  const file = sourceFile.files?.[0];
  if (!notebookId || !file) {
    statusText.textContent = notebookId ? "Selecciona una fuente" : "Selecciona un tema";
    return;
  }
  if (file.size > 500 * 1024) {
    statusText.textContent = "La fuente debe pesar menos de 500 KB";
    return;
  }
  const text = await file.text();
  const notebook = notebooks.find((item) => item.id === notebookId);
  notebook.sources.push({ name: file.name, text });
  localStorage.setItem(notebooksKey, JSON.stringify(notebooks));
  sourceFile.value = "";
  statusText.textContent = `Fuente agregada a ${notebook.name}`;
});

function rememberProfile(nextProfile) {
  profile = { ...profile, ...nextProfile };
  localStorage.setItem(profileKey, JSON.stringify(profile));
}

function rememberConversation(role, content) {
  conversation.push({ role, content });
  conversation = conversation.slice(-20);
  localStorage.setItem(conversationKey, JSON.stringify(conversation));
}

function extractName(text) {
  const match = text.match(/(?:me llamo|mi nombre es|soy)\s+(.{2,80})/i);
  return match ? match[1].replace(/[.!?]+$/, "").trim() : null;
}

if (!profile.name) {
  profile.name = null;
}

function saveHistory() {
  localStorage.setItem(storageKey, chat.innerHTML);
}

function addMessage(sender, text) {
  const message = document.createElement("p");
  message.innerHTML = `<strong>${sender}:</strong> ${text}`;
  chat.appendChild(message);
  chat.scrollTop = chat.scrollHeight;
  saveHistory();
}

function loadHistory() {
  const savedChat = localStorage.getItem(storageKey);

  if (savedChat) {
    chat.innerHTML = savedChat;
    chat.scrollTop = chat.scrollHeight;
  }
}

async function getJarvisReply(userMessage) {
  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: userMessage,
      profile,
      history: conversation.slice(-12),
      sources: notebooks.find((item) => item.id === notebookSelect.value)?.sources || []
    })
  });

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new Error(`El servidor devolvió una respuesta no válida (${response.status} ${response.statusText}).`);
  }

  if (!response.ok) {
    throw new Error(data.error || data.message || `Error del servidor (${response.status})`);
  }

  return data.reply;
}

async function sendMessage(text) {
  const cleanText = text.trim();

  if (!cleanText) {
    return;
  }

  if (!apiUrl) {
    addMessage("JARVIS", "El backend todavía no está configurado.");
    statusText.textContent = "Backend no configurado";
    return;
  }

  if (awaitingName) {
    awaitingName = false;
    rememberProfile({ name: cleanText });
  } else {
    const name = extractName(cleanText);
    if (name) {
      rememberProfile({ name });
    }
  }

  if (/^(como me llamo|cual es mi nombre|cuál es mi nombre)\??$/i.test(cleanText) && profile.name) {
    addMessage("TÚ", cleanText);
    textInput.value = "";
    const reply = `Según lo que guardé en este navegador, te llamas ${profile.name}.`;
    addMessage("JARVIS", reply);
    rememberConversation("user", cleanText);
    rememberConversation("assistant", reply);
    return;
  }

  addMessage("TÚ", cleanText);
  textInput.value = "";
  rememberConversation("user", cleanText);
  sendButton.disabled = true;
  statusText.textContent = "Jarvis está pensando...";

  try {
    const reply = await getJarvisReply(cleanText);
    addMessage("JARVIS", reply);
    rememberConversation("assistant", reply);
    statusText.textContent = "Sistema listo";
  } catch (error) {
    addMessage("JARVIS", `No pude conectar con el servidor: ${error.message}`);
    statusText.textContent = "Error de conexión";
  } finally {
    sendButton.disabled = false;
  }
}

sendButton.addEventListener("click", () => {
  sendMessage(textInput.value);
});

textInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    sendMessage(textInput.value);
  }
});

clearButton.addEventListener("click", () => {
  const accepted = window.confirm("¿Quieres borrar todo el historial de Jarvis?");

  if (!accepted) {
    return;
  }

  chat.innerHTML = "";
  localStorage.removeItem(storageKey);
  localStorage.removeItem(conversationKey);
  conversation = [];
  if (window.confirm("¿También quieres borrar el nombre guardado en este navegador?")) {
    localStorage.removeItem(profileKey);
    profile = { name: null };
  }
  addMessage("JARVIS", "Historial eliminado. Sistemas listos.");
});

loadHistory();

if (!profile.name) {
  awaitingName = window.confirm("¿Quieres que Jarvis recuerde tu nombre en este navegador?");
  if (awaitingName) {
    const name = window.prompt("¿Cómo te llamas?");
    if (name && name.trim()) {
      rememberProfile({ name: name.trim() });
    }
    awaitingName = false;
  }
}
