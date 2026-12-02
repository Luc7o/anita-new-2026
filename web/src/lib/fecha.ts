// La API manda las horas en UTC y sin zona: sin la «Z», lo comprado de noche en Perú salía con la
// fecha del día siguiente. Siempre se muestra la fecha de Perú.
export const fechaLarga = (iso: string) =>
  new Date(/(Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : `${iso}Z`).toLocaleDateString("es-PE", {
    day: "numeric", month: "long", year: "numeric", timeZone: "America/Lima",
  });
