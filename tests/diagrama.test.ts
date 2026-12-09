import { describe, expect, it } from "vitest";
import { ALTO, ANCHO, PUNTA_ALTO, PUNTA_LARGO, posicionRotulo } from "../src/diagrama.ts";

describe("posicionRotulo (rótulos «verdadero» / «falso» del diagrama)", () => {
  const destino = { x: 700, y: 200 };
  const centro = destino.y + ALTO / 2;

  it("horizontal: «falso» va debajo de la flecha, sin tocar la punta ni la curva que baja desde arriba", () => {
    const r = posicionRotulo(destino, false, 1);
    expect(r.ancla).toBe("end");
    expect(r.y - 9).toBeGreaterThanOrEqual(centro + PUNTA_ALTO); // el texto (9 px de alto) arranca bajo la punta
    expect(r.x).toBeLessThanOrEqual(destino.x - 10);
  });
  it("horizontal: «verdadero» va encima de la flecha, a la izquierda del destino", () => {
    const r = posicionRotulo(destino, false, 0);
    expect(r.y).toBeLessThanOrEqual(centro - PUNTA_ALTO);
    expect(r.x).toBeLessThanOrEqual(destino.x - 10);
  });
  it("horizontal: el texto de cualquiera de los dos queda fuera de la punta de flecha", () => {
    for (const i of [0, 1]) {
      const r = posicionRotulo(destino, false, i);
      const fueraEnX = r.x <= destino.x - PUNTA_LARGO;
      const fueraEnY = r.y - 9 >= centro + PUNTA_ALTO || r.y <= centro - PUNTA_ALTO;
      expect(fueraEnX || fueraEnY).toBe(true);
    }
  });
  it("vertical: el rótulo queda a la derecha de la flecha, separado de su punta", () => {
    for (const i of [0, 1]) {
      const r = posicionRotulo(destino, true, i);
      expect(r.ancla).toBe("start");
      expect(r.x).toBeGreaterThanOrEqual(destino.x + ANCHO / 2 + PUNTA_ALTO);
      expect(r.y).toBeLessThan(destino.y);
    }
  });
});
