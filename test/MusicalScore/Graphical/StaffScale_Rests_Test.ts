import { expect } from "vitest";
import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { PointF2D } from "../../../src/Common/DataObjects/PointF2D";
import { GraphicalStaffEntry } from "../../../src/MusicalScore/Graphical/GraphicalStaffEntry";
import { unitInPixels } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMusicSheetDrawer";

describe("Staff scale: whole-measure rests", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();
    it("keeps the rest centre offset constant across staff scales", async () => {
        await fixture.loadScaled("test_repeat_jumps_at_measure_start.musicxml", [1, 1]);
        const offsets: () => number[] = () => fixture.vfNotesOfStaff(1).filter(n => n.isCenterAligned()).map(n => {
            const stave: any = n.getStave();
            return n.getNoteHeadBeginX() + n.getGlyphWidth() / 2 - (stave.getNoteStartX() + stave.getNoteEndX()) / 2;
        });
        const baseline: number[] = offsets();
        expect(baseline.length).to.be.greaterThan(0);
        for (const scale of [0.5, 1, 2, 4]) {
            fixture.rescale([1, scale]);
            offsets().forEach((offset, i) => expect(offset).to.be.closeTo(baseline[i], 0.5));
        }
    });
    for (const scale of [0.25, 1, 2, 4]) {
        it(`finds whole rests at their drawn centres at scale ${scale}`, async () => {
            await fixture.loadScaled("test_chord_symbol_position_whole_rest.musicxml", [scale]);
            let checked: number = 0;
            for (const measure of fixture.measuresOfStaff(0)) {
                for (const entry of measure.staffEntries) {
                    for (const voice of entry.graphicalVoiceEntries) {
                        const vf: any = (voice as any).vfStaveNote;
                        if (!vf?.isCenterAligned()) {
                            continue;
                        }
                        const centre: PointF2D = new PointF2D((vf.getNoteHeadBeginX() + vf.getGlyphWidth() / 2) / unitInPixels,
                            vf.getYs()[0] / unitInPixels - scale * 0.25);
                        expect(fixture.osmd.GraphicSheet.getClickedObjectOfType(centre, GraphicalStaffEntry)).to.equal(entry);
                        checked++;
                    }
                }
            }
            expect(checked).to.be.greaterThan(0);
        });
    }
});
