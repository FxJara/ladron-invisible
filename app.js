const INE_HOST = "https://servicios." + "ine.es";
const INE_PATH = "/wstempus/js/ES";
const INE_BASE = INE_HOST + INE_PATH;
const FACTOR_PESETA = 166.386;

const MESES = {
  1: "Enero", 2: "Febrero", 3: "Marzo", 4: "Abril",
  5: "Mayo", 6: "Junio", 7: "Julio", 8: "Agosto",
  9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre"
};

const MESES_CORTOS = {
  1: "Ene", 2: "Feb", 3: "Mar", 4: "Abr",
  5: "May", 6: "Jun", 7: "Jul", 8: "Ago",
  9: "Sep", 10: "Oct", 11: "Nov", 12: "Dic"
};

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
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(num);
}

function formatPesetas(num) {
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(num) + " ptas.";
}

function calcularBrutoDesdeNeto(netoDeseado) {
  if (netoDeseado <= 0) return { bruto: 0, impuestos: 0, tipoMaximo: 19 };
  const tramos = [
    { limiteBruto: 6000, tipo: 0.19 },
    { limiteBruto: 44000, tipo: 0.21 },
    { limiteBruto: 150000, tipo: 0.23 },
    { limiteBruto: 100000, tipo: 0.27 },
    { limiteBruto: Infinity, tipo: 0.30 }
  ];
  let netoRestante = netoDeseado;
  let brutoTotal = 0;
  let tipoAplicado = 19;

  for (const tramo of tramos) {
    const netoMaximoTramo = tramo.limiteBruto * (1 - tramo.tipo);
    tipoAplicado = Math.round(tramo.tipo * 100);
    if (netoRestante <= netoMaximoTramo) {
      brutoTotal += netoRestante / (1 - tramo.tipo);
      break;
    } else {
      brutoTotal += tramo.limiteBruto;
      netoRestante -= netoMaximoTramo;
    }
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

  if (modo === "pasado-a-hoy") {
    histMonedaWrapperEl.style.display = "block";
    histResultLabelEl.textContent = "Valor equivalente en la actualidad (en euros):";
  } else {
    histMonedaWrapperEl.style.display = "none";
    histResultLabelEl.textContent = `Valor equivalente en ${MESES[mes]} de ${anio}:`;
  }

  if (!ultimoIndiceDisponible) {
    histResultadoEl.textContent = "Cargando índices...";
    return;
  }

  const clave = `${anio}-${mes}`;
  const datoPasado = mapaIndicesHistoricos[clave];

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
    const textoOrigen = moneda === "ESP"
      ? `${formatPesetas(cantidad)} (${formatEuro(eurosEnPasado)})`
      : formatEuro(cantidad);

    histResultadoEl.textContent = formatEuro(eurosHoy);
    histDetalleEl.textContent = `${textoOrigen} en ${MESES[mes]} de ${anio} equivalen hoy (${ultimoIndiceDisponible.etiqueta}) a ${formatEuro(eurosHoy)}. Variación acumulada del IPC: ${variacionPorcentual >= 0 ? "+" : ""}${variacionPorcentual.toFixed(1).replace(".", ",")}%.`;
  } else {
    const eurosEnPasado = cantidad / ratioInflacion;
    const pesetasEnPasado = eurosEnPasado * FACTOR_PESETA;

    if (anio < 2002) {
      histResultadoEl.textContent = `${formatPesetas(pesetasEnPasado)} (${formatEuro(eurosEnPasado)})`;
    } else {
      histResultadoEl.textContent = `${formatEuro(eurosEnPasado)} (${formatPesetas(pesetasEnPasado)})`;
    }
    histDetalleEl.textContent = `${formatEuro(cantidad)} de hoy (${ultimoIndiceDisponible.etiqueta}) tenían el mismo poder de compra que esa cantidad en ${MESES[mes]} de ${anio}.`;
  }
}

function extraerPeriodo(item) {
  if (item.Anyo && item.FK_Periodo && MESES[item.FK_Periodo]) {
    return {
      mesNum: item.FK_Periodo,
      mes: MESES[item.FK_Periodo],
      mesCorto: `${MESES_CORTOS[item.FK_Periodo]} ${String(item.Anyo).slice(-2)}`,
      anio: item.Anyo,
      orden: item.Anyo * 100 + item.FK_Periodo
    };
  }
  const fecha = new Date(item.Fecha + 43200000);
  const m = fecha.getUTCMonth() + 1;
  const y = fecha.getUTCFullYear();
  return {
    mesNum: m,
    mes: MESES[m],
    mesCorto: `${MESES_CORTOS[m]} ${String(y).slice(-2)}`,
    anio: y,
    orden: y * 100 + m
  };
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

  const width = rect.width;
  const height = rect.height;
  const padLeft = 42;
  const padRight = 20;
  const padTop = 28;
  const padBottom = 35;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const valores = datos.map(d => d.Valor);
  const minVal = Math.max(0, Math.floor(Math.min(...valores) - 0.5));
  const maxVal = Math.ceil(Math.max(...valores) + 0.5);
  const rango = maxVal - minVal || 1;

  ctx.clearRect(0, 0, width, height);
  ctx.font = "12px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  const pasos = 4;
  for (let i = 0; i <= pasos; i++) {
    const val = minVal + (rango * i) / pasos;
    const y = padTop + plotH - (plotH * i) / pasos;
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(val.toFixed(1).replace(".", ",") + "%", padLeft - 8, y);
  }

  const puntos = datos.map((d, idx) => {
    const x = padLeft + (plotW * idx) / (datos.length - 1 || 1);
    const y = padTop + plotH - ((d.Valor - minVal) / rango) * plotH;
    return { x, y, val: d.Valor, label: d.infoPeriodo.mesCorto };
  });

  const primerPunto = puntos.at(0);
  const ultimoPunto = puntos.at(-1);

  ctx.beginPath();
  ctx.moveTo(primerPunto.x, padTop + plotH);
  puntos.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(ultimoPunto.x, padTop + plotH);
  ctx.closePath();
  ctx.fillStyle = "rgba(248, 113, 113, 0.10)";
  ctx.fill();

  ctx.beginPath();
  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  puntos.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  ctx.textAlign = "center";
  puntos.forEach((p, idx) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#f87171";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
