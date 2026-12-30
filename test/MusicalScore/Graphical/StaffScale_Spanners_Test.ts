import { StaffScaleFixture, attributes, note, partwise } from "../../Util/StaffScaleFixture";
import { expect, vi } from "vitest";
import Vex from "vexflow";
import VF = Vex.Flow;

describe("Staff scale of slurs, wavy lines and octave shift brackets", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    function trillOverHighNote(): string {
        const notes: string = note("G", 4, 1, "quarter", { notations: "<ornaments><trill-mark/><wavy-line type=\"start\"/></ornaments>" }) +
            note("E", 6, 1, "quarter", { extra: "<stem>down</stem>" }) +
            note("G", 4, 1, "quarter", { notations: "<ornaments><wavy-line type=\"stop\"/></ornaments>" }) +
            note("G", 4, 1, "quarter");
        return partwise([[attributes(1) + notes]]);
    }

    for (const scale of [1, 0.5, 0.25]) {
        it(`keeps a raised wavy line's wave above the note it was raised over at scale ${scale}`, async () => {
            const waves: { y: number, bottom: number }[] = [];
            const renderVibrato: any = (VF as any).Vibrato.renderVibrato;

            vi.spyOn((VF as any).Vibrato, "renderVibrato").mockImplementation((ctx: any, x: number, y: number, opts: any): any => {
                waves.push({ y, bottom: y + opts.wave_girth + opts.wave_height / 4 });
                return renderVibrato(ctx, x, y, opts);
            });
            await fixture.osmd.load(trillOverHighNote());
            fixture.rescale([scale]);
            const highNote: any = fixture.vfNotesOfStaff(0)[1];
            expect(highNote.keys).to.deep.equal(["en/6"]);

            const highNoteTop: number = Math.min(...highNote.getYs()) - highNote.getStave().getSpacingBetweenLines() / 2;
            expect(waves.length).to.be.greaterThan(0);
            for (const wave of waves) {

                expect(wave.bottom, `wave bottom ${wave.bottom}, note top ${highNoteTop}`).to.be.lessThan(highNoteTop);
            }
        });
    }
});
