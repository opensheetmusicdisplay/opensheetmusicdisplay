import { expect, vi } from "vitest";
import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { GraphicalSlur } from "../../../src/MusicalScore/Graphical/GraphicalSlur";
import { EngravingRules } from "../../../src/MusicalScore/Graphical/EngravingRules";
import { GraphicalNote } from "../../../src/MusicalScore/Graphical/GraphicalNote";
import { PointF2D } from "../../../src/Common/DataObjects/PointF2D";
import { BoundingBox } from "../../../src/MusicalScore/Graphical/BoundingBox";
import { GraphicalCurve } from "../../../src/MusicalScore/Graphical/GraphicalCurve";

describe("Staff scale of a slur across staves", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    for (const scales of [[1, 0.5]]) {
        it(`keeps each tip 1 staff space of its own staff from its note centre with the staves at ${scales}`, async () => {
            const tips: { start: number, end: number, startScale: number, endScale: number }[] = [];
            const original: any = GraphicalSlur.prototype.calculateCurveCrossStaff;
            vi.spyOn(GraphicalSlur.prototype, "calculateCurveCrossStaff").mockImplementation(function(this: any, rules: EngravingRules): boolean {
                const result: boolean = original.call(this, rules);
                if (result) {
                    const startNote: GraphicalNote = rules.GNote(this.slur.StartNote);
                    const endNote: GraphicalNote = rules.GNote(this.slur.EndNote);

                    const lineY: number = startNote.parentVoiceEntry.parentStaffEntry.parentMeasure.ParentStaffLine.PositionAndShape.AbsolutePosition.y;
                    tips.push({
                        end: Math.abs(this.bezierEndPt.y - (endNote.PositionAndShape.AbsolutePosition.y - lineY)),
                        endScale: endNote.parentVoiceEntry.parentStaffEntry.parentMeasure.ParentStaffLine.Scale,
                        start: Math.abs(this.bezierStartPt.y - (startNote.PositionAndShape.AbsolutePosition.y - lineY)),
                        startScale: startNote.parentVoiceEntry.parentStaffEntry.parentMeasure.ParentStaffLine.Scale,
                    });
                }
                return result;
            });
            expect(fixture.osmd.EngravingRules.SlurNoteHeadYOffset).to.equal(0.5);
            await fixture.loadScaled("test_slur_across_staves_left_to_right_hand.musicxml", scales);
            expect(fixture.firstSystem().StaffLines.map(line => line.Scale)).to.deep.equal(scales);
            expect(tips.length).to.be.greaterThan(0);
            for (const tip of tips) {

                expect([tip.startScale, tip.endScale]).to.deep.equal([scales[1], scales[0]]);
                expect(tip.start, "start tip").to.be.closeTo(1 * tip.startScale, 1e-9);
                expect(tip.end, "end tip").to.be.closeTo(1 * tip.endScale, 1e-9);
            }
        });
    }
});

describe("Staff scale: softening a slur's control points", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    /** The steps as before (at staffScale 1, develop's loop, with steps of 1), or undefined if they don't stop within maxSteps. */
    function plainSteps(startY: number, endY: number, limit: number, staffScale: number, maxSteps: number = 10000):
        { startY: number, endY: number } {
        let controlPointYDiff: number = startY - endY;
        let steps: number = 0;
        while (limit && Math.abs(controlPointYDiff) > limit * staffScale) {
            if (++steps > maxSteps) {
                return undefined;
            }
            if (controlPointYDiff < 0) {
                startY += staffScale;
                endY -= staffScale;
            } else {
                startY -= staffScale;
                endY += staffScale;
            }
            controlPointYDiff = startY - endY;
        }
        return { startY, endY };
    }

    function soften(startY: number, endY: number, limit: number, staffScale: number): { startY: number, endY: number } {
        const slur: any = Object.create(GraphicalSlur.prototype);
        slur.rules = { SlurMaximumYControlPointDistance: limit };
        const start: PointF2D = new PointF2D(1, startY);
        const end: PointF2D = new PointF2D(2, endY);
        slur.softenControlPoints(start, end, staffScale);
        expect([start.x, end.x]).to.deep.equal([1, 2]);
        return { startY: start.y, endY: end.y };
    }

    for (const [limit, staffScale, startY, endY] of [[0.5, 2, 0, 2.5], [0.5, 1, 0, 1.2], [0.5, 1, 3.1, -0.1]]) {
        it(`stops at the edge of a band of ${limit} at scale ${staffScale}, which the steps jump over (${startY}, ${endY})`, () => {
            expect(plainSteps(startY, endY, limit, staffScale)).to.equal(undefined);
            const result: { startY: number, endY: number } = soften(startY, endY, limit, staffScale);
            const diff: number = startY - endY;
            expect(result.startY - result.endY).to.be.closeTo(Math.sign(diff) * limit * staffScale, 1e-12);
            expect(result.startY + result.endY).to.be.closeTo(startY + endY, 1e-12);
        });
    }

    it("gives exactly the result of the steps as before wherever they stop, and stops in the band otherwise", () => {
        let stopping: number = 0;
        let endless: number = 0;
        for (const limit of [0.5, 1.5, 0.3, 2.5]) {
            for (const staffScale of [1, 2, 0.5, 0.7]) {
                for (let i: number = 0; i <= 400; i++) {
                    const startY: number = (i - 200) * 0.037 + 0.011;
                    const endY: number = 0.4 - (i % 7) * 0.13;
                    const expected: { startY: number, endY: number } = plainSteps(startY, endY, limit, staffScale);
                    const result: { startY: number, endY: number } = soften(startY, endY, limit, staffScale);
                    if (expected) {
                        stopping++;
                        expect(result, `${limit} ${staffScale} ${startY} ${endY}`).to.deep.equal(expected);
                    } else {
                        endless++;
                        expect(Math.abs(result.startY - result.endY)).to.be.at.most(limit * staffScale + 1e-12);
                    }
                }
            }
        }
        expect(stopping).to.be.greaterThan(1000);
        expect(endless).to.be.greaterThan(100);
    });

    for (const staffScale of [1, 0.5]) {
        it(`takes the plain steps up to the step cutoff, and moves to the band's edge beyond it, at scale ${staffScale}`, () => {
            const limit: number = 3;
            const cutoff: number = (GraphicalSlur as any).maxSofteningSteps;
            expect(cutoff).to.equal(10000);

            const under: number = 2 * staffScale * cutoff;
            const plain: { startY: number, endY: number } = plainSteps(under, 0, limit, staffScale, 2 * cutoff);
            expect(plain.startY - plain.endY).to.equal(2 * staffScale);
            expect(soften(under, 0, limit, staffScale)).to.deep.equal(plain);

            const over: number = under + 2 * staffScale;
            const plainOver: { startY: number, endY: number } = plainSteps(over, 0, limit, staffScale, 2 * cutoff);
            expect(plainOver.startY - plainOver.endY).to.equal(2 * staffScale);
            const result: { startY: number, endY: number } = soften(over, 0, limit, staffScale);
            expect(result.startY - result.endY).to.equal(limit * staffScale);
            expect(result.startY + result.endY).to.equal(over);
        });
    }

    it("keeps the known result of the steps with a band of 1.5 at scale 1", () => {

        expect(soften(10, 2.75, 1.5, 1)).to.deep.equal({ startY: 7, endY: 5.75 });

        expect(soften(-3, 1, 1.5, 1)).to.deep.equal({ startY: -1, endY: -1 });
    });

    it("does nothing without SlurMaximumYControlPointDistance (the default)", () => {
        expect(fixture.osmd.EngravingRules.SlurMaximumYControlPointDistance).to.equal(undefined);
        expect(soften(10, -3, undefined, 2)).to.deep.equal({ startY: 10, endY: -3 });
    });

    for (const limit of [-1, 0, NaN]) {
        it(`treats a limit of ${limit} as unset and leaves the control points unchanged`, () => {
            for (const [startY, endY] of [[2, 2], [2, 4], [0, 0], [10, -3]]) {
                expect(soften(startY, endY, limit, 1), `${startY} ${endY}`).to.deep.equal({ startY, endY });
                expect(soften(startY, endY, limit, 0.5), `${startY} ${endY} at 0.5`).to.deep.equal({ startY, endY });
            }
        });
    }

    function expectSaneSlurs(inside: boolean): number {
        let checked: number = 0;
        for (const system of fixture.systems()) {
            const box: BoundingBox = system.PositionAndShape;
            const tolerance: number = 0.01;
            for (const staffLine of system.StaffLines) {

                const lineX: number = staffLine.PositionAndShape.AbsolutePosition.x;
                const lineY: number = staffLine.PositionAndShape.AbsolutePosition.y;
                for (const slur of staffLine.GraphicalSlurs) {
                    const points: PointF2D[] = [slur.bezierStartPt, slur.bezierStartControlPt, slur.bezierEndControlPt, slur.bezierEndPt];
                    expect(points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)), `bezier points ${JSON.stringify(points)}`)
                        .to.equal(true);
                    for (let index: number = 0; inside && index < (GraphicalCurve as any).bezierCurveStepSize; index++) {
                        const point: PointF2D = slur.calculateCurvePointAtIndex(index / (GraphicalCurve as any).bezierCurveStepSize);
                        expect(lineX + point.x, `curve point ${index} x`).to.be.within(
                            box.AbsolutePosition.x + box.BorderMarginLeft - tolerance, box.AbsolutePosition.x + box.BorderMarginRight + tolerance);
                        expect(lineY + point.y, `curve point ${index} y`).to.be.within(
                            box.AbsolutePosition.y + box.BorderMarginTop - tolerance, box.AbsolutePosition.y + box.BorderMarginBottom + tolerance);
                    }
                    checked++;
                }
            }
        }
        return checked;
    }

    async function renderWithExponent(exponent: number): Promise<void> {
        fixture.osmd.EngravingRules.SlurFlattenToObstacle = false;
        fixture.osmd.EngravingRules.SlurMaximumYControlPointDistance = 1;
        fixture.osmd.EngravingRules.SlurHeightStaffScaleExponent = exponent;
        await fixture.loadScaled("test_slurs_long_steep_arc_flattening_chopin.musicxml", [4]);
        expect(fixture.firstSystem().StaffLines[0].Scale).to.equal(4);
    }

    for (const exponent of [30, Infinity, -Infinity, NaN]) {

        it(`renders extreme slur height exponent ${exponent} without stalling, with finite slurs inside their systems`, async () => {
            await renderWithExponent(exponent);
            expect(expectSaneSlurs(true)).to.be.greaterThan(0);
        }, 5000);
    }

    for (const sample of ["test_slur_unattached_end_to_barline.musicxml", "test_slurs_highNotes.musicxml"]) {
        for (const scale of [2, 1]) {
            it(`renders ${sample} with SlurMaximumYControlPointDistance 0.5 at scale ${scale}`, async () => {
                const softened: number[] = [];
                const original: any = (GraphicalSlur.prototype as any).softenControlPoints;
                vi.spyOn(GraphicalSlur.prototype as any, "softenControlPoints").mockImplementation(function(this: any, ...args: any[]): void {
                    original.apply(this, args);
                    softened.push(args[0].y - args[1].y);
                });
                fixture.osmd.EngravingRules.SlurMaximumYControlPointDistance = 0.5;
                await fixture.loadScaled(sample, [scale]);
                expect(fixture.firstSystem().StaffLines[0].Scale).to.equal(scale);
                expect(softened.length).to.be.greaterThan(0);
                for (const diff of softened) {
                    expect(Math.abs(diff)).to.be.at.most(0.5 * scale + 1e-9);
                }
            });
        }
    }
});
