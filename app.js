const INE_BASE = "https://servicios." + "ine.es/wstempus/js/ES";
const FACTOR_PESETA = 166.386;

const MESES = { 1: "Enero", 2: "Febrero", 3: "Marzo", 4: "Abril", 5: "Mayo", 6: "Junio", 7: "Julio", 8: "Agosto", 9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre" };
const MESES_CORTOS = { 1: "Ene", 2: "Feb", 3: "Mar", 4: "Abr", 5: "May", 6: "Jun", 7: "Jul", 8: "Ago", 9: "Sep", 10: "Oct", 11: "Nov", 12: "Dic" };

const REFERENCIAS_EPOCA = {
  1960: "En los años 60, el salario medio rondaba las 3.500 - 6.000 ptas./mes y un café costaba unas 3 pesetas.",
  1970: "En los años 70, un piso medio costaba entre 500.000 y 1,5 millones de pesetas y una entrada de cine unas 40 pesetas.",
  1980: "En los años 80, el salario medio en España rondaba las 65.000 - 110.000 ptas./mes y un Seat Ibiza nuevo costaba unas 850.000 pesetas.",
  1990: "En los años 90, el sueldo medio estaba entre 140.000 y 190.000 ptas./mes y un menú del día costaba unas 900 pesetas.",
  2000: "Al llegar el Euro (2002), un café costaba unos 0,75 € (125 ptas.) y el salario medio rondaba los 1.400 € mensuales.",
  2010: "En la década de 2010, la inflación fue muy baja e incluso negativa algunos años; el salario medio rondaba los 1.850 € brutos/mes.",
  2020: "En los años 2020, el repunte energético de 2021-2022 provocó la mayor subida acumulada de precios desde los años 80."
};

let ultimoIPC = 3.5;
let ultimosDatosAsc = [];
let puntosGraficoPrincipal = [];
let mapaIndicesHistoricos = {};
let ultimoIndiceDisponible = null;
let modoHistorico = "pasado-a-hoy";
let ultimoResumenCopiable = "";

const amountInput = document.getElementById("amount");
const amountPreviewEl = document.getElementById("amount-preview");
const statusBadge = document.getElementById("status-badge");
const lossValueEl = document.getElementById("loss-value");
const realValueEl = document.getElementById("real-value");
const netValueEl = document.getElementById("net-value");
const netRateEl = document.getElementById("net-rate");
const grossValueEl = document.getElementById("gross-value");
const grossRateEl = document.getElementById("gross-rate");
const taxInfoEl = document.getElementById("tax-info");
const taxDetailEl = document.getElementById("tax-detail");

const futureYearsInput = document.getElementById("future-years");
const futureYearsLabelEl = document.getElementById("future-years-label");
const futureRealValueEl = document.getElementById("future-real-value");
const futureDetailEl = document.getElementById("future-detail");
const presetBtns = document.querySelectorAll(".preset-btn");

const btnToggleHist = document.getElementById("btn-toggle-historico");
const panelHist = document.getElementById("panel-historico");
const histStatusEl = document.getElementById("hist-status");
const btnModoPasadoHoy = document.getElementById("btn-modo-pasado-hoy");
const btnModoHoyPasado = document.getElementById("btn-modo-hoy-pasado");
const histCantidadEl = document.getElementById("hist-cantidad");
const histCantidadPreviewEl = document.getElementById("hist-cantidad-preview");
const histMonedaWrapperEl = document.getElementById("hist-moneda-wrapper");
const histMonedaEl = document.getElementById("hist-moneda");
const histMesEl = document.getElementById("hist-mes");
const histAnioEl = document.getElementById("hist-anio");
const histResultLabelEl = document.getElementById("hist-result-label");
const histResultadoEl = document.getElementById("hist-resultado");
const histDetalleEl = document.getElementById("hist-detalle");
const histContextoEl = document.getElementById("hist-contexto");
const btnCopiarHist = document.getElementById("btn-copiar-hist");
const chartTooltipEl = document.getElementById("chart-tooltip");
function formatEuro(num) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
}

function formatMiles(num) {
  return new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(num);
}

function formatPesetas(num) {
  return new Intl.NumberFormat("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(num) + " ptas.";
}

function sanitizarNumero(val, max = 1e12) {
  const num = parseFloat(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(num, max);
}

async function fetchConTimeout(url, ms = 6500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

function calcularBrutoDesdeNeto(netoDeseado) {
  if (netoDeseado <= 0) return { bruto: 0, impuestos: 0, tipoMaximo: 19 };
  const tramos = [{ limiteBruto: 6000, tipo: 0.19 }, { limiteBruto: 44000, tipo: 0.21 }, { limiteBruto: 150000, tipo: 0.23 }, { limiteBruto: 100000, tipo: 0.27 }, { limiteBruto: Infinity, tipo: 0.30 }];
  let netoRestante = netoDeseado, brutoTotal = 0, tipoAplicado = 19;
  for (const tramo of tramos) {
    const netoMaximoTramo = tramo.limiteBruto * (1 - tramo.tipo);
    tipoAplicado = Math.round(tramo.tipo * 100);
    if (netoRestante <= netoMaximoTramo) { brutoTotal += netoRestante / (1 - tramo.tipo); break; }
    brutoTotal += tramo.limiteBruto;
    netoRestante -= netoMaximoTramo;
  }
  return { bruto: brutoTotal, impuestos: brutoTotal - netoDeseado, tipoMaximo: tipoAplicado };
}

function calcularProyeccionFutura(capital, tasaAnual) {
  if (!futureYearsInput) return;
  const anios = parseInt(futureYearsInput.value, 10) || 10;
  futureYearsLabelEl.textContent = anios === 1 ? "1 año" : `${anios} años`;
  presetBtns.forEach(b => b.classList.toggle("active", parseInt(b.dataset.years, 10) === anios));

  const factor = Math.pow(1 + tasaAnual, anios);
  const valorFuturoReal = factor > 0 ? capital / factor : capital;
  const perdidaAcumulada = capital - valorFuturoReal;
  const pctPerdida = capital > 0 ? (perdidaAcumulada / capital) * 100 : 0;

  futureRealValueEl.textContent = `${formatEuro(valorFuturoReal)} (-${pctPerdida.toFixed(1).replace(".", ",")}%)`;
  futureDetailEl.textContent = `Manteniendo un IPC del ${ultimoIPC.toFixed(1).replace(".", ",")} % anual, tus ${formatEuro(capital)} perderían ${formatEuro(perdidaAcumulada)} de capacidad de compra en ${anios} ${anios === 1 ? "año" : "años"}.`;
}

function calcular() {
  const capital = sanitizarNumero(amountInput.value);
  if (amountPreviewEl) amountPreviewEl.textContent = `Has introducido: ${formatMiles(capital)} €`;

  const tasa = ultimoIPC / 100;
  const valorReal = capital / (1 + tasa);
  const perdidaPoderAdquisitivo = capital - valorReal;
  const gananciaNetaNecesaria = capital * tasa;
  const fiscal = calcularBrutoDesdeNeto(gananciaNetaNecesaria);
  const taeBrutaNecesaria = capital > 0 ? (fiscal.bruto / capital) * 100 : 0;

  lossValueEl.textContent = `-${formatEuro(perdidaPoderAdquisitivo)}`;
  realValueEl.textContent = `Con tus ${formatEuro(capital)} actuales, puedes comprar lo mismo que comprabas hace un año con ${formatEuro(valorReal)}`;
  netValueEl.textContent = `+${formatEuro(gananciaNetaNecesaria)}`;
  netRateEl.textContent = `Equivale al IPC actual: ${ultimoIPC.toFixed(1).replace(".", ",")} %`;
  grossValueEl.textContent = `+${formatEuro(fiscal.bruto)}`;
  grossRateEl.textContent = `Exige un ${taeBrutaNecesaria.toFixed(2).replace(".", ",")} % TAE bruto`;
  taxInfoEl.textContent = `Tramo marginal IRPF: ${fiscal.tipoMaximo}%`;
  taxDetailEl.textContent = `De esos ${formatEuro(fiscal.bruto)}, Hacienda se quedará ${formatEuro(fiscal.impuestos)} en impuestos y te quedarán ${formatEuro(gananciaNetaNecesaria)} limpios para empatar con la inflación.`;

  calcularProyeccionFutura(capital, tasa);
}
function actualizarURL(cantidad, mes, anio, moneda, modo) {
  try {
    const params = new URLSearchParams(window.location.search);
    params.set("c", cantidad);
    params.set("m", mes);
    params.set("y", anio);
    params.set("cur", moneda);
    params.set("mode", modo);
    window.history.replaceState({}, "", `${window.location.pathname}?${params.toString()}`);
  } catch (_) {}
}

function obtenerContextoEpoca(anio) {
  const decada = Math.floor(anio / 10) * 10;
  const clave = decada < 1960 ? 1960 : (decada > 2020 ? 2020 : decada);
  return REFERENCIAS_EPOCA[clave] || REFERENCIAS_EPOCA[1980];
}

function dibujarGraficoHistorico(anioInicio, mesInicio) {
  const canvas = document.getElementById("hist-chart");
  if (!canvas || !ultimoIndiceDisponible) return;

  const serie = [];
  const ordenInicio = anioInicio * 100 + mesInicio;
  Object.values(mapaIndicesHistoricos).forEach(item => {
    if (item.orden >= ordenInicio) serie.push(item);
  });
  serie.sort((a, b) => a.orden - b.orden);
  if (serie.length < 2) return;

  const wrapper = canvas.parentElement;
  const width = wrapper.clientWidth || 560;
  const height = wrapper.clientHeight || 150;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const baseVal = serie[0].valor || 1;
  const multiplicadores = serie.map(s => s.valor / baseVal);
  const minVal = Math.min(...multiplicadores);
  const maxVal = Math.max(...multiplicadores);
  const rango = maxVal - minVal || 0.1;

  const padLeft = 44, padRight = 14, padTop = 14, padBottom = 22;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1;
  [0, 0.5, 1].forEach(pos => {
    const y = padTop + plotH - plotH * pos;
    ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(width - padRight, y); ctx.stroke();
    const mult = minVal + rango * pos;
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`x${mult.toFixed(1).replace(".", ",")}`, padLeft - 6, y);
  });

  const puntos = serie.map((s, idx) => ({
    x: padLeft + (plotW * idx) / (serie.length - 1),
    y: padTop + plotH - (((s.valor / baseVal) - minVal) / rango) * plotH
  }));

  ctx.beginPath();
  ctx.moveTo(puntos[0].x, padTop + plotH);
  puntos.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(puntos[puntos.length - 1].x, padTop + plotH);
  ctx.closePath();
  ctx.fillStyle = "rgba(52, 211, 153, 0.14)";
  ctx.fill();

  ctx.beginPath();
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2;
  puntos.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(String(anioInicio), padLeft, padTop + plotH + 13);
  ctx.textAlign = "right";
  ctx.fillText(String(ultimoIndiceDisponible.anio), width - padRight, padTop + plotH + 13);
}
function calcularHistorico() {
  if (!histResultadoEl || !histMesEl || !histAnioEl) return;
  const cantidad = sanitizarNumero(histCantidadEl.value);
  const mes = parseInt(histMesEl.value, 10);
  const anio = parseInt(histAnioEl.value, 10);
  const esAnteriorEuro = anio < 2002;

  if (modoHistorico === "pasado-a-hoy" && esAnteriorEuro) {
    histMonedaWrapperEl.style.display = "block";
  } else {
    histMonedaWrapperEl.style.display = "none";
    if (!esAnteriorEuro) histMonedaEl.value = "EUR";
  }

  const moneda = esAnteriorEuro ? histMonedaEl.value : "EUR";
  const unidadPreview = (modoHistorico === "pasado-a-hoy" && moneda === "ESP") ? "ptas." : "€";
  if (histCantidadPreviewEl) {
    histCantidadPreviewEl.textContent = `Has introducido: ${formatMiles(cantidad)} ${unidadPreview}`;
  }

  histResultLabelEl.textContent = modoHistorico === "pasado-a-hoy"
    ? "Valor equivalente en la actualidad (último dato actualizado):"
    : `Valor equivalente en ${MESES[mes]} de ${anio}:`;

  if (!ultimoIndiceDisponible) { histResultadoEl.textContent = "Cargando índices..."; return; }

  const datoPasado = mapaIndicesHistoricos[`${anio}-${mes}`];
  if (!datoPasado) {
    histResultadoEl.textContent = "Fecha no disponible";
    histDetalleEl.textContent = `El INE no dispone de datos para ${MESES[mes]} de ${anio} (serie disponible hasta ${ultimoIndiceDisponible.etiqueta}, último valor actualizado).`;
    return;
  }

  const ratioInflacion = ultimoIndiceDisponible.valor / datoPasado.valor;
  const variacionPorcentual = (ratioInflacion - 1) * 100;

  if (modoHistorico === "pasado-a-hoy") {
    const eurosEnPasado = moneda === "ESP" ? cantidad / FACTOR_PESETA : cantidad;
    const eurosHoy = eurosEnPasado * ratioInflacion;
    const textoOrigen = moneda === "ESP" ? `${formatPesetas(cantidad)} (${formatEuro(eurosEnPasado)})` : formatEuro(cantidad);

    histResultadoEl.textContent = formatEuro(eurosHoy);
    histDetalleEl.textContent = `${textoOrigen} en ${MESES[mes]} de ${anio} equivalen hoy (${ultimoIndiceDisponible.etiqueta}, último valor actualizado por el INE) a ${formatEuro(eurosHoy)}. Variación acumulada del IPC: ${variacionPorcentual >= 0 ? "+" : ""}${variacionPorcentual.toFixed(1).replace(".", ",")}%.`;
    ultimoResumenCopiable = `💰 ${textoOrigen} en ${MESES[mes]} de ${anio} equivalen hoy (${ultimoIndiceDisponible.etiqueta}) a ${formatEuro(eurosHoy)} según el IPC oficial del INE (+${variacionPorcentual.toFixed(1).replace(".", ",")}%).`;
  } else {
    const eurosEnPasado = cantidad / ratioInflacion;
    let textoDestino = "";
    if (esAnteriorEuro) {
      const pesetasEnPasado = eurosEnPasado * FACTOR_PESETA;
      textoDestino = `${formatPesetas(pesetasEnPasado)} (${formatEuro(eurosEnPasado)})`;
    } else {
      textoDestino = formatEuro(eurosEnPasado);
    }
    histResultadoEl.textContent = textoDestino;
    histDetalleEl.textContent = `${formatEuro(cantidad)} de hoy (${ultimoIndiceDisponible.etiqueta}, último valor actualizado por el INE) tenían el mismo poder de compra que esa cantidad en ${MESES[mes]} de ${anio}.`;
    ultimoResumenCopiable = `💰 ${formatEuro(cantidad)} de hoy (${ultimoIndiceDisponible.etiqueta}) equivalían a ${textoDestino} en ${MESES[mes]} de ${anio} según el IPC oficial del INE.`;
  }

  if (histContextoEl) histContextoEl.textContent = `💡 Contexto (${anio}): ${obtenerContextoEpoca(anio)}`;
  dibujarGraficoHistorico(anio, mes);
  actualizarURL(cantidad, mes, anio, moneda, modoHistorico);
}

function extraerPeriodo(item) {
  if (item.Anyo && item.FK_Periodo && MESES[item.FK_Periodo]) {
    return { mesNum: item.FK_Periodo, mes: MESES[item.FK_Periodo], mesCorto: `${MESES_CORTOS[item.FK_Periodo]} ${String(item.Anyo).slice(-2)}`, anio: item.Anyo, orden: item.Anyo * 100 + item.FK_Periodo };
  }
  const fecha = new Date(item.Fecha + 43200000);
  const m = fecha.getUTCMonth() + 1;
  const y = fecha.getUTCFullYear();
  return { mesNum: m, mes: MESES[m], mesCorto: `${MESES_CORTOS[m]} ${String(y).slice(-2)}`, anio: y, orden: y * 100 + m };
}
function dibujarGraficoNativo(datos) {
  const canvas = document.getElementById("ipc-chart");
  if (!canvas || datos.length === 0) return;

  const wrapper = canvas.parentElement;
  const width = wrapper.clientWidth || 600;
  const height = wrapper.clientHeight || 240;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const padLeft = 40, padRight = 16, padTop = 24, padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const valores = datos.map(d => d.Valor);
  const minVal = Math.max(0, Math.floor(Math.min(...valores) - 0.5));
  const maxVal = Math.ceil(Math.max(...valores) + 0.5);
  const rango = maxVal - minVal || 1;

  ctx.clearRect(0, 0, width, height);
  ctx.font = "11px sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let i = 0; i <= 4; i++) {
    const val = minVal + (rango * i) / 4;
    const y = padTop + plotH - (plotH * i) / 4;
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(width - padRight, y); ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(val.toFixed(1).replace(".", ",") + "%", padLeft - 6, y);
  }

  puntosGraficoPrincipal = datos.map((d, idx) => ({
    x: padLeft + (plotW * idx) / (datos.length - 1 || 1),
    y: padTop + plotH - ((d.Valor - minVal) / rango) * plotH,
    val: d.Valor,
    label: d.infoPeriodo.mesCorto,
    fullLabel: `${d.infoPeriodo.mes} ${d.infoPeriodo.anio}`
  }));

  ctx.beginPath();
  ctx.moveTo(puntosGraficoPrincipal[0].x, padTop + plotH);
  puntosGraficoPrincipal.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(puntosGraficoPrincipal[puntosGraficoPrincipal.length - 1].x, padTop + plotH);
  ctx.closePath();
  ctx.fillStyle = "rgba(248, 113, 113, 0.10)";
  ctx.fill();

  ctx.beginPath();
  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  puntosGraficoPrincipal.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.stroke();

  ctx.textAlign = "center";
  puntosGraficoPrincipal.forEach((p, idx) => {
    ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fillStyle = "#f87171"; ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#f8fafc"; ctx.font = "bold 10px sans-serif"; ctx.fillText(p.val.toFixed(1).replace(".", ","), p.x, p.y - 10);
    if (width >= 480 || idx % 2 === 0 || idx === puntosGraficoPrincipal.length - 1) {
      ctx.fillStyle = "#94a3b8"; ctx.font = "10px sans-serif"; ctx.fillText(p.label, p.x, padTop + plotH + 16);
    }
  });
}

function seleccionarSerieIndice(series) {
  return series.find(s =>
    s.Nombre &&
    s.Nombre.toLowerCase().includes("general") &&
    (s.Nombre.toLowerCase().includes("índice") || s.Nombre.toLowerCase().includes("indice")) &&
    !s.Nombre.toLowerCase().includes("variación") &&
    !s.Nombre.toLowerCase().includes("subyacente") &&
    !s.Nombre.toLowerCase().includes("impuestos")
  ) || series.find(s =>
    s.Nombre &&
    s.Nombre.toLowerCase().includes("general") &&
    !s.Nombre.toLowerCase().includes("variación") &&
    !s.Nombre.toLowerCase().includes("subyacente")
  ) || series[0];
}
async function cargarHistoricoINE(listaTablas) {
  try {
    const candidatas = listaTablas.filter(t =>
      t.Nombre && t.Nombre.toLowerCase().includes("1961") &&
      (t.Nombre.toLowerCase().includes("índice") || t.Nombre.toLowerCase().includes("indice")) &&
      !t.Nombre.toLowerCase().includes("tasa") && !t.Nombre.toLowerCase().includes("variación")
    );
    const idsProbar = [...new Set([...candidatas.map(t => t.Id), 24077])];
    let cargadoDesde1961 = false;

    for (const idTabla of idsProbar) {
      try {
        const resHist = await fetchConTimeout(`${INE_BASE}/DATOS_TABLA/${idTabla}?date=19610101:20351231&det=2`);
        if (!resHist.ok) continue;
        const serieIndice = seleccionarSerieIndice(await resHist.json());
        if (!serieIndice || !serieIndice.Data || serieIndice.Data.length === 0) continue;

        const mapaTemp = {};
        let minAnioTemp = 9999, maxAnioTemp = 0, maxOrdenTemp = 0, ultimoTemp = null;
        serieIndice.Data.forEach(d => {
          if (d.Valor === null || d.Valor === undefined) return;
          const p = extraerPeriodo(d);
          mapaTemp[`${p.anio}-${p.mesNum}`] = { valor: d.Valor, etiqueta: `${p.mes} ${p.anio}`, anio: p.anio, orden: p.orden };
          if (p.orden > maxOrdenTemp) { maxOrdenTemp = p.orden; ultimoTemp = { valor: d.Valor, etiqueta: `${p.mes} ${p.anio}`, anio: p.anio }; }
          if (p.anio < minAnioTemp) minAnioTemp = p.anio;
          if (p.anio > maxAnioTemp) maxAnioTemp = p.anio;
        });

        if (minAnioTemp <= 1962 && maxAnioTemp >= 2024) {
          mapaIndicesHistoricos = mapaTemp;
          ultimoIndiceDisponible = ultimoTemp;
          cargadoDesde1961 = true;
          break;
        }
      } catch (_) {}
    }

    if (!cargadoDesde1961) {
      const tablasModernas = listaTablas.filter(t => t.Nombre && t.Nombre.toLowerCase().includes("índices nacionales: general") && !t.Nombre.toLowerCase().includes("1961")).sort((a, b) => b.Id - a.Id);
      const idModerna = tablasModernas[0] ? tablasModernas[0].Id : 76123;
      const [resMod, resAnt] = await Promise.all([
        fetchConTimeout(`${INE_BASE}/DATOS_TABLA/${idModerna}?date=20010101:20351231&det=2`),
        fetchConTimeout(`${INE_BASE}/DATOS_TABLA/268?date=19610101:20021231&det=2`)
      ]);
      if (!resMod.ok || !resAnt.ok) throw new Error("Error empalme");

      const serieMod = seleccionarSerieIndice(await resMod.json());
      const serieAnt = seleccionarSerieIndice(await resAnt.json());
      const mapaMod = {}, mapaAnt = {};
      let maxOrdenMod = 0;

      serieMod.Data.forEach(d => {
        if (d.Valor === null || d.Valor === undefined) return;
        const p = extraerPeriodo(d);
        mapaMod[`${p.anio}-${p.mesNum}`] = { valor: d.Valor, etiqueta: `${p.mes} ${p.anio}`, anio: p.anio, orden: p.orden };
        if (p.orden > maxOrdenMod) { maxOrdenMod = p.orden; ultimoIndiceDisponible = { valor: d.Valor, etiqueta: `${p.mes} ${p.anio}`, anio: p.anio }; }
      });
      serieAnt.Data.forEach(d => {
        if (d.Valor === null || d.Valor === undefined) return;
        const p = extraerPeriodo(d);
        mapaAnt[`${p.anio}-${p.mesNum}`] = { valor: d.Valor, etiqueta: `${p.mes} ${p.anio}`, anio: p.anio, orden: p.orden };
      });

      const refMod = mapaMod["2002-1"] || mapaMod["2001-12"];
      const refAnt = mapaAnt["2001-12"] || mapaAnt["2001-11"];
      const factorEnlace = (refMod && refAnt) ? (refMod.valor / refAnt.valor) : 1;

      mapaIndicesHistoricos = { ...mapaMod };
      Object.entries(mapaAnt).forEach(([clave, dato]) => {
        if (!mapaIndicesHistoricos[clave]) {
          mapaIndicesHistoricos[clave] = { valor: dato.valor * factorEnlace, etiqueta: dato.etiqueta, anio: dato.anio, orden: dato.orden };
        }
      });
    }

    let minAnio = 9999, maxAnio = 0;
    Object.keys(mapaIndicesHistoricos).forEach(clave => {
      const y = parseInt(clave.split("-")[0], 10);
      if (y < minAnio) minAnio = y;
      if (y > maxAnio) maxAnio = y;
    });

    const params = new URLSearchParams(window.location.search);
    const anioURL = parseInt(params.get("y"), 10);
    const mesURL = parseInt(params.get("m"), 10);
    const cantURL = sanitizarNumero(params.get("c"));
    const curURL = params.get("cur");
    const modeURL = params.get("mode");

    if (histAnioEl && minAnio <= maxAnio) {
      histAnioEl.innerHTML = "";
      const anioSeleccionado = (anioURL >= minAnio && anioURL <= maxAnio) ? anioURL : 1985;
      for (let y = maxAnio; y >= minAnio; y--) {
        const opt = document.createElement("option");
        opt.value = y;
        opt.textContent = y;
        if (y === anioSeleccionado) opt.selected = true;
        histAnioEl.appendChild(opt);
      }
    }

    if (mesURL >= 1 && mesURL <= 12 && histMesEl) histMesEl.value = String(mesURL);
    if (params.has("c") && histCantidadEl) histCantidadEl.value = cantURL;
    if ((curURL === "ESP" || curURL === "EUR") && histMonedaEl) histMonedaEl.value = curURL;
    if (modeURL === "hoy-a-pasado" && btnModoHoyPasado) {
      modoHistorico = "hoy-a-pasado";
      btnModoHoyPasado.classList.add("active");
      btnModoPasadoHoy.classList.remove("active");
    }
    if (histStatusEl && ultimoIndiceDisponible) {
      histStatusEl.textContent = `Ene ${minAnio} – ${ultimoIndiceDisponible.etiqueta} (último actualizado)`;
    }
    calcularHistorico();
  } catch (err) {
    if (histStatusEl) histStatusEl.textContent = "Error cargando serie histórica";
  }
}
async function cargarDatosINE() {
  try {
    const resTablas = await fetchConTimeout(INE_BASE + "/TABLAS_OPERACION/IPC");
    if (!resTablas.ok) throw new Error("Error catálogo INE");
    const listaTablas = await resTablas.json();
    const tablasNacionales = listaTablas.filter(t => t.Nombre && t.Nombre.toLowerCase().includes("índices nacionales: general")).sort((a, b) => b.Id - a.Id);
    const idTablaActual = tablasNacionales[0] ? tablasNacionales[0].Id : 76123;

    const resDatos = await fetchConTimeout(INE_BASE + "/DATOS_TABLA/" + idTablaActual + "?nult=12&det=2");
    if (!resDatos.ok) throw new Error("Error tabla INE");
    const series = await resDatos.json();
    const serieGeneral = series.find(s => s.Nombre && s.Nombre.toLowerCase().includes("general") && s.Nombre.toLowerCase().includes("variación anual") && !s.Nombre.toLowerCase().includes("subyacente")) || series[0];
    if (!serieGeneral || !serieGeneral.Data) throw new Error("Serie no encontrada");

    const datosDesc = serieGeneral.Data.map(d => ({ ...d, infoPeriodo: extraerPeriodo(d) })).sort((a, b) => b.infoPeriodo.orden - a.infoPeriodo.orden);
    if (datosDesc[0]) {
      ultimoIPC = datosDesc[0].Valor;
      const p = datosDesc[0].infoPeriodo;
      statusBadge.textContent = `Dato oficial INE: ${ultimoIPC.toFixed(1).replace(".", ",")}% (${p.mes} ${p.anio}, último valor actualizado)`;
      statusBadge.className = "badge ok";
    }

    calcular();
    ultimosDatosAsc = [...datosDesc].reverse();
    dibujarGraficoNativo(ultimosDatosAsc);
    await cargarHistoricoINE(listaTablas);
  } catch (error) {
    statusBadge.textContent = "Sin conexión con el INE (mostrando último dato conocido: 3,5%)";
    statusBadge.className = "badge error";
    calcular();
  }
}

const canvasPrincipal = document.getElementById("ipc-chart");
if (canvasPrincipal && chartTooltipEl) {
  const manejarHoverGrafico = (clientX) => {
    if (puntosGraficoPrincipal.length === 0) return;
    const rect = canvasPrincipal.getBoundingClientRect();
    const x = clientX - rect.left;
    let cercano = puntosGraficoPrincipal[0], distMin = Math.abs(x - cercano.x);
    puntosGraficoPrincipal.forEach(p => { const dist = Math.abs(x - p.x); if (dist < distMin) { distMin = dist; cercano = p; } });
    if (distMin <= 45) {
      chartTooltipEl.textContent = `${cercano.fullLabel}: ${cercano.val.toFixed(1).replace(".", ",")}%`;
      chartTooltipEl.style.left = `${cercano.x}px`;
      chartTooltipEl.style.top = `${cercano.y}px`;
      chartTooltipEl.classList.remove("hidden");
    } else { chartTooltipEl.classList.add("hidden"); }
  };
  canvasPrincipal.addEventListener("mousemove", e => manejarHoverGrafico(e.clientX));
  canvasPrincipal.addEventListener("touchstart", e => { if (e.touches[0]) manejarHoverGrafico(e.touches[0].clientX); }, { passive: true });
  canvasPrincipal.addEventListener("mouseleave", () => chartTooltipEl.classList.add("hidden"));
}

window.addEventListener("resize", () => {
  dibujarGraficoNativo(ultimosDatosAsc);
  if (panelHist && !panelHist.classList.contains("hidden") && histAnioEl && histMesEl) {
    dibujarGraficoHistorico(parseInt(histAnioEl.value, 10), parseInt(histMesEl.value, 10));
  }
});

amountInput.addEventListener("input", calcular);
if (futureYearsInput) {
  futureYearsInput.addEventListener("input", calcular);
  presetBtns.forEach(btn => btn.addEventListener("click", () => { futureYearsInput.value = btn.dataset.years; calcular(); }));
}
if (btnToggleHist && panelHist) {
  btnToggleHist.addEventListener("click", () => {
    panelHist.classList.toggle("hidden");
    const abierto = !panelHist.classList.contains("hidden");
    btnToggleHist.classList.toggle("active-toggle", abierto);
    btnToggleHist.textContent = abierto ? "🔼 Ocultar calculadora histórica" : "⏳ Calcular equivalencia histórica (desde 1961)";
    if (abierto) calcularHistorico();
  });
}
if (btnModoPasadoHoy && btnModoHoyPasado) {
  btnModoPasadoHoy.addEventListener("click", () => { modoHistorico = "pasado-a-hoy"; btnModoPasadoHoy.classList.add("active"); btnModoHoyPasado.classList.remove("active"); calcularHistorico(); });
  btnModoHoyPasado.addEventListener("click", () => { modoHistorico = "hoy-a-pasado"; btnModoHoyPasado.classList.add("active"); btnModoPasadoHoy.classList.remove("active"); calcularHistorico(); });
}
if (btnCopiarHist) {
  btnCopiarHist.addEventListener("click", async () => {
    if (!ultimoResumenCopiable) return;
    try {
      await navigator.clipboard.writeText(`${ultimoResumenCopiable}\nCompruébalo aquí: ${window.location.href}`);
      btnCopiarHist.textContent = "✅ ¡Copiado!";
      btnCopiarHist.classList.add("copied");
      setTimeout(() => { btnCopiarHist.textContent = "📋 Copiar resultado"; btnCopiarHist.classList.remove("copied"); }, 2200);
    } catch (_) {}
  });
}
[histCantidadEl, histMonedaEl, histMesEl, histAnioEl].forEach(el => {
  if (el) { el.addEventListener("input", calcularHistorico); el.addEventListener("change", calcularHistorico); }
});

cargarDatosINE();
