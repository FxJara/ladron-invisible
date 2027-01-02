const INE_BASE = "https://servicios." + "ine.es/wstempus/js/ES";
const FACTOR_PESETA = 166.386;

const MESES = { 1: "Enero", 2: "Febrero", 3: "Marzo", 4: "Abril", 5: "Mayo", 6: "Junio", 7: "Julio", 8: "Agosto", 9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre" };
const MESES_CORTOS = { 1: "Ene", 2: "Feb", 3: "Mar", 4: "Abr", 5: "May", 6: "Jun", 7: "Jul", 8: "Ago", 9: "Sep", 10: "Oct", 11: "Nov", 12: "Dic" };

let ultimoIPC = 3.5;
let ultimosDatosAsc = [];
let mapaIndicesHistoricos = {};
let ultimoIndiceDisponible = null;

const amountInput = document.getElementById("amount");
const statusBadge = document.getElementById("status-badge");
const lossValueEl = document.getElementById("loss-value");
const realValueEl = document.getElementById("real-value");
const netValueEl = document.getElementById("net-value");
const netRateEl = document.getElementById("net-rate");
const grossValueEl = document.getElementById("gross-value");
const grossRateEl = document.getElementById("gross-rate");
const taxInfoEl = document.getElementById("tax-info");
const taxDetailEl = document.getElementById("tax-detail");
const tableBodyEl = document.getElementById("ipc-table-body");

const btnToggleHist = document.getElementById("btn-toggle-historico");
const panelHist = document.getElementById("panel-historico");
const histStatusEl = document.getElementById("hist-status");
const histModoEl = document.getElementById("hist-modo");
const histCantidadEl = document.getElementById("hist-cantidad");
const histMonedaWrapperEl = document.getElementById("hist-moneda-wrapper");
const histMonedaEl = document.getElementById("hist-moneda");
const histMesEl = document.getElementById("hist-mes");
const histAnioEl = document.getElementById("hist-anio");
const histResultLabelEl = document.getElementById("hist-result-label");
const histResultadoEl = document.getElementById("hist-resultado");
const histDetalleEl = document.getElementById("hist-detalle");

function formatEuro(num) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
}

function formatPesetas(num) {
  return new Intl.NumberFormat("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(num) + " ptas.";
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

function calcular() {
  const capital = parseFloat(amountInput.value) || 0;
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
}

function calcularHistorico() {
  if (!histResultadoEl) return;
  const modo = histModoEl.value;
  const cantidad = parseFloat(histCantidadEl.value) || 0;
  const moneda = histMonedaEl.value;
  const mes = parseInt(histMesEl.value, 10);
  const anio = parseInt(histAnioEl.value, 10);

  histMonedaWrapperEl.style.display = modo === "pasado-a-hoy" ? "block" : "none";
  histResultLabelEl.textContent = modo === "pasado-a-hoy" ? "Valor equivalente en la actualidad (en euros):" : `Valor equivalente en ${MESES[mes]} de ${anio}:`;

  if (!ultimoIndiceDisponible) { histResultadoEl.textContent = "Cargando índices..."; return; }

  const datoPasado = mapaIndicesHistoricos[`${anio}-${mes}`];
  if (!datoPasado) {
    histResultadoEl.textContent = "Fecha no disponible";
    histDetalleEl.textContent = `El INE aún no ha publicado datos para ${MESES[mes]} de ${anio} (el último disponible es ${ultimoIndiceDisponible.etiqueta}).`;
    return;
  }

  const ratioInflacion = ultimoIndiceDisponible.valor / datoPasado.valor;
  const variacionPorcentual = (ratioInflacion - 1) * 100;

  if (modo === "pasado-a-hoy") {
    const eurosEnPasado = moneda === "ESP" ? cantidad / FACTOR_PESETA : cantidad;
    const eurosHoy = eurosEnPasado * ratioInflacion;
    const textoOrigen = moneda === "ESP" ? `${formatPesetas(cantidad)} (${formatEuro(eurosEnPasado)})` : formatEuro(cantidad);
    histResultadoEl.textContent = formatEuro(eurosHoy);
    histDetalleEl.textContent = `${textoOrigen} en ${MESES[mes]} de ${anio} equivalen hoy (${ultimoIndiceDisponible.etiqueta}) a ${formatEuro(eurosHoy)}. Variación acumulada del IPC: ${variacionPorcentual >= 0 ? "+" : ""}${variacionPorcentual.toFixed(1).replace(".", ",")}%.`;
  } else {
    const eurosEnPasado = cantidad / ratioInflacion;
    const pesetasEnPasado = eurosEnPasado * FACTOR_PESETA;
    histResultadoEl.textContent = anio < 2002 ? `${formatPesetas(pesetasEnPasado)} (${formatEuro(eurosEnPasado)})` : `${formatEuro(eurosEnPasado)} (${formatPesetas(pesetasEnPasado)})`;
    histDetalleEl.textContent = `${formatEuro(cantidad)} de hoy (${ultimoIndiceDisponible.etiqueta}) tenían el mismo poder de compra que esa cantidad en ${MESES[mes]} de ${anio}.`;
  }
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
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const width = rect.width, height = rect.height, padLeft = 42, padRight = 20, padTop = 28, padBottom = 35;
  const plotW = width - padLeft - padRight, plotH = height - padTop - padBottom;
  const valores = datos.map(d => d.Valor);
  const minVal = Math.max(0, Math.floor(Math.min(...valores) - 0.5));
  const maxVal = Math.ceil(Math.max(...valores) + 0.5);
  const rango = maxVal - minVal || 1;

  ctx.clearRect(0, 0, width, height);
  ctx.font = "12px sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let i = 0; i <= 4; i++) {
    const val = minVal + (rango * i) / 4;
    const y = padTop + plotH - (plotH * i) / 4;
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(width - padRight, y); ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(val.toFixed(1).replace(".", ",") + "%", padLeft - 8, y);
  }

  const puntos = datos.map((d, idx) => ({ x: padLeft + (plotW * idx) / (datos.length - 1 || 1), y: padTop + plotH - ((d.Valor - minVal) / rango) * plotH, val: d.Valor, label: d.infoPeriodo.mesCorto }));

  ctx.beginPath();
  ctx.moveTo(puntos.at(0).x, padTop + plotH);
  puntos.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(puntos.at(-1).x, padTop + plotH);
  ctx.closePath();
  ctx.fillStyle = "rgba(248, 113, 113, 0.10)";
  ctx.fill();

  ctx.beginPath();
  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  puntos.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.stroke();

  ctx.textAlign = "center";
  puntos.forEach((p, idx) => {
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2); ctx.fillStyle = "#f87171"; ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#f8fafc"; ctx.font = "bold 11px sans-serif"; ctx.fillText(p.val.toFixed(1).replace(".", ","), p.x, p.y - 12);
    if (width >= 480 || idx % 2 === 0 || idx === puntos.length - 1) { ctx.fillStyle = "#94a3b8"; ctx.font = "11px sans-serif"; ctx.fillText(p.label, p.x, padTop + plotH + 18); }
  });
}

async function cargarHistoricoINE(listaTablas) {
  try {
    const tablaHist = listaTablas.find(t => t.Nombre && (t.Nombre.toLowerCase().includes("1961") || (t.Nombre.toLowerCase().includes("índice general nacional") && t.Nombre.toLowerCase().includes("series"))));
    const idTablaHist = tablaHist ? tablaHist.Id : 24077;
    const urlHist = INE_BASE + "/DATOS_TABLA/" + idTablaHist + "?det=2";
    const resHist = await fetch(urlHist);
    if (!resHist.ok) throw new Error("Error serie histórica");
    const seriesHist = await resHist.json();
    const serieIndice = seriesHist.find(s => s.Nombre && s.Nombre.toLowerCase().includes("general") && !s.Nombre.toLowerCase().includes("variación") && !s.Nombre.toLowerCase().includes("subyacente")) || seriesHist.at(0);
    if (!serieIndice || !serieIndice.Data) throw new Error("Serie histórica vacía");

    let maxOrden = 0, minAnio = 9999, maxAnio = 0;
    serieIndice.Data.forEach(d => {
      if (d.Valor === null || d.Valor === undefined) return;
      const p = extraerPeriodo(d);
      mapaIndicesHistoricos[`${p.anio}-${p.mesNum}`] = { valor: d.Valor, etiqueta: `${p.mes} ${p.anio}` };
      if (p.orden > maxOrden) { maxOrden = p.orden; ultimoIndiceDisponible = { valor: d.Valor, etiqueta: `${p.mes} ${p.anio}` }; }
      if (p.anio < minAnio) minAnio = p.anio;
      if (p.anio > maxAnio) maxAnio = p.anio;
    });

    if (histAnioEl && minAnio <= maxAnio) {
      histAnioEl.innerHTML = "";
      for (let y = maxAnio; y >= minAnio; y--) {
        const opt = document.createElement("option"); opt.value = y; opt.textContent = y;
        if (y === 2000) opt.selected = true;
        histAnioEl.appendChild(opt);
      }
    }
    if (histStatusEl && ultimoIndiceDisponible) histStatusEl.textContent = `Serie INE: Ene ${minAnio} – ${ultimoIndiceDisponible.etiqueta}`;
    calcularHistorico();
  } catch (err) {
    if (histStatusEl) histStatusEl.textContent = "Error cargando serie histórica";
  }
}

async function cargarDatosINE() {
  try {
    const urlTablas = INE_BASE + "/TABLAS_OPERACION/IPC";
    const resTablas = await fetch(urlTablas);
    if (!resTablas.ok) throw new Error("Error catálogo INE");
    const listaTablas = await resTablas.json();
    const tablasNacionales = listaTablas.filter(t => t.Nombre && t.Nombre.toLowerCase().includes("índices nacionales: general")).sort((a, b) => b.Id - a.Id);
    const idTablaActual = tablasNacionales.at(0) ? tablasNacionales.at(0).Id : 76123;

    const urlDatos = INE_BASE + "/DATOS_TABLA/" + idTablaActual + "?nult=12&det=2";
    const resDatos = await fetch(urlDatos);
    if (!resDatos.ok) throw new Error("Error tabla INE");
    const series = await resDatos.json();
    const serieGeneral = series.find(s => s.Nombre && s.Nombre.toLowerCase().includes("general") && s.Nombre.toLowerCase().includes("variación anual") && !s.Nombre.toLowerCase().includes("subyacente")) || series.at(0);
    if (!serieGeneral || !serieGeneral.Data) throw new Error("Serie no encontrada");

    const datosDesc = serieGeneral.Data.map(d => ({ ...d, infoPeriodo: extraerPeriodo(d) })).sort((a, b) => b.infoPeriodo.orden - a.infoPeriodo.orden);

    if (datosDesc.at(0)) {
      ultimoIPC = datosDesc.at(0).Valor;
      const p = datosDesc.at(0).infoPeriodo;
      statusBadge.textContent = `Dato oficial INE: ${ultimoIPC.toFixed(1).replace(".", ",")}% (${p.mes} ${p.anio})`;
      statusBadge.className = "badge ok";
    }

    tableBodyEl.innerHTML = "";
    datosDesc.forEach(item => {
      const p = item.infoPeriodo;
      const tr = document.createElement("tr");
      const td1 = document.createElement("td"), st = document.createElement("strong");
      st.textContent = `${p.mes} ${p.anio}`; td1.appendChild(st);
      const td2 = document.createElement("td"); td2.textContent = `${item.Valor.toFixed(1).replace(".", ",")} %`;
      const td3 = document.createElement("td"); td3.textContent = item.Secreto ? "Adelantado" : "Definitivo";
      tr.append(td1, td2, td3);
      tableBodyEl.appendChild(tr);
    });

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

window.addEventListener("resize", () => dibujarGraficoNativo(ultimosDatosAsc));
amountInput.addEventListener("input", calcular);

if (btnToggleHist && panelHist) {
  btnToggleHist.addEventListener("click", () => {
    panelHist.classList.toggle("hidden");
    btnToggleHist.textContent = panelHist.classList.contains("hidden")
      ? "⏳ Calcular equivalencia histórica (Pesetas / Euros desde 1961)"
      : "🔼 Ocultar calculadora histórica";
  });
}

[histModoEl, histCantidadEl, histMonedaEl, histMesEl, histAnioEl].forEach(el => {
  if (el) { el.addEventListener("input", calcularHistorico); el.addEventListener("change", calcularHistorico); }
});

cargarDatosINE();
