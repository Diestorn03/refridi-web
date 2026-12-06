// Expresiones que el sitio no publica (PREPARACION §8, CONCEPTO §8): datos o textos de otros clientes del estudio y CTAs vetados. Una sola
// lista para el gate de higiene (tools/hygiene.mjs, que corre en el deploy), tests/site.test.mjs y el Worker del panel, que la pasa a
// validar() de src/data/panel/esquema.js: lo que el deploy rechazaría, el panel no lo guarda. Vive fuera de src/ (el gate no se acusa a sí
// mismo) y nunca va al navegador.
export const VETOS = /visual ?dental|vd[:-]|ssds|renew|expertsddt|polanco|15106760418|dimensionar|Cotizar por WhatsApp|visita técnica|pedir diagnóstico|\bagend|coordinar visita|solicitar visita/i;
