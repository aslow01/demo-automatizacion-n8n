// Calcula el dígito verificador de un CUIT (módulo 11) para armar CUIT ficticios con cuerpo inventado.
// Uso: node scripts/cuit-ficticio.mjs 30 70000001
const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
const [prefijo, cuerpo] = process.argv.slice(2);
const diez = `${prefijo}${cuerpo}`;
if (!/^\d{10}$/.test(diez)) throw new Error("Hacen falta 2 dígitos de prefijo y 8 de cuerpo");
const suma = [...diez].reduce((acc, d, i) => acc + Number(d) * pesos[i], 0);
const dv = 11 - (suma % 11);
console.log(dv === 10 ? "sin dígito válido (probar otro cuerpo)" : `${diez}${dv === 11 ? 0 : dv}`);
