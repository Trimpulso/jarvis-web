const chat = document.getElementById("chat");
const textInput = document.getElementById("textInput");
const sendButton = document.getElementById("sendButton");
const clearButton = document.getElementById("clearButton");
const statusText = document.getElementById("status");

const storageKey = "jarvis-web-history-v2";
const apiUrl = window.JARVIS_CONFIG?.apiUrl || "";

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
      message: userMessage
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

  addMessage("TÚ", cleanText);
  textInput.value = "";
  sendButton.disabled = true;
  statusText.textContent = "Jarvis está pensando...";

  try {
    const reply = await getJarvisReply(cleanText);
    addMessage("JARVIS", reply);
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
  addMessage("JARVIS", "Historial eliminado. Sistemas listos.");
});

loadHistory();
