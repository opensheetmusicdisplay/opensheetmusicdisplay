import { expect, vi } from "vitest";
import Vex from "vexflow";
import VF = Vex.Flow;

describe("Staff scale: geometry of modifiers", () => {
    afterEach(() => vi.restoreAllMocks());

    it("gives the stem no attachment offset for a head glyph without one, not NaN", () => {
        const setOptions: any = vi.spyOn(VF.Stem.prototype as any, "setOptions");
        const vfNote: any = new VF.StaveNote({ keys: ["b/4"], duration: "q", staff_scale: 0.5 } as any);
        vfNote.setStemDirection(VF.Stem.DOWN);
        const options: any = setOptions.mock.calls[setOptions.mock.calls.length - 1][0];
        expect(options.stem_up_y_offset).to.equal(0);
        expect(options.stem_down_y_offset).to.equal(0);
    });
});
