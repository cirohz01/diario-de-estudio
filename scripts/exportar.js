/**
 * Exportador autónomo del Diario de Estudio (legado).
 *
 * USO:
 * 1. Abre la versión antigua del diario en el navegador.
 * 2. Abre la consola (F12 > Consola).
 * 3. Pega todo este archivo y pulsa Enter.
 * 4. Se descargará "diario-de-estudio-export.json" en tu equipo.
 *
 * Notas:
 * - No envía ningún dato a internet: solo lee tu localStorage local.
 * - El archivo descargado contiene tus sesiones (dato personal). No lo
 *   compartas, no lo subas a repositorios y bórralo cuando termine la migración.
 */
(() => {
  const CLAVE_SESIONES = "diarioDeEstudio.sesiones";
  const CLAVE_OBJETIVO = "diarioDeEstudio.objetivoSemanal";

  function leerJSON(clave, valorPorDefecto) {
    try {
      const texto = localStorage.getItem(clave);
      if (texto === null) return valorPorDefecto;
      return JSON.parse(texto);
    } catch {
      return valorPorDefecto;
    }
  }

  const sesionesCrudas = leerJSON(CLAVE_SESIONES, []);
  const sesiones = Array.isArray(sesionesCrudas) ? sesionesCrudas : [];

  const objetivoCrudo = leerJSON(CLAVE_OBJETIVO, null);
  const objetivo =
    typeof objetivoCrudo === "number" && Number.isFinite(objetivoCrudo)
      ? objetivoCrudo
      : null;

  const exportacion = {
    formato: "diario-de-estudio/export",
    version: 1,
    exportadoEn: new Date().toISOString(),
    sesiones,
    // Clave documentada en el Anexo C de la spec. El importador acepta también
    // `objetivo` por compatibilidad con exportaciones anteriores.
    objetivoSemanal: objetivo,
  };

  const blob = new Blob([JSON.stringify(exportacion, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = "diario-de-estudio-export.json";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);

  console.log(
    "Exportación lista: diario-de-estudio-export.json (" +
      sesiones.length +
      " sesiones)."
  );
})();
