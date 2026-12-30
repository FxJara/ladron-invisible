// Versión 4.0 - Con gráfico de evolución de 12 meses y detección automática de tabla INE
const INE_BASE = "https://servicios." + "ine.es/wstempus/js/ES";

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
let graficoIPC = null;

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

function dibujarGrafico(datosOrdenadosAsc) {
  const ctx = document.getElementById("ipc-chart").getContext("2d");
  const etiquetas = datosOrdenadosAsc.map(d => d.infoPeriodo.mesCorto);
  const valores = datosOrdenadosAsc.map(d => d.Valor);

  if (graficoIPC) {
    graficoIPC.destroy();
  }

  graficoIPC = new Chart(ctx, {
    type: "line",
    data: {
      labels: etiquetas,
      datasets: [{
        label: "IPC Anual (%)",
        data: valores,
        borderColor: "#dc2626",
        backgroundColor: "rgba(220, 38, 38, 0.12)",
        borderWidth: 3,
        pointBackgroundColor: "#dc2626",
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6,
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function(context) {
              return `IPC: ${context.parsed.y.toFixed(1).replace(".", ",")} %`;
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: false,
          ticks: {
            callback: function(value) {
              return value.toFixed(1).replace(".", ",") + "%";
            }
          },
          grid: { color: "#e2e8f0" }
        },
        x: {
          grid: { display: false }
        }
      }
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

    // Dibujar gráfico cronológico (de izquierda más antiguo a derecha más reciente)
    const datosAsc = [...datosDesc].reverse();
    dibujarGrafico(datosAsc);

    // Rellenar tabla (de arriba más reciente a abajo más antiguo)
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
  } catch (error) {
    statusBadge.textContent = "Sin conexión con el INE (mostrando último dato conocido: 3,5%)";
    statusBadge.className = "badge error";
    calcular();
  }
}

amountInput.addEventListener("input", calcular);
cargarDatosINE();
