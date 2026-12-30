// Consulta directa a la API oficial del INE (Operación IPC - Base 2025, Índice general nacional, Variación anual)
const INE_URL = "https://servicios." + "ine.es/wstempus/js/ES/DATOS_TABLA/50902?nult=12&det=2";

const MESES = {
  1: "Enero", 2: "Febrero", 3: "Marzo", 4: "Abril",
  5: "Mayo", 6: "Junio", 7: "Julio", 8: "Agosto",
  9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre"
};

let ultimoIPC = 3.5; // Dato de respaldo inicial (Diciembre 2026)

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
  // Prioriza Anyo y FK_Periodo oficiales del INE para evitar desfases de zona horaria
  if (item.Anyo && item.FK_Periodo && MESES[item.FK_Periodo]) {
    return {
      mes: MESES[item.FK_Periodo],
      anio: item.Anyo,
      orden: item.Anyo * 100 + item.FK_Periodo
    };
  }
  const fecha = new Date(item.Fecha + 43200000); // Suma 12h para evitar desfase UTC a mes anterior
  const m = fecha.getUTCMonth() + 1;
  const y = fecha.getUTCFullYear();
  return { mes: MESES[m], anio: y, orden: y * 100 + m };
}

async function cargarDatosINE() {
  try {
    const response = await fetch(INE_URL);
    if (!response.ok) throw new Error("Error de conexión con el INE");
    const tablas = await response.json();

    // Buscar dentro de la tabla nacional la serie de "Índice general" y "Variación anual"
    const serieGeneral = tablas.find(s =>
      s.Nombre &&
      s.Nombre.toLowerCase().includes("general") &&
      s.Nombre.toLowerCase().includes("variación anual")
    ) || tablas[0];

    if (!serieGeneral || !serieGeneral.Data) throw new Error("Serie no encontrada");

    const datos = serieGeneral.Data
      .map(d => ({ ...d, infoPeriodo: extraerPeriodo(d) }))
      .sort((a, b) => b.infoPeriodo.orden - a.infoPeriodo.orden);

    if (datos.length > 0) {
      ultimoIPC = datos[0].Valor;
      const p = datos[0].infoPeriodo;
      statusBadge.textContent = `Dato oficial INE: ${ultimoIPC.toFixed(1).replace(".", ",")}% (${p.mes} ${p.anio})`;
      statusBadge.className = "badge ok";
    }

    tableBodyEl.innerHTML = "";
    datos.forEach(item => {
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
    statusBadge.textContent = "Sin conexión directa con el INE (mostrando último dato conocido: 3,5%)";
    statusBadge.className = "badge error";
    calcular();
  }
}

amountInput.addEventListener("input", calcular);
cargarDatosINE();
