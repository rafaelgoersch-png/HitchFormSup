const STORAGE_KEY = "opsforms_passagem_servico_supervisao_v1";
const HEADER_KEY = "opsforms_passagem_servico_supervisao_header_v1";

const SUPERVISORES = ["Antônio Marcos", "Osmar Silva", "Diego Praxedes", "Ediclaudio Cunha"];
const BACK_TO_BACK = {
  "Antônio Marcos": "Osmar Silva",
  "Osmar Silva": "Antônio Marcos",
  "Diego Praxedes": "Ediclaudio Cunha",
  "Ediclaudio Cunha": "Diego Praxedes"
};

const simpleIds = [
  "sonda", "periodoInicio", "periodoFim", "supervisorSaindo", "supervisorEntrando",
  "desviosRecentes", "cacaDesviosCriticos", "incidentesQuaseAcidentes", "riscosPrincipais", "acoesMitigacao",
  "statusGeralSonda", "topDrive", "bombasLama", "bop", "sistemaSolidos", "geradores", "falhasRestricoes",
  "comportamento", "segurancaEquipe", "treinamento", "trocasEquipe", "climaOperacional",
  "pendenciasLogisticasMateriais", "servicosAndamento", "servicosProgramados",
  "colunaLivreTitulo"
];

const countRows = ["Poço", "Torre", "Caixas", "Cavaletes", "Inspecionar", "Reprovados", "Sucata", "Total"];
const countColLabels = {
  drillPipes: "Drill pipes",
  hw5: 'HW 5"',
  hw412: 'HW 4.1/2"',
  hw4: 'HW 4"',
  dcs8: 'DCs 8"',
  dcs634: 'DCs 6 3/4"',
  dcs614: 'DC 6.1/4"',
  dcs434: 'DC 4.3/4"',
  livre: "coluna livre"
};
const countCols = Object.keys(countColLabels);
const hwCols = countCols.filter(col => col.startsWith("hw"));
const legacyHwKey = "heavyWeight";

const dynamicLists = {
  manutencoes: { containerId: "manutencoesList", minItems: 1, makeItem: () => ({ texto: "" }) },
  materiaisRecebidos: { containerId: "materiaisRecebidosList", minItems: 1, makeItem: () => ({ data: "", quantidade: "", descricao: "" }) },
  materiaisEnviados: { containerId: "materiaisEnviadosList", minItems: 1, makeItem: () => ({ data: "", quantidade: "", descricao: "" }) },
  solicitacoesMateriais: { containerId: "solicitacoesMateriaisList", minItems: 1, makeItem: () => ({ data: "", quantidade: "", descricao: "" }) },
  servicosPendentes: { containerId: "servicosPendentesList", minItems: 1, makeItem: () => ({ texto: "" }) },
  outrosAssuntos: { containerId: "outrosAssuntosList", minItems: 1, makeItem: () => ({ texto: "" }) }
};

let state = {
  manutencoes: [dynamicLists.manutencoes.makeItem()],
  materiaisRecebidos: [dynamicLists.materiaisRecebidos.makeItem()],
  materiaisEnviados: [dynamicLists.materiaisEnviados.makeItem()],
  solicitacoesMateriais: [dynamicLists.solicitacoesMateriais.makeItem()],
  servicosPendentes: [dynamicLists.servicosPendentes.makeItem()],
  outrosAssuntos: [dynamicLists.outrosAssuntos.makeItem()],
  countTable: makeEmptyCountTable()
};

const form = document.getElementById("handoverForm");
const previewText = document.getElementById("previewText");
const copyStatus = document.getElementById("copyStatus");
const draftStatus = document.getElementById("draftStatus");

let syncingSupervisor = false;
let renderingLists = false;
let saveTimer = null;
let copying = false;

function el(id) { return document.getElementById(id); }
function val(id) { return (el(id)?.value || "").trim(); }
function fallback(value, placeholder = "-") { return value && value.length ? value : placeholder; }

function makeEmptyCountTable() {
  const table = {};
  countRows.forEach(row => {
    table[row] = {};
    countCols.forEach(col => table[row][col] = "");
  });
  return table;
}

function counterpart(name) {
  if (!name) return "";
  return BACK_TO_BACK[name] || "";
}

function buildSupervisorOptions(selectId, selectedValue = "", excludedValue = "") {
  const select = el(selectId);
  if (!select) return;

  select.innerHTML = "";

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Selecione";
  select.appendChild(placeholder);

  SUPERVISORES
    .filter(nome => nome !== excludedValue)
    .forEach(nome => {
      const option = document.createElement("option");
      option.value = nome;
      option.textContent = nome;
      select.appendChild(option);
    });

  select.value = selectedValue && selectedValue !== excludedValue ? selectedValue : "";
}

function refreshSupervisorPicklists() {
  const saindo = val("supervisorSaindo");
  const entrando = val("supervisorEntrando");
  buildSupervisorOptions("supervisorSaindo", saindo, entrando);
  buildSupervisorOptions("supervisorEntrando", entrando, saindo);
}

function syncSupervisor(sourceId) {
  if (syncingSupervisor) return;
  syncingSupervisor = true;

  const sourceValue = val(sourceId);
  const targetId = sourceId === "supervisorSaindo" ? "supervisorEntrando" : "supervisorSaindo";
  const targetValue = counterpart(sourceValue);

  if (sourceValue && targetValue) {
    el(targetId).value = targetValue;
  } else if (!sourceValue) {
    el(targetId).value = "";
  }

  refreshSupervisorPicklists();
  syncingSupervisor = false;
}

function formatDate(raw) {
  if (!raw) return "-";
  const [year, month, day] = raw.split("-");
  if (!year || !month || !day) return raw;
  return `${day}/${month}/${year}`;
}

function slugDate() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}${mm}${dd}_${hh}${mi}`;
}

function getSimpleState() {
  return Object.fromEntries(simpleIds.map(id => [id, el(id).value]));
}

function getHeaderState() {
  const headerIds = simpleIds.filter(id => el(id).hasAttribute("data-header"));
  return Object.fromEntries(headerIds.map(id => [id, el(id).value]));
}

function getState() {
  return {
    ...getSimpleState(),
    manutencoes: state.manutencoes,
    materiaisRecebidos: state.materiaisRecebidos,
    materiaisEnviados: state.materiaisEnviados,
    solicitacoesMateriais: state.solicitacoesMateriais,
    servicosPendentes: state.servicosPendentes,
    outrosAssuntos: state.outrosAssuntos,
    countTable: state.countTable
  };
}

function setSimpleState(savedState) {
  simpleIds.forEach(id => {
    if (savedState && Object.prototype.hasOwnProperty.call(savedState, id) && el(id)) {
      el(id).value = savedState[id] ?? "";
    }
  });
  if (val("supervisorSaindo") && !val("supervisorEntrando")) syncSupervisor("supervisorSaindo");
  if (val("supervisorEntrando") && !val("supervisorSaindo")) syncSupervisor("supervisorEntrando");
}

function normalizedList(listName, savedItems) {
  const config = dynamicLists[listName];
  const items = Array.isArray(savedItems) ? savedItems : [];
  const clean = items.map(item => ({ ...config.makeItem(), ...item }));
  while (clean.length < config.minItems) clean.push(config.makeItem());
  return clean;
}

function normalizedCountTable(saved) {
  const base = makeEmptyCountTable();
  if (!saved || typeof saved !== "object") return base;
  countRows.forEach(row => {
    countCols.forEach(col => {
      base[row][col] = String(saved?.[row]?.[col] ?? "");
    });
    // Preserve a saved value without assigning it to an unverified diameter.
    const legacyValue = String(saved?.[row]?.[legacyHwKey] ?? "");
    if (legacyValue.trim()) base[row][legacyHwKey] = legacyValue;
  });
  return base;
}

function setState(savedState) {
  setSimpleState(savedState || {});
  // Rascunhos antigos guardam estes textos em dois campos.
  const legacyLogistics = [savedState?.materiaisFalta, savedState?.pendenciasLogisticas]
    .map(value => String(value ?? "").trim())
    .filter(Boolean);
  el("pendenciasLogisticasMateriais").value = savedState?.pendenciasLogisticasMateriais
    ?? [...new Set(legacyLogistics)].join("\n");

  if (val("supervisorEntrando") && !val("supervisorSaindo")) syncSupervisor("supervisorEntrando");
  else if (val("supervisorSaindo") && !val("supervisorEntrando")) syncSupervisor("supervisorSaindo");
  else refreshSupervisorPicklists();

  Object.keys(dynamicLists).forEach(listName => {
    state[listName] = normalizedList(listName, savedState?.[listName]);
  });
  state.countTable = normalizedCountTable(savedState?.countTable);
  renderAllDynamic();
}

function saveState(manual = false) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(getState()));
  localStorage.setItem(HEADER_KEY, JSON.stringify(getHeaderState()));
  setDraftStatus(manual ? "Rascunho salvo manualmente." : "Rascunho salvo automaticamente.");
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveState(false), 250);
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  const header = localStorage.getItem(HEADER_KEY);
  if (saved) {
    try {
      setState(JSON.parse(saved));
      setDraftStatus("Rascunho carregado do navegador.");
      return;
    } catch (e) {}
  }
  if (header) {
    try { setSimpleState(JSON.parse(header)); } catch (e) {}
  }
  if (val("supervisorEntrando") && !val("supervisorSaindo")) syncSupervisor("supervisorEntrando");
  else if (val("supervisorSaindo") && !val("supervisorEntrando")) syncSupervisor("supervisorSaindo");
  else refreshSupervisorPicklists();
  renderAllDynamic();
  setDraftStatus("Novo rascunho iniciado.");
}

function setDraftStatus(message) {
  if (!draftStatus) return;
  draftStatus.textContent = message;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function line(label, value) {
  return `${label}: ${fallback(value)}`;
}

function bulletLines(items, formatter) {
  const lines = items
    .map(formatter)
    .map(text => text.trim())
    .filter(Boolean)
    .map(text => `• ${text}`);
  return lines.length ? lines.join("\n") : "• -";
}

function indentedBulletLines(entries) {
  const lines = entries
    .map(([label, value]) => `  - ${label}: ${fallback(value)}`);
  return lines.join("\n");
}

function renderTextItem(listName, item, index, placeholder) {
  const canRemove = state[listName].length > dynamicLists[listName].minItems;
  return `
    <div class="item-row" data-list="${listName}" data-index="${index}">
      <span class="item-bullet">•</span>
      <textarea data-field="texto" placeholder="${placeholder}">${escapeHtml(item.texto || "")}</textarea>
      <button class="btn small item-remove" type="button" ${canRemove ? "" : "disabled"}>Remover</button>
    </div>
  `;
}

function renderMaterialItem(listName, item, index) {
  const canRemove = state[listName].length > dynamicLists[listName].minItems;
  return `
    <div class="material-row" data-list="${listName}" data-index="${index}">
      <label>Data
        <input data-field="data" type="date" value="${escapeHtml(item.data || "")}" />
      </label>
      <label>Quantidade
        <input data-field="quantidade" type="text" placeholder="Ex: 20 jts" value="${escapeHtml(item.quantidade || "")}" />
      </label>
      <label>Descrição
        <input data-field="descricao" type="text" placeholder="Descrição do material" value="${escapeHtml(item.descricao || "")}" />
      </label>
      <button class="btn small item-remove" type="button" ${canRemove ? "" : "disabled"}>Remover</button>
    </div>
  `;
}

function renderDynamicLists() {
  renderingLists = true;

  el("manutencoesList").innerHTML = state.manutencoes
    .map((item, index) => renderTextItem("manutencoes", item, index, "Manutenção programada, data prevista e observação"))
    .join("");

  el("materiaisRecebidosList").innerHTML = state.materiaisRecebidos
    .map((item, index) => renderMaterialItem("materiaisRecebidos", item, index))
    .join("");

  el("materiaisEnviadosList").innerHTML = state.materiaisEnviados
    .map((item, index) => renderMaterialItem("materiaisEnviados", item, index))
    .join("");

  el("solicitacoesMateriaisList").innerHTML = state.solicitacoesMateriais
    .map((item, index) => renderMaterialItem("solicitacoesMateriais", item, index))
    .join("");

  el("servicosPendentesList").innerHTML = state.servicosPendentes
    .map((item, index) => renderTextItem("servicosPendentes", item, index, "Serviço pendente na sonda, manutenção operacional, solda, etc."))
    .join("");

  el("outrosAssuntosList").innerHTML = state.outrosAssuntos
    .map((item, index) => renderTextItem("outrosAssuntos", item, index, "Informação relevante não coberta acima"))
    .join("");

  renderingLists = false;
}

function renderCountHeadings() {
  const headingRow = el("countTableHead");
  const freeHeading = el("colunaLivreTitulo").closest("th");
  countCols.filter(col => col !== "livre").forEach(col => {
    const heading = document.createElement("th");
    heading.scope = "col";
    heading.textContent = countColLabels[col];
    headingRow.insertBefore(heading, freeHeading);
  });
}

function renderCountTable() {
  const tbody = el("countTableBody");
  tbody.innerHTML = countRows.map(row => `
    <tr data-row="${row}">
      <th scope="row">${row}</th>
      ${countCols.map(col => `
        <td><input data-count-row="${row}" data-count-col="${col}" type="text" aria-label="${escapeHtml(row + ' — ' + countColLabels[col])}" value="${escapeHtml(state.countTable[row]?.[col] ?? "")}" /></td>
      `).join("")}
    </tr>
  `).join("");
}

function renderLegacyHw() {
  const rows = countRows.filter(row => state.countTable[row][legacyHwKey]?.trim());
  el("legacyHw").hidden = rows.length === 0;
  el("legacyHwExportNotice").hidden = rows.length === 0;
  el("legacyHwList").innerHTML = rows.map(row => `
    <div class="legacy-hw-entry">
      <p><strong>${row}:</strong> <span class="legacy-hw-value">${escapeHtml(state.countTable[row][legacyHwKey])}</span></p>
      <label>Bitola HW · ${row}
        <select>
          <option value="">Selecione a bitola</option>
          ${hwCols.map(col => `<option value="${col}">${escapeHtml(countColLabels[col])}</option>`).join("")}
        </select>
      </label>
      <button class="btn small" type="button" data-reassign-hw="${row}">Mover valor</button>
    </div>
  `).join("");
}

function reassignLegacyHw(button) {
  const row = button.dataset.reassignHw;
  const col = button.closest(".legacy-hw-entry").querySelector("select").value;
  const cells = countRows.includes(row) ? state.countTable[row] : null;
  const feedback = el("legacyHwFeedback");
  if (!cells?.[legacyHwKey]?.trim()) return;
  if (!hwCols.includes(col)) {
    feedback.textContent = "Selecione a bitola do valor antigo antes de mover.";
    return;
  }
  if (cells[col].trim()) {
    feedback.textContent = `${row}: ${countColLabels[col]} já está preenchido. Nenhum valor foi alterado.`;
    return;
  }

  cells[col] = cells[legacyHwKey];
  delete cells[legacyHwKey];
  const target = el("countTableBody").querySelector(`[data-count-row="${row}"][data-count-col="${col}"]`);
  target.value = cells[col];
  renderLegacyHw();
  updatePreview(false);
  saveState();
  feedback.textContent = `${row}: valor movido para ${countColLabels[col]}.`;
  target.focus();
}

function renderAllDynamic() {
  renderDynamicLists();
  renderCountTable();
  el("legacyHwFeedback").textContent = "";
  renderLegacyHw();
  updatePreview(false);
}

function addListItem(listName) {
  state[listName].push(dynamicLists[listName].makeItem());
  renderDynamicLists();
  updatePreview();
}

function removeListItem(listName, index) {
  if (state[listName].length <= dynamicLists[listName].minItems) return;
  state[listName].splice(index, 1);
  renderDynamicLists();
  updatePreview();
}

function updateListItem(target) {
  const row = target.closest("[data-list]");
  if (!row) return;
  const listName = row.dataset.list;
  const index = Number(row.dataset.index);
  const field = target.dataset.field;
  if (!Number.isInteger(index) || !field || !state[listName]?.[index]) return;
  state[listName][index][field] = target.value;
}

function updateCountItem(target) {
  const row = target.dataset.countRow;
  const col = target.dataset.countCol;
  if (!row || !col) return;
  if (!state.countTable[row]) state.countTable[row] = {};
  state.countTable[row][col] = target.value;
}

function materialOutputLine(item) {
  const date = formatDate(item.data || "");
  const qty = (item.quantidade || "").trim();
  const desc = (item.descricao || "").trim();
  if (!item.data && !qty && !desc) return "";
  return `${date} | ${fallback(qty)} | ${fallback(desc)}`;
}

function textItemLine(item) {
  return (item.texto || "").trim();
}

function buildCountOutput() {
  const livreLabel = fallback(val("colunaLivreTitulo"), countColLabels.livre);
  const labels = { ...countColLabels, livre: livreLabel };
  const lines = [];

  countRows.forEach(row => {
    const filled = countCols
      .map(col => [labels[col], String(state.countTable[row]?.[col] ?? "").trim()])
      .filter(([, value]) => value);
    if (filled.length) {
      lines.push(`• ${row}: ${filled.map(([label, value]) => `${label}: ${value}`).join(" | ")}`);
    }
  });

  return lines.join("\n");
}

function buildOutput() {
  const periodo = `${formatDate(val("periodoInicio"))} a ${formatDate(val("periodoFim"))}`;
  const countOutput = buildCountOutput();

  return [
    "*PASSAGEM DE SERVIÇO - SUPERVISÃO DE SONDA*",
    "",
    `Sonda: ${fallback(val("sonda"))} | Período: ${periodo}`,
    `Handover: ${fallback(val("supervisorSaindo"))} > ${fallback(val("supervisorEntrando"))}`,
    "",
    "*1. Segurança*",
    `• ${line("Desvios recentes (últimos 7 dias)", val("desviosRecentes"))}`,
    `• ${line("Caça-desvios críticos em aberto", val("cacaDesviosCriticos"))}`,
    `• ${line("Incidentes / quase-acidentes", val("incidentesQuaseAcidentes"))}`,
    `• ${line("Riscos principais atuais da operação", val("riscosPrincipais"))}`,
    `• ${line("Ações de mitigação implementadas", val("acoesMitigacao"))}`,
    "",
    "*2. Equipamentos da Sonda*",
    `• ${line("Status geral da sonda", val("statusGeralSonda"))}`,
    "• Equipamentos críticos:",
    indentedBulletLines([
      ["Top Drive", val("topDrive")],
      ["Bombas de lama", val("bombasLama")],
      ["BOP", val("bop")],
      ["Sistema de sólidos", val("sistemaSolidos")],
      ["Geradores", val("geradores")]
    ]),
    `• ${line("Falhas ou restrições em andamento", val("falhasRestricoes"))}`,
    "• Manutenções programadas (próximos dias):",
    bulletLines(state.manutencoes, textItemLine),
    "",
    "*3. Pessoas e Liderança*",
    "• Pontos de atenção com equipe (acompanhamento PRONTOS):",
    indentedBulletLines([
      ["Comportamento", val("comportamento")],
      ["Segurança", val("segurancaEquipe")],
      ["Treinamento", val("treinamento")]
    ]),
    `• ${line("Trocas de equipe previstas", val("trocasEquipe"))}`,
    `• ${line("Clima operacional (avaliação do supervisor)", val("climaOperacional"))}`,
    "",
    "*4. Logística e Materiais*",
    `• ${line("Pendências logísticas e materiais críticos", val("pendenciasLogisticasMateriais"))}`,
    `• ${line("Serviços em andamento", val("servicosAndamento"))}`,
    `• ${line("Serviços programados", val("servicosProgramados"))}`,
    "",
    "*4.1 Materiais Recebidos*",
    bulletLines(state.materiaisRecebidos, materialOutputLine),
    "",
    "*4.2 Materiais Enviados*",
    bulletLines(state.materiaisEnviados, materialOutputLine),
    "",
    "*4.3 Solicitação de Materiais*",
    bulletLines(state.solicitacoesMateriais, materialOutputLine),
    "",
    "*5. Serviços Pendentes*",
    bulletLines(state.servicosPendentes, textItemLine),
    "",
    ...(countOutput ? ["*6. Contagem de Coluna da Sonda*", countOutput, ""] : []),
    "*7. Outros Assuntos Relevantes*",
    bulletLines(state.outrosAssuntos, textItemLine)
  ].join("\n");
}

function updatePreview(shouldSave = true) {
  const text = buildOutput();
  if (previewText.textContent !== text) setCopyStatus("");
  previewText.textContent = text;
  el("whatsappLink").href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  if (shouldSave) scheduleSave();
}

function buildTeamsPlainText(text) {
  return text.replace(/^\*(.+)\*$/gm, "$1");
}

function buildTeamsHtml(text) {
  const lines = text.split("\n");
  const htmlLines = lines.map(rawLine => {
    const lineText = rawLine.replace(/^\*(.+)\*$/, "$1");
    const escaped = escapeHtml(lineText);

    if (!rawLine.trim()) return "<br>";
    if (/^\*.+\*$/.test(rawLine.trim())) {
      return `<div><strong>${escaped}</strong></div>`;
    }
    return `<div>${escaped}</div>`;
  });

  return `<!doctype html><html><body>${htmlLines.join("")}</body></html>`;
}

function setCopyStatus(message, isError = false) {
  copyStatus.textContent = message;
  copyStatus.dataset.error = String(isError);
}

function copyLegacy(text) {
  const previousFocus = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.position = "fixed";
  field.style.left = "-9999px";
  document.body.appendChild(field);
  try {
    field.select();
    field.setSelectionRange(0, text.length);
    return document.execCommand("copy") === true;
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

async function copyPlain(text, snapshot) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return previewText.textContent === snapshot && copyLegacy(text);
  }
}

function selectPreviewText() {
  previewText.focus();
  const range = document.createRange();
  range.selectNodeContents(previewText);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

async function copyReport(forTeams) {
  if (copying) return;
  copying = true;
  const snapshot = previewText.textContent;
  const buttons = [el("copyBtn"), el("copyTeamsBtn")];
  buttons.forEach(button => { button.disabled = true; });
  setCopyStatus("Copiando texto…");
  let rich = false;
  let copied = false;
  try {
    const plain = forTeams ? buildTeamsPlainText(snapshot) : snapshot;
    if (forTeams && window.ClipboardItem && navigator.clipboard?.write) {
      try {
        await navigator.clipboard.write([new ClipboardItem({
          "text/html": new Blob([buildTeamsHtml(snapshot)], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" })
        })]);
        rich = true;
        copied = true;
      } catch {
        // The browser may support plain text even if it refuses formatted clipboard data.
      }
    }
    if (!copied && previewText.textContent === snapshot) copied = await copyPlain(plain, snapshot);
    if (previewText.textContent !== snapshot) {
      setCopyStatus("O texto mudou durante a cópia. Copie novamente antes de colar.", true);
    } else if (copied) {
      setCopyStatus(rich ? "Texto copiado para Teams com negrito." : forTeams
        ? "Texto copiado para Teams sem formatação."
        : "Texto copiado.");
    } else {
      selectPreviewText();
      setCopyStatus("A cópia automática não foi possível. O texto da prévia está selecionado para copiar manualmente.", true);
    }
  } finally {
    copying = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}

function clearHeader() {
  simpleIds.filter(id => el(id).hasAttribute("data-header")).forEach(id => el(id).value = "");
  refreshSupervisorPicklists();
  updatePreview();
}

function clearData() {
  simpleIds.filter(id => !el(id).hasAttribute("data-header")).forEach(id => el(id).value = "");
  Object.keys(dynamicLists).forEach(listName => {
    state[listName] = [];
    while (state[listName].length < dynamicLists[listName].minItems) {
      state[listName].push(dynamicLists[listName].makeItem());
    }
  });
  state.countTable = makeEmptyCountTable();
  renderAllDynamic();
  updatePreview();
}

function clearAll() {
  const ok = confirm("Limpar tudo e apagar o rascunho salvo neste navegador?");
  if (!ok) return;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(HEADER_KEY);
  simpleIds.forEach(id => el(id).value = "");
  refreshSupervisorPicklists();
  clearData();
  setDraftStatus("Rascunho apagado.");
}

function exportDraft() {
  const payload = {
    app: "passagem_servico_supervisao_sonda",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: getState(),
    outputText: buildOutput()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `passagem_servico_supervisao_${slugDate()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  setDraftStatus("Rascunho exportado em JSON.");
}

async function importDraftFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const imported = JSON.parse(text);
    const data = imported?.data || imported;
    if (!data || typeof data !== "object") throw new Error("Formato inválido");
    setState(data);
    saveState(true);
    updatePreview(false);
    setDraftStatus("Rascunho importado com sucesso.");
  } catch (error) {
    alert("Erro ao importar rascunho. Verifique se o arquivo é um JSON válido exportado por este formulário.");
  } finally {
    el("importDraftInput").value = "";
  }
}

form.addEventListener("input", event => {
  if (renderingLists) return;
  const target = event.target;
  if (target.dataset.field) updateListItem(target);
  if (target.dataset.countRow) updateCountItem(target);
  updatePreview();
});

form.addEventListener("change", event => {
  const target = event.target;
  if (target.id === "supervisorSaindo") syncSupervisor("supervisorSaindo");
  if (target.id === "supervisorEntrando") syncSupervisor("supervisorEntrando");
  if (target.dataset.field) updateListItem(target);
  if (target.dataset.countRow) updateCountItem(target);
  updatePreview();
});

form.addEventListener("click", event => {
  const reassignBtn = event.target.closest("[data-reassign-hw]");
  if (reassignBtn) {
    reassignLegacyHw(reassignBtn);
    return;
  }
  const removeBtn = event.target.closest(".item-remove");
  if (!removeBtn) return;
  const row = removeBtn.closest("[data-list]");
  if (!row) return;
  removeListItem(row.dataset.list, Number(row.dataset.index));
});

el("addManutencaoBtn").addEventListener("click", () => addListItem("manutencoes"));
el("addMaterialRecebidoBtn").addEventListener("click", () => addListItem("materiaisRecebidos"));
el("addMaterialEnviadoBtn").addEventListener("click", () => addListItem("materiaisEnviados"));
el("addSolicitacaoMaterialBtn").addEventListener("click", () => addListItem("solicitacoesMateriais"));
el("addServicoPendenteBtn").addEventListener("click", () => addListItem("servicosPendentes"));
el("addOutroAssuntoBtn").addEventListener("click", () => addListItem("outrosAssuntos"));

el("copyBtn").addEventListener("click", () => copyReport(false));
el("copyTeamsBtn").addEventListener("click", () => copyReport(true));
el("saveDraftBtn").addEventListener("click", () => saveState(true));
el("exportDraftBtn").addEventListener("click", exportDraft);
el("importDraftBtn").addEventListener("click", () => el("importDraftInput").click());
el("importDraftInput").addEventListener("change", event => importDraftFile(event.target.files[0]));
el("clearHeaderBtn").addEventListener("click", clearHeader);
el("clearDataBtn").addEventListener("click", clearData);
el("clearAllBtn").addEventListener("click", clearAll);

renderCountHeadings();
refreshSupervisorPicklists();
loadState();
updatePreview(false);
