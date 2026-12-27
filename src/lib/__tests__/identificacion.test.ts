import { describe, it, expect } from "vitest";
import { quitarSeparadores } from "../identificacion";

describe("quitarSeparadores", () => {
  it.each(["900010001", "9-0001-0001", " 9 0001 0001 "])(
    "unifica %s sin guiones ni espacios",
    (identificacion) => {
      expect(quitarSeparadores(identificacion)).toBe("900010001");
    }
  );
});
