// Serie oficial del INE: Índice general nacional. Variación anual (últimos 12 meses)
const INE_URL = "https://servicios." + "ine.es/wstempus/js/ES/DATOS_SERIE/IPC251856?nult=12";

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

let ultimoIPC = 3.5; // Dato de respaldo por si el INE está en mantenimiento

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

// Calcula la ganancia BRUTA necesaria para obtener una ganancia NETA deseada tras tramos IRPF del ahorro
function calcularBrutoDesdeNeto(netoDeseado) {
  if (netoDeseado <= 0) return { bruto: 0, impuestos: 0, tipoMaximo: 19 };

  // Tramos del ahorro en España: [ancho del tramo bruto, tipo impositivo]
  const tramos = [
    { limiteBruto: 6000, tipo: 0.19 },
    { limiteBruto: 44000, tipo: 0.21 },   // De 6.000 a 50.000
    { limiteBruto: 150000, tipo: 0.23 },  // De 50.000 a 200.000
    { limiteBruto: 100000, tipo: 0.27 },  // De 200.000 a 300.000
    { limiteBruto: Infinity, tipo: 0.30 } // Más de 300.000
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

  // 1. Pérdida real de poder adquisitivo si el dinero está quieto
  const valorReal = capital / (1 + tasa);
  const perdidaPoderAdquisitivo = capital - valorReal;

  // 2. Ganancia neta necesaria para mantener el poder adquisitivo
  const gananciaNetaNecesaria = capital * tasa;

  // 3. Ganancia bruta necesaria teniendo en cuenta los impuestos de Hacienda
  const fiscal = calcularBrutoDesdeNeto(gananciaNetaNecesaria);
  const taeBrutaNecesaria = capital > 0 ? (fiscal.bruto / capital) * 100 : 0;

  // Mostrar resultados en pantalla
  lossValueEl.textContent = `-${formatEuro(perdidaPoderAdquisitivo)}`;
  realValueEl.textContent = `Tus ${formatEuro(capital)} compran hoy como ${formatEuro(valorReal)}`;

  netValueEl.textContent = `+${formatEuro(gananciaNetaNecesaria)}`;
  netRateEl.textContent = `Equivale al IPC actual: ${ultimoIPC.toFixed(1).replace(".", ",")} %`;

  grossValueEl.textContent = `+${formatEuro(fiscal.bruto)}`;
  grossRateEl.textContent = `Exige un ${taeBrutaNecesaria.toFixed(2).replace(".", ",")} % TAE bruto`;
  taxInfoEl.textContent = `Tramo marginal IRPF: ${fiscal.tipoMaximo}%`;
  taxDetailEl.textContent = `De esos ${formatEuro(fiscal.bruto)}, Hacienda se quedará ${formatEuro(fiscal.impuestos)} en impuestos y te quedarán ${formatEuro(gananciaNetaNecesaria)} limpios para empatar con la inflación.`;
}

async function cargarDatosINE() {
  try {
    const response = await fetch(INE_URL);
    if (!response.ok) throw new Error("Error de conexión con el INE");
    const json = await response.json();

    // Ordenar del mes más reciente al más antiguo
    const datos = json.Data.sort((a, b) => b.Fecha - a.Fecha);

    if (datos.length > 0) {
      ultimoIPC = datos[0].Valor;
      const fechaReciente = new Date(datos[0].Fecha);
      const mesNombre = MESES[fechaReciente.getUTCMonth()];
      const anio = fechaReciente.getUTCFullYear();

      statusBadge.textContent = `Dato oficial INE: ${ultimoIPC.toFixed(1).replace(".", ",")}% (${mesNombre} ${anio})`;
      statusBadge.className = "badge ok";
    }

    tableBodyEl.innerHTML = "";
    datos.forEach(item => {
      const fecha = new Date(item.Fecha);
      const periodo = `${MESES[fecha.getUTCMonth()]} ${fecha.getUTCFullYear()}`;
      const valor = `${item.Valor.toFixed(1).replace(".", ",")} %`;
      const estado = item.Secreto ? "Adelantado" : "Definitivo";

      const row = `<tr>
        <td><strong>${periodo}</strong></td>
        <td>${valor}</td>
        <td>${estado}</td>
      </tr>`;
      tableBodyEl.insertAdjacentHTML("beforeend", row);
    });

    calcular();
  } catch (error) {
    statusBadge.textContent = "Modo sin conexión: usando último dato guardado (3,5%)";
    statusBadge.className = "badge error";
    calcular();
  }
}

amountInput.addEventListener("input", calcular);
cargarDatosINE();
