
import { expect } from "vitest";
import Vex from "vexflow";
import VF = Vex.Flow;
import { StaffScaleFixture, attributes, note, partwise } from "../../Util/StaffScaleFixture";

describe("Staff scale: notation", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    it("keeps the measure widths continuous around scale 1, with ornaments (they take no width, as at scale 1)", async () => {
        const minimumWidths: (scale: number) => Promise<number[]> = async (scale: number): Promise<number[]> => {
            await fixture.loadScaled("OSMD_function_test_all.xml", [scale]);
            return fixture.osmd.GraphicSheet.MeasureList.slice(0, 12).map(measures => measures[0].minimumStaffEntriesWidth);
        };
        const atDefault: number[] = await minimumWidths(1);
        const almostDefault: number[] = await minimumWidths(0.999);
        atDefault.forEach((width, i) => expect(almostDefault[i], `measure ${i + 1}`).to.be.closeTo(width, 0.05));
    });

    it("scales the end clef of a lower staff that first got the upper staff's end clef, invisible", async () => {
        const staves: string = note("C", 5, 4, "whole") + "<backup><duration>4</duration></backup>" + note("C", 3, 4, "whole", { staff: 2 });
        const xml: string = partwise([[attributes(1, true) + staves,
            '<attributes><clef number="1"><sign>F</sign><line>4</line></clef><clef number="2"><sign>G</sign><line>2</line></clef></attributes>' +
            staves]]);
        const endClefHeight: (scale: number) => Promise<number> = async (scale: number): Promise<number> => {
            await fixture.osmd.load(xml);
            fixture.rescale([1, scale]);
            const clef: any = fixture.measuresOfStaff(1)[0].getVFStave().getModifiers(VF.StaveModifier.Position.END, "clefs")[0];
            return clef.glyph.getMetrics().height;
        };
        const atDefault: number = await endClefHeight(1);
        expect(await endClefHeight(0.6)).to.be.closeTo(atDefault * 0.6, 0.01);
    });
});
