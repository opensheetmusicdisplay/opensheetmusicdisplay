
import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { StaffScaleFixture, attributes, note, partwise } from "../../Util/StaffScaleFixture";

function pianoScore(): string {
    const bass: string = "<backup><duration>192</duration></backup>" + note("C", 3, 192, "whole", { staff: 2, voice: 5 });
    const triplet: string = "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>";
    const measures: string[] = [
        attributes(48, true) +
        note("E", 5, 16, "eighth", { staff: 1, extra: triplet, notations: "<tuplet type=\"start\" bracket=\"yes\"/>" }) +
        note("F", 5, 16, "eighth", { staff: 1, extra: triplet }) +
        note("G", 5, 16, "eighth", { staff: 1, extra: triplet, notations: "<tuplet type=\"stop\"/>" }) +
        note("A", 4, 48, "quarter", { staff: 1 }) + note("A", 4, 96, "half", { staff: 1 }) + bass,
        note("F", 5, 48, "quarter", { staff: 1, extra: "<stem>down</stem>" }).repeat(4) + "<backup><duration>192</duration></backup>" +
        note("A", 4, 48, "quarter", { staff: 1, voice: 2, extra: "<stem>up</stem>" }).repeat(4) + bass,
        note("C", 5, 48, "quarter", { staff: 1 }) + note("D", 5, 48, "quarter", { staff: 1 }) +
        "<attributes><clef number=\"1\"><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef></attributes>" +
        note("E", 4, 96, "half", { staff: 1 }) + bass,
        note("C", 5, 3, "64th", { staff: 1 }).repeat(16) + note("C", 5, 24, "eighth", { staff: 1 }).repeat(6) +
        "<backup><duration>192</duration></backup>" + note("C", 3, 24, "eighth", { staff: 2, voice: 5 }).repeat(8),
    ];
    return partwise([measures]);
}

describe("Staff scale: modifiers", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    it("renders truncated systems with a scaled trill beyond the drawn range", async () => {
        await fixture.osmd.load(TestUtils.getScore("OSMD_function_test_Ornaments.xml"));
        fixture.osmd.EngravingRules.MaxSystemToDrawNumber = 2;
        fixture.osmd.Sheet.Staves.forEach(staff => staff.Scale = 0.8);
        expect(() => fixture.osmd.render()).to.not.throw();
    });

    it("skips a wavy line whose measure has no drawn system", async () => {
        await fixture.osmd.load(pianoScore());
        const entry: any = { parentStaffEntry: { parentMeasure: {} } };
        const bracket: any = { startNote: { getStave: (): any => ({}) } };
        expect(() => (fixture.osmd.GraphicSheet.GetCalculator as any).calculateWavyLineSkyBottomLine(entry, entry, bracket, undefined)).to.not.throw();
    });

});
