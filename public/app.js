const breeds = [
  "金毛寻回犬", "拉布拉多", "柯基", "柴犬", "边境牧羊犬", "法国斗牛犬", "贵宾犬", "比熊犬",
  "博美犬", "萨摩耶", "哈士奇", "阿拉斯加", "德国牧羊犬", "马尔济斯", "雪纳瑞", "腊肠犬"
];

const styles = [
  { value: "watercolor", label: "水彩手绘", bg: "#f3d8be", stroke: "#7c583b", texture: "#f8ecdf" },
  { value: "pencil", label: "彩铅速写", bg: "#e5d7c2", stroke: "#624933", texture: "#efe2cf" },
  { value: "storybook", label: "绘本柔焦", bg: "#f1d0c8", stroke: "#7d4d52", texture: "#f8e6e1" },
  { value: "ink", label: "墨线插画", bg: "#e9dccf", stroke: "#3b2f2f", texture: "#f5ebdf" }
];

const shapes = [
  { value: "circle", label: "圆形头像" },
  { value: "rounded", label: "圆角方形" },
  { value: "badge", label: "贴纸徽章" }
];

const moods = ["开心", "安静", "调皮", "傲娇"];

const decorations = [
  { value: "bow", label: "蝴蝶结", icon: "🎀" },
  { value: "flower", label: "小花边", icon: "🌼" },
  { value: "star", label: "星屑", icon: "✨" },
  { value: "cloud", label: "云朵", icon: "☁️" },
  { value: "scarf", label: "围巾", icon: "🧣" },
  { value: "heart", label: "爱心贴纸", icon: "💖" }
];

const defaultDraft = {
  name: "未命名宠物",
  breed: breeds[0],
  style: styles[0].value,
  shape: shapes[0].value,
  furColor: "#d6a267",
  accentColor: "#e97878",
  mood: moods[0],
  decorations: ["bow", "star"],
  notes: "像铅笔和水彩叠色的手绘头像，边缘有一点不规则笔触。"
};

const state = {
  draft: { ...defaultDraft },
  avatars: [],
  activeId: null
};

const form = document.querySelector("#avatar-form");
const libraryList = document.querySelector("#library-list");
const previewCard = document.querySelector("#preview-card");
const previewName = document.querySelector("#preview-name");
const previewStyle = document.querySelector("#preview-style");
const previewNotes = document.querySelector("#preview-notes");
const libraryCount = document.querySelector("#library-count");
const connectionStatus = document.querySelector("#connection-status");

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function hexToRgba(hex, alpha) {
  const value = hex.replace("#", "");
  const size = value.length === 3 ? 1 : 2;
  const parts = value.match(new RegExp(`.{1,${size}}`, "g")).map((part) => size === 1 ? part + part : part);
  const [r, g, b] = parts.map((part) => Number.parseInt(part, 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getStyleConfig(styleKey) {
  return styles.find((item) => item.value === styleKey) || styles[0];
}

function getShapeClip(shape) {
  if (shape === "rounded") return "28";
  if (shape === "badge") return "36";
  return "999";
}

function renderChoiceButtons(root, items, selected, onChange, formatter = (item) => item.label) {
  root.innerHTML = "";
  items.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `chip${selected === item.value || selected === item ? " active" : ""}`;
    button.textContent = formatter(item);
    button.addEventListener("click", () => onChange(item.value || item));
    root.appendChild(button);
  });
}

function renderDecorationButtons() {
  const root = document.querySelector("#decorations");
  root.innerHTML = "";
  decorations.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `decoration${state.draft.decorations.includes(item.value) ? " active" : ""}`;
    button.innerHTML = `<strong>${item.icon}</strong><span>${item.label}</span>`;
    button.addEventListener("click", () => {
      const current = new Set(state.draft.decorations);
      if (current.has(item.value)) current.delete(item.value);
      else current.add(item.value);
      state.draft.decorations = [...current];
      renderDecorationButtons();
      renderPreview();
    });
    root.appendChild(button);
  });
}

function setupForm() {
  const breedSelect = document.querySelector("#breed");
  breedSelect.innerHTML = breeds.map((breed) => `<option value="${breed}">${breed}</option>`).join("");

  renderChoiceButtons(document.querySelector("#style-options"), styles, state.draft.style, (value) => {
    state.draft.style = value;
    renderAllControls();
    renderPreview();
  });
  renderChoiceButtons(document.querySelector("#shape-options"), shapes, state.draft.shape, (value) => {
    state.draft.shape = value;
    renderAllControls();
    renderPreview();
  });
  renderChoiceButtons(document.querySelector("#mood-options"), moods, state.draft.mood, (value) => {
    state.draft.mood = value;
    renderAllControls();
    renderPreview();
  }, (item) => item);
  renderDecorationButtons();

  ["name", "breed", "furColor", "accentColor", "notes"].forEach((field) => {
    const input = document.querySelector(`#${field}`);
    input.value = state.draft[field];
    input.addEventListener("input", (event) => {
      state.draft[field] = event.target.value;
      renderPreview();
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const method = state.activeId ? "PUT" : "POST";
    const url = state.activeId ? `/api/avatars/${state.activeId}` : "/api/avatars";
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state.draft)
    });
    const payload = await response.json();
    if (!response.ok) {
      alert(payload.message || "保存失败");
      return;
    }
    state.activeId = payload.item.id;
    await loadLibrary();
  });

  document.querySelector("#reset-draft").addEventListener("click", () => {
    state.activeId = null;
    state.draft = { ...defaultDraft };
    hydrateForm();
    renderDecorationButtons();
    renderPreview();
  });

  document.querySelector("#download-svg").addEventListener("click", () => {
    const svg = buildAvatarSvg(state.draft, 1080);
    downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), `${state.draft.name || "pet-avatar"}.svg`);
  });

  document.querySelector("#download-png").addEventListener("click", async () => {
    const svgMarkup = buildAvatarSvg(state.draft, 1080);
    const blob = await svgToPng(svgMarkup, 1080, 1080);
    downloadBlob(blob, `${state.draft.name || "pet-avatar"}.png`);
  });
}

function hydrateForm() {
  ["name", "breed", "furColor", "accentColor", "notes"].forEach((field) => {
    const input = document.querySelector(`#${field}`);
    input.value = state.draft[field];
  });
  renderAllControls();
}

function renderAllControls() {
  renderChoiceButtons(document.querySelector("#style-options"), styles, state.draft.style, (value) => {
    state.draft.style = value;
    renderAllControls();
    renderPreview();
  });
  renderChoiceButtons(document.querySelector("#shape-options"), shapes, state.draft.shape, (value) => {
    state.draft.shape = value;
    renderAllControls();
    renderPreview();
  });
  renderChoiceButtons(document.querySelector("#mood-options"), moods, state.draft.mood, (value) => {
    state.draft.mood = value;
    renderAllControls();
    renderPreview();
  }, (item) => item);
}

function decorationGlyph(value) {
  return decorations.find((item) => item.value === value)?.icon || "✨";
}

function buildDecorations(selected, accentColor) {
  const positions = [
    { x: 210, y: 182, r: -14 },
    { x: 830, y: 216, r: 16 },
    { x: 220, y: 830, r: -10 },
    { x: 838, y: 816, r: 12 },
    { x: 530, y: 140, r: -4 },
    { x: 540, y: 890, r: 5 }
  ];
  return selected.slice(0, 6).map((item, index) => {
    const pos = positions[index];
    return `
      <g transform="translate(${pos.x} ${pos.y}) rotate(${pos.r})">
        <circle r="52" fill="${hexToRgba(accentColor, 0.18)}" stroke="${hexToRgba(accentColor, 0.28)}" />
        <text text-anchor="middle" dominant-baseline="middle" font-size="48">${decorationGlyph(item)}</text>
      </g>
    `;
  }).join("");
}

function buildAvatarSvg(avatar, size = 720) {
  const config = getStyleConfig(avatar.style);
  const clip = getShapeClip(avatar.shape);
  const eyeTilt = avatar.mood === "调皮" ? 10 : avatar.mood === "傲娇" ? -7 : 0;
  const mouth = avatar.mood === "安静"
    ? "M460 590 Q540 618 620 590"
    : avatar.mood === "傲娇"
      ? "M462 600 Q540 566 618 585"
      : "M458 586 Q540 648 622 586";
  const earDrop = avatar.breed.includes("柯基") || avatar.breed.includes("法斗") ? 18 : 72;
  const textureOpacity = avatar.style === "ink" ? 0.05 : 0.12;
  const strokeWidth = avatar.style === "ink" ? 8 : avatar.style === "pencil" ? 5 : 6;
  const highlight = hexToRgba("#ffffff", 0.68);

  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="${size}" height="${size}">
    <defs>
      <filter id="paper">
        <feTurbulence type="fractalNoise" baseFrequency="0.88" numOctaves="2" seed="7" />
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer>
          <feFuncA type="table" tableValues="0 0.08" />
        </feComponentTransfer>
      </filter>
      <filter id="roughen">
        <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="1" seed="4" result="noise"/>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="8"/>
      </filter>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${config.bg}" />
        <stop offset="100%" stop-color="${config.texture}" />
      </linearGradient>
      <clipPath id="avatarClip">
        <rect x="80" y="80" width="920" height="920" rx="${clip}" ry="${clip}" />
      </clipPath>
    </defs>

    <rect width="1080" height="1080" fill="url(#bg)" />
    <rect width="1080" height="1080" fill="${hexToRgba(avatar.accentColor, 0.08)}" filter="url(#paper)" />
    ${buildDecorations(avatar.decorations, avatar.accentColor)}

    <g clip-path="url(#avatarClip)" filter="url(#roughen)">
      <ellipse cx="540" cy="740" rx="320" ry="220" fill="${hexToRgba(avatar.accentColor, 0.12)}"/>
      <path d="M250 760 C280 560 390 360 540 332 C694 360 802 564 830 760 C710 910 370 915 250 760 Z"
            fill="${avatar.furColor}" stroke="${config.stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M390 350 C336 214 260 196 208 ${280 + earDrop} C228 426 282 508 376 526"
            fill="${avatar.furColor}" stroke="${config.stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M690 350 C744 214 820 196 872 ${280 + earDrop} C852 426 798 508 704 526"
            fill="${avatar.furColor}" stroke="${config.stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>

      <ellipse cx="540" cy="518" rx="224" ry="200" fill="${hexToRgba("#fff8ef", 0.72)}"/>
      <ellipse cx="424" cy="514" rx="64" ry="54" fill="${hexToRgba("#fffdfa", 0.68)}"/>
      <ellipse cx="654" cy="514" rx="64" ry="54" fill="${hexToRgba("#fffdfa", 0.68)}"/>
      <ellipse cx="432" cy="520" rx="46" ry="36" fill="#2b1d16" transform="rotate(${eyeTilt} 432 520)"/>
      <ellipse cx="648" cy="520" rx="46" ry="36" fill="#2b1d16" transform="rotate(${-eyeTilt} 648 520)"/>
      <circle cx="446" cy="506" r="10" fill="${highlight}"/>
      <circle cx="662" cy="506" r="10" fill="${highlight}"/>
      <path d="M500 562 C516 532 566 532 582 562 C580 604 500 604 500 562 Z" fill="#3a2419"/>
      <path d="${mouth}" fill="none" stroke="#653f30" stroke-width="12" stroke-linecap="round"/>
      <path d="M360 670 C426 730 648 732 720 668" fill="none" stroke="${hexToRgba(config.stroke, 0.35)}" stroke-width="8" stroke-linecap="round"/>
      <path d="M360 470 C396 438 438 420 470 424" fill="none" stroke="${hexToRgba(config.stroke, 0.4)}" stroke-width="7" stroke-linecap="round"/>
      <path d="M612 422 C646 418 688 436 722 468" fill="none" stroke="${hexToRgba(config.stroke, 0.4)}" stroke-width="7" stroke-linecap="round"/>
      <text x="540" y="956" text-anchor="middle" font-family="Georgia, serif" font-size="56" fill="${config.stroke}">
        ${escapeHtml(avatar.name || "未命名宠物")}
      </text>
    </g>
  </svg>`;
}

function renderPreview() {
  previewCard.innerHTML = buildAvatarSvg(state.draft, 720);
  previewName.textContent = state.draft.name || "未命名宠物";
  previewStyle.textContent = `${getStyleConfig(state.draft.style).label} · ${state.draft.breed}`;
  previewNotes.textContent = state.draft.notes || "选中装饰后会自动叠加到头像周围，适合头像框和社媒封面。";
}

function libraryItemMarkup(item) {
  return `
    <button type="button" class="library-preview">${buildAvatarSvg(item, 240)}</button>
    <div class="library-copy">
      <h3>${escapeHtml(item.name)}</h3>
      <p class="library-detail">${escapeHtml(item.breed)} · ${escapeHtml(getStyleConfig(item.style).label)} · ${escapeHtml(item.mood)}</p>
      <p class="library-notes">${escapeHtml(item.notes || "无额外备注")}</p>
    </div>
    <div class="library-actions">
      <button type="button" data-action="load" class="ghost">载入</button>
      <button type="button" data-action="delete" class="ghost danger">删除</button>
    </div>
  `;
}

function renderLibrary() {
  libraryCount.textContent = `${state.avatars.length} 个头像`;
  libraryList.innerHTML = "";
  if (state.avatars.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "还没有保存的头像，先在左侧创建一个。";
    libraryList.appendChild(empty);
    return;
  }

  state.avatars.forEach((item) => {
    const article = document.createElement("article");
    article.className = "library-item";
    article.innerHTML = libraryItemMarkup(item);
    article.querySelector(".library-preview").addEventListener("click", () => loadAvatar(item));
    article.querySelector('[data-action="load"]').addEventListener("click", () => loadAvatar(item));
    article.querySelector('[data-action="delete"]').addEventListener("click", async () => {
      const response = await fetch(`/api/avatars/${item.id}`, { method: "DELETE" });
      if (!response.ok) {
        alert("删除失败");
      }
    });
    libraryList.appendChild(article);
  });
}

function loadAvatar(item) {
  state.activeId = item.id;
  state.draft = {
    name: item.name,
    breed: item.breed,
    style: item.style,
    shape: item.shape,
    furColor: item.furColor,
    accentColor: item.accentColor,
    mood: item.mood,
    decorations: [...item.decorations],
    notes: item.notes || ""
  };
  hydrateForm();
  renderDecorationButtons();
  renderPreview();
}

async function loadLibrary() {
  const response = await fetch("/api/avatars");
  const payload = await response.json();
  state.avatars = payload.items || [];
  renderLibrary();
}

function setupRealtime() {
  const source = new EventSource("/api/events");
  source.onopen = () => {
    connectionStatus.textContent = "实时连接中";
    connectionStatus.className = "status live";
  };
  source.onmessage = (event) => {
    const payload = JSON.parse(event.data);
    if (payload.type === "snapshot") {
      state.avatars = payload.items;
      renderLibrary();
      return;
    }
    if (payload.type === "created") {
      const others = state.avatars.filter((item) => item.id !== payload.avatar.id);
      state.avatars = [payload.avatar, ...others];
    } else if (payload.type === "updated") {
      state.avatars = state.avatars.map((item) => item.id === payload.avatar.id ? payload.avatar : item);
    } else if (payload.type === "deleted") {
      state.avatars = state.avatars.filter((item) => item.id !== payload.avatar.id);
      if (state.activeId === payload.avatar.id) {
        state.activeId = null;
        state.draft = { ...defaultDraft };
        hydrateForm();
        renderDecorationButtons();
        renderPreview();
      }
    }
    renderLibrary();
  };
  source.onerror = () => {
    connectionStatus.textContent = "实时连接断开";
    connectionStatus.className = "status";
  };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function svgToPng(svgMarkup, width, height) {
  const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, width, height);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

setupForm();
hydrateForm();
renderPreview();
loadLibrary();
setupRealtime();
