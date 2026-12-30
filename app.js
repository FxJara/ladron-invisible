// Versión 5.0 - Gráfico nativo integrado y conexión oficial INE
const INE_HOST = "https://servicios." + "ine.es";
const INE_PATH = "/wstempus/js/ES";
const INE_BASE = INE_HOST + INE_PATH;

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

function formatEuro(num) {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(num);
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

  return {
    bruto: brutoTotal,
    impuestos: brutoTotal - netoDeseado,
    tipoMaximo: tipoAplicado
  };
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
  realValueEl.textContent = `Tus ${formatEuro(capital)} compran hoy como ${formatEuro(valorReal)}`;

  netValueEl.textContent = `+${formatEuro(gananciaNetaNecesaria)}`;
  netRateEl.textContent = `Equivale al IPC actual: ${ultimoIPC.toFixed(1).replace(".", ",")} %`;

  grossValueEl.textContent = `+${formatEuro(fiscal.bruto)}`;
  grossRateEl.textContent = `Exige un ${taeBrutaNecesaria.toFixed(2).replace(".", ",")} % TAE bruto`;
  taxInfoEl.textContent = `Tramo marginal IRPF: ${fiscal.tipoMaximo}%`;
  taxDetailEl.textContent = `De esos ${formatEuro(fiscal.bruto)}, Hacienda se quedará ${formatEuro(fiscal.impuestos)} en impuestos y te quedarán ${formatEuro(gananciaNetaNecesaria)} limpios para empatar con la inflación.`;
}

function extraerPeriodo(item) {
  if (item.Anyo && item.FK_Periodo && MESES[item.FK_Periodo]) {
    return {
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

  // Líneas horizontales de guía y eje Y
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

  // Calcular coordenadas de cada mes
  const puntos = datos.map((d, idx) => {
    const x = padLeft + (plotW * idx) / (datos.length - 1 || 1);
    const y = padTop + plotH - ((d.Valor - minVal) / rango) * plotH;
    return { x, y, val: d.Valor, label: d.infoPeriodo.mesCorto };
  });

  // Área sombreada bajo la curva
  ctx.beginPath();
  ctx.moveTo(puntos[0].x, padTop + plotH);
  puntos.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(puntos[puntos.length - 1].x, padTop + plotH);
  ctx.closePath();
  ctx.fillStyle = "rgba(248, 113, 113, 0.10)";
  ctx.fill();

  // Línea principal roja
  ctx.beginPath();
  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  puntos.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  // Puntos, valores encima y meses abajo
  ctx.textAlign = "center";
  puntos.forEach((p, idx) => {
    // Punto
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#f87171";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Valor encima del punto
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(p.val.toFixed(1).replace(".", ","), p.x, p.y - 12);

    // Mes en eje X (en pantallas estrechas alterna etiquetas para no solapar)
    if (width >= 480 || idx % 2 === 0 || idx === puntos.length - 1) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(p.label, p.x, padTop + plotH + 18);
    }
  });
}

async function cargarDatosINE() {
  try {
    const resTablas = await fetch(`${INE_BASE}/TABLAS_OPERACION/IPC`);
    if (!resTablas.ok) throw new Error("No se pudo leer el catálogo del INE");
    const listaTablas = await resTablas.json();

    const tablasNacionales = listaTablas
      .filter(t => t.Nombre && t.Nombre.toLowerCase().includes("índices nacionales: general"))
      .sort((a, b) => b.Id - a.Id);

    const idTablaActual = tablasNacionales.length > 0 ? tablasNacionales[0].Id : 76123;

    const resDatos = await fetch(`${INE_BASE}/DATOS_TABLA/${idTablaActual}?nult=12&det=2`);
    if (!resDatos.ok) throw new Error("Error descargando datos de la tabla");
    const series = await resDatos.json();

    const serieGeneral = series.find(s =>
      s.Nombre &&
      s.Nombre.toLowerCase().includes("general") &&
      s.Nombre.toLowerCase().includes("variación anual") &&
      !s.Nombre.toLowerCase().includes("subyacente")
    ) || series[0];

    if (!serieGeneral || !serieGeneral.Data) throw new Error("Serie no encontrada");

    const datosDesc = serieGeneral.Data
      .map(d => ({ ...d, infoPeriodo: extraerPeriodo(d) }))
      .sort((a, b) => b.infoPeriodo.orden - a.infoPeriodo.orden);

    if (datosDesc.length > 0) {
      ultimoIPC = datosDesc[0].Valor;
      const p = datosDesc[0].infoPeriodo;
      statusBadge.textContent = `Dato oficial INE: ${ultimoIPC.toFixed(1).replace(".", ",")}% (${p.mes} ${p.anio})`;
      statusBadge.className = "badge ok";
    }

    tableBodyEl.innerHTML = "";
    datosDesc.forEach(item => {
      const p = item.infoPeriodo;
      const valor = `${item.Valor.toFixed(1).replace(".", ",")} %`;
      const estado = item.Secreto ? "Adelantado" : "Definitivo";

      const row = `<tr>
        <td><strong>${p.mes} ${p.anio}</strong></td>
        <td>${valor}</td>
        <td>${estado}</td>
      </tr>`;
      tableBodyEl.insertAdjacentHTML("beforeend", row);
    });

    calcular();

    ultimosDatosAsc = [...datosDesc].reverse();
    dibujarGraficoNativo(ultimosDatosAsc);
  } catch (error) {
    statusBadge.textContent = "Sin conexión con el INE (mostrando último dato conocido: 3,5%)";
    statusBadge.className = "badge error";
    calcular();
  }
}

window.addEventListener("resize", () => dibujarGraficoNativo(ultimosDatosAsc));
amountInput.addEventListener("input", calcular);
cargarDatosINE();
