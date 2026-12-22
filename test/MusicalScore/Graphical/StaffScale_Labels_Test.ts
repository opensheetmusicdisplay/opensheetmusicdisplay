import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { expect } from "vitest";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";
import { GraphicalLabel } from "../../../src/MusicalScore/Graphical/GraphicalLabel";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { BoundingBox } from "../../../src/MusicalScore/Graphical/BoundingBox";
import { GraphicalLine } from "../../../src/MusicalScore/Graphical/GraphicalLine";
import { OutlineAndFillStyleEnum } from "../../../src/MusicalScore/Graphical/DrawingEnums";
import { Fraction } from "../../../src/Common/DataObjects/Fraction";

describe("Staff scale: labels and the cursor line", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    function staffCentre(line: StaffLine): number {
        return line.PositionAndShape.RelativePosition.y + (line.TopLineOffset + line.BottomLineOffset) / 2;
    }

    function top(line: StaffLine): number {
        return line.PositionAndShape.RelativePosition.y;
    }

    function labelCentre(label: GraphicalLabel): number {
        const box: any = label.PositionAndShape;
        return box.RelativePosition.y + (box.BorderTop + box.BorderBottom) / 2;
    }
    function labelWithText(text: string): GraphicalLabel {
        const label: GraphicalLabel = fixture.firstSystem().Labels.find((l: GraphicalLabel) => l.Label.text === text);
        expect(label, `label "${text}"`).to.not.equal(undefined);
        return label;
    }

    it("keeps part and group labels centred on scaled staves", async () => {
        let scales: number[] = [0.5, 2, 1];
        await fixture.loadScaled("Beethoven_AnDieFerneGeliebte.xml", scales);
        const [voice, upper, lower] = fixture.firstSystem().StaffLines;
        expect(voice.Scale).to.equal(scales[0]);
        expect(labelCentre(labelWithText("Voice"))).to.be.closeTo(staffCentre(voice), 0.001);

        const braceMiddle: number = (top(upper) + top(lower) + lower.BottomLineOffset) / 2;
        expect(labelCentre(labelWithText("Piano"))).to.be.closeTo(braceMiddle, 0.001);
        if (scales[1] !== scales[2]) { // not the average of the staves' centres
            expect(Math.abs(braceMiddle - (staffCentre(upper) + staffCentre(lower)) / 2)).to.be.greaterThan(0.25);
        }
        scales = [2, 0.5];
        await fixture.loadScaled("test_group_name_only.musicxml", scales);
        const [first, last] = fixture.firstSystem().StaffLines;
        expect(first.Scale).to.equal(scales[0]);
        expect(last.Scale).to.equal(scales[1]);
        const topY: number = first.PositionAndShape.RelativePosition.y + first.TopLineOffset;
        const bottom: number = last.PositionAndShape.RelativePosition.y + last.BottomLineOffset;
        expect(labelCentre(labelWithText("Piano"))).to.be.closeTo((topY + bottom) / 2, 0.001);
    });
    it("preserves scale-one label positions with a custom StaffHeight", async () => {
        await fixture.loadScaled("Beethoven_AnDieFerneGeliebte.xml", [1, 1, 1], 6);
        const [voice, upper, lower] = fixture.firstSystem().StaffLines;
        expect(labelWithText("Voice").PositionAndShape.RelativePosition.y).to.equal(top(voice) + 2);
        expect(labelWithText("Piano").PositionAndShape.RelativePosition.y).to.equal((top(upper) + top(lower)) / 2 + 2);
        await fixture.loadScaled("test_group_name_only.musicxml", [1, 1], 6);
        const [first, last] = fixture.firstSystem().StaffLines;
        expect(labelWithText("Piano").PositionAndShape.RelativePosition.y).to.equal((top(first) + top(last)) / 2 + 2);
    });

    for (const scale of [0.25, 1, 4]) {
        it(`draws the cursor line from the top of the system to the bottom line of its last staff at scale ${scale}`, async () => {
            await fixture.loadScaled("test_repeat_da_capo_with_fine.musicxml", [scale]);
            const line: GraphicalLine = fixture.osmd.GraphicSheet.calculateCursorLineAtTimestamp(new Fraction(0, 1),
                                                                                         OutlineAndFillStyleEnum.PlaybackCursor);
            const system: { PositionAndShape: BoundingBox, StaffLines: StaffLine[] } = fixture.firstSystem();
            const lastStaffLine: StaffLine = system.StaffLines[system.StaffLines.length - 1];
            const lastStave: any = (lastStaffLine.Measures[0] as VexFlowMeasure).getVFStave();
            expect(line.Start.y).to.be.closeTo(system.PositionAndShape.AbsolutePosition.y, 1e-9);
            expect(line.End.y * 10).to.be.closeTo(lastStave.getYForLine(lastStave.options.num_lines - 1), 1e-6);
            expect(line.End.y - line.Start.y).to.be.closeTo(lastStaffLine.PositionAndShape.RelativePosition.y + 4 * scale, 1e-9);
        });
    }
});
