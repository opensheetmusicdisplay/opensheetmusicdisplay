import { expect } from "vitest";
import Vex from "vexflow";
import { StaffScaleFixture, recordingContext } from "../../Util/StaffScaleFixture";
import { TestUtils } from "../../Util/TestUtils";

describe("Staff scale: expression placement", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    function drawRepetitionText(stave: any, repetition: any, textWidth: number = 20): { x: number, y: number } {
        const { calls, context } = recordingContext({ measureText: (): any => ({ width: textWidth }) });
        stave.setContext(context);
        repetition.drawSymbolText(stave, 0, "D.C.", false);
        expect(calls.fillText.length).to.equal(1);
        const [, x, y] = calls.fillText[0];
        expect(Number.isFinite(x)).to.equal(true);
        return { x, y };
    }

    function expectPlacedByTextWidth(stave: any, repetition: any): void {
        expect(drawRepetitionText(stave, repetition, 30).x).to.be.closeTo(drawRepetitionText(stave, repetition, 20).x - 10, 1e-9);
    }

    for (const scale of [0.25, 0.5, 1]) {
        it(`places repetition text at its unscaled distance above the staff at ${scale}`, async () => {
            await fixture.loadScaled("test_staverepetitions_coda_etc.musicxml", [scale]);
            const stave: any = fixture.measuresOfStaff(0)[0].getVFStave();
            const repetition: any = new Vex.Flow.Repetition(Vex.Flow.Repetition.type.DC, 0, 0);
            const baseline: number = drawRepetitionText(stave, repetition).y - stave.getYForLine(0);
            expect(baseline).to.be.closeTo(-30, 1e-9);
            expectPlacedByTextWidth(stave, repetition);
            expect(baseline).to.be.lessThan(0);
            const boxes: any[] = (fixture.osmd.GraphicSheet.GetCalculator as any).placedWordRepetitionBoxes
                .get(fixture.measuresOfStaff(0)[0].ParentStaffLine);
            expect(boxes.length).to.be.greaterThan(0);
            const placedRepetition: any = stave.getModifiers().find((modifier: any) =>
                modifier.getCategory() === "repetitions");
            const drawn: { x: number, y: number } = drawRepetitionText(stave, placedRepetition);
            const drawnBaseline: number = (drawn.y - stave.getYForLine(0)) / 10;
            expect(boxes[0].top).to.be.closeTo(drawnBaseline - 1.5, 1e-9);
            expect(drawn.x).to.be.within(stave.getX() - 100, stave.getX() + stave.getWidth());
            expectPlacedByTextWidth(stave, placedRepetition);
        });
    }

    it("places repetition text on a TAB staff of the default size as before (its 13px line spacing isn't a scale)", async () => {
        await fixture.osmd.load(TestUtils.getScore("test_staff_scale_tab_repetition.musicxml"));
        fixture.osmd.render();
        const stave: any = fixture.measuresOfStaff(0)[0].getVFStave();
        expect(stave.options.spacing_between_lines_px).to.equal(13);
        const repetition: any = new Vex.Flow.Repetition(Vex.Flow.Repetition.type.DC, 0, 0);
        expect(drawRepetitionText(stave, repetition).y - stave.getYForLine(0)).to.be.closeTo(-61, 1e-9); // as on develop
        expectPlacedByTextWidth(stave, repetition);
    });
});
