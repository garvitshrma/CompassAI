const get = (id) => document.getElementById(id);

async function request(url, data) {
  const options = { credentials: "same-origin" };
  if (data !== undefined) {
    const cookie = document.cookie.split("; ").find((value) => value.startsWith("csrftoken="));
    options.method = "POST";
    options.headers = { "Content-Type": "application/json" };
    if (cookie) options.headers["X-CSRFToken"] = decodeURIComponent(cookie.split("=")[1]);
    options.body = JSON.stringify(data);
  }
  const response = await fetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "Compass couldn’t complete that request. Try again.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function status(id, message, error = false) {
  const element = get(id);
  element.textContent = message;
  element.dataset.error = String(error);
}

if (get("demo-form")) {
  get("try-demo").addEventListener("click", () => {
    get("demo").scrollIntoView({ block: "nearest" });
    get("demo-form").querySelector("input").focus({ preventScroll: true });
  });
  get("demo-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = event.currentTarget.querySelector("input");
    const question = input.value.trim();
    if (!question) return;
    const link = get("demo-link");
    get("demo-question").textContent = question;
    if (/gear|pack|bring|wear|water|shoe/i.test(question)) {
      get("demo-answer").textContent = "Bring water, comfortable shoes, a light layer, and a route map.";
      link.href = "#demo-gear";
      link.textContent = "See the packing list";
      link.hidden = false;
    } else if (/hike|trail|beginner|route|walk/i.test(question)) {
      get("demo-answer").textContent = "Meadow Loop and Pine Ridge are two short routes for beginners.";
      link.href = "#demo-trails";
      link.textContent = "See beginner hikes";
      link.hidden = false;
    } else {
      get("demo-answer").textContent = "Try asking about beginner hikes or what gear to bring.";
      link.hidden = true;
    }
    input.value = "";
  });
}

if (get("account-form")) {
  const signup = new URLSearchParams(location.search).get("mode") === "signup";
  const form = get("account-form");
  if (signup) {
    get("account-title").textContent = "Create your account";
    get("account-description").textContent = "Set up the AI guide for your website.";
    get("confirmation").hidden = false;
    get("password-help").hidden = false;
    form.elements.confirm.required = true;
    form.elements.password.autocomplete = "new-password";
    get("account-submit").textContent = "Create account";
    get("account-switch-label").textContent = "Already have an account?";
    get("account-switch").textContent = "Sign in";
    get("account-switch").href = "/account";
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { username, password, confirm } = Object.fromEntries(new FormData(form));
    const button = get("account-submit");
    button.disabled = true;
    status("account-status", "");
    try {
      await request("/owner/session");
      await request("/owner/session", signup
        ? { action: "signup", username, password1: password, password2: confirm }
        : { action: "login", username, password });
      location.assign("/dashboard");
    } catch (error) {
      status("account-status", error.message, true);
      button.disabled = false;
    }
  });
}

if (get("workspace")) {
  const form = get("settings");
  const preview = get("preview-form");
  const send = preview.querySelector("button");
  const tabs = {
    knowledge: ["Knowledge", "Manage the information Compass uses to guide your visitors."],
    appearance: ["Appearance", "Customize the widget your visitors see."],
    installation: ["Installation", "Put Compass on your website with one script tag."],
  };
  let saved;
  let busy = false;
  let currentTab = "knowledge";
  form.noValidate = true;

  function applyAppearance() {
    const { name, greeting, accent, side } = Object.fromEntries(new FormData(form));
    get("preview-name").textContent = name || "Compass";
    get("preview-greeting").textContent = greeting || "Ask me about this website.";
    get("preview-stage").classList.toggle("left", side === "left");
    get("preview-stage").style.setProperty("--widget-accent", /^#[\da-f]{6}$/i.test(accent) ? accent : "#6144d4");
  }

  function updateButtons() {
    get("save").disabled = busy || !saved;
    get("save").hidden = currentTab === "installation";
    get("crawl").disabled = busy || !saved || !form.elements.website.value.trim();
  }

  function render(item, populate = true) {
    saved = item;
    if (populate) {
      for (const key of ["name", "greeting", "accent", "side", "website", "knowledge"]) {
        form.elements[key].value = item[key];
      }
    }
    get("username").textContent = item.username;
    get("avatar").textContent = item.username[0].toUpperCase();
    get("embed-code").value = '<script src="' + location.origin + '/compass-widget.js"\n  data-compass="' + item.id + '" defer></script>';
    get("crawl-state").textContent = item.crawled_at
      ? item.pages + " pages · " + item.sections + " sections · Indexed " + new Date(item.crawled_at).toLocaleString()
      : "No website indexed yet.";
    applyAppearance();
    updateButtons();
    send.disabled = false;
  }

  for (const button of document.querySelectorAll("[data-tab]")) {
    button.addEventListener("click", () => {
      currentTab = button.dataset.tab;
      for (const [key, panel] of Object.entries(tabs)) {
        get(key).hidden = key !== currentTab;
        const nav = document.querySelector('[data-tab="' + key + '"]');
        nav.classList.toggle("active", key === currentTab);
        if (key === currentTab) nav.setAttribute("aria-current", "page");
        else nav.removeAttribute("aria-current");
        if (key !== currentTab) continue;
        get("section-title").textContent = panel[0];
        get("breadcrumb").textContent = panel[0];
        get("section-subtitle").textContent = panel[1];
      }
      updateButtons();
    });
  }
  form.addEventListener("input", () => {
    applyAppearance();
    updateButtons();
  });

  async function save(index) {
    if (busy || !saved) return;
    const submitted = Object.fromEntries(new FormData(form));
    busy = true;
    updateButtons();
    status("workspace-status", index ? "Saving and indexing public pages…" : "Saving changes…");
    try {
      const item = await request("/owner/workspace", submitted);
      render(item, false);
      if (index) render(await request("/owner/crawl", {}), false);
      get("preview-response").querySelectorAll(".test-response").forEach((node) => node.remove());
      status("workspace-status", index ? "Website indexed." : "Changes saved.");
    } catch (error) {
      status("workspace-status", error.message, true);
    } finally {
      busy = false;
      updateButtons();
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    save(false);
  });
  get("crawl").addEventListener("click", () => save(true));
  get("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(get("embed-code").value);
      status("workspace-status", "Embed code copied.");
    } catch {
      get("embed-code").select();
      status("workspace-status", "Embed code selected. Use your device’s copy command.");
    }
  });
  get("logout").addEventListener("click", async () => {
    try {
      await request("/owner/session", { action: "logout" });
      location.assign("/account");
    } catch (error) {
      status("workspace-status", error.message, true);
    }
  });

  preview.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = preview.querySelector("input");
    if (!saved || send.disabled || !input.value.trim()) return;
    send.disabled = true;
    const body = get("preview-response");
    body.querySelectorAll(".test-response").forEach((node) => node.remove());
    const response = document.createElement("div");
    response.className = "test-response";
    response.textContent = "Looking that up…";
    body.append(response);
    try {
      const result = await request("/embed/" + saved.id + "/query", { query: input.value.trim() });
      response.textContent = result.found ? result.explanation : result.reason;
      if (result.found && /^https?:\/\//i.test(result.url || "")) {
        const link = document.createElement("a");
        link.className = "result-link";
        link.href = result.url;
        link.textContent = result.heading || "Open source page";
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        body.append(link);
        link.classList.add("test-response");
      }
    } catch (error) {
      response.textContent = error.message;
    } finally {
      send.disabled = false;
      input.select();
    }
  });

  request("/owner/session")
    .then(({ authenticated }) => {
      if (!authenticated) {
        location.replace("/account");
        return;
      }
      return request("/owner/workspace").then(render);
    })
    .catch((error) => {
      if (error.status === 401) location.replace("/account");
      else status("workspace-status", error.message, true);
    });
}
