import { StaffScaleFixture, attributes, note, partwise } from "../../Util/StaffScaleFixture";
import { expect } from "vitest";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { BoundingBox } from "../../../src/MusicalScore/Graphical/BoundingBox";

interface Box {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

describe("Staff scale of system-level marks", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    function rectsBox(elements: Element[]): Box {
        const box: Box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
        for (const element of elements) {
            const rects: Element[] = element.tagName.toLowerCase() === "rect" ? [element] : Array.from(element.querySelectorAll("rect"));
            for (const rect of rects) {
                const x: number = Number(rect.getAttribute("x"));
                const y: number = Number(rect.getAttribute("y"));
                box.left = Math.min(box.left, x);
                box.right = Math.max(box.right, x + Number(rect.getAttribute("width")));
                box.top = Math.min(box.top, y);
                box.bottom = Math.max(box.bottom, y + Number(rect.getAttribute("height")));
            }
        }
        return box;
    }

    function topLineY(staffLine: StaffLine): number {
        return (staffLine.Measures[0] as VexFlowMeasure).getVFStave().getYForLine(0);
    }

    function skylineTopOver(staffLine: StaffLine, box: Box): number {
        const staffLineX: number = staffLine.PositionAndShape.AbsolutePosition.x;
        const min: number = staffLine.SkyBottomLineCalculator.getSkyLineMinInRange(box.left / 10 - staffLineX, box.right / 10 - staffLineX);
        return (staffLine.PositionAndShape.AbsolutePosition.y + min) * 10;
    }

    describe("metronome mark", () => {

        async function renderMetronome(scale: number): Promise<number[]> {
            await fixture.loadScaled("test_metronome_display_sound_offset.musicxml", [scale]);
            const staffLine: StaffLine = fixture.firstSystem().StaffLines[0];
            const marks: Element[] = Array.from(fixture.container.querySelectorAll(".vf-stavetempo"));
            const placements: any[] = (fixture.osmd.GraphicSheet.GetCalculator as any).metronomePlacements;
            expect(marks.length).to.equal(2);
            return marks.map((mark: Element, index: number): number => {
                const box: DOMRect = (mark as SVGGraphicsElement).getBBox();
                const bottom: number = box.y + box.height - topLineY(staffLine);
                expect(bottom).to.be.lessThan(0);
                // The geometric context rounds extents to pixel columns/rows.
                expect(bottom).to.be.closeTo(placements[index].bounds.bottom, 1.5);
                expect(box.y - topLineY(staffLine)).to.be.closeTo(placements[index].bounds.top, 1.5);
                expect(skylineTopOver(staffLine, {
                    left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height
                })).to.be.at.most(box.y + 1.5);
                return bottom;
            });
        }

        it("keeps the full-size marks above the staff at their scale-1 distance and reserves their drawing", async () => {
            const baseline: number[] = await renderMetronome(1);
            for (const scale of [0.25, 0.5, 1, 2, 4]) {
                const bottoms: number[] = await renderMetronome(scale);
                bottoms.forEach((bottom: number, index: number): void => {
                    // Firefox getBBox() of the text varies by 1/32768 px between layouts.
                    expect(bottom, `bottom at ${scale}`).to.be.closeTo(baseline[index], 1e-4);
                });
            }
        });
    });

    describe("volta", () => {
        const scales: number[] = [0.25, 1, 2];

        async function renderVoltas(scale: number): Promise<{ top: number, hookHeight: number }> {
            await fixture.loadScaled("test_repeat_volta_simple.musicxml", [scale]);
            const staffLine: StaffLine = fixture.firstSystem().StaffLines[0];
            const voltas: Element[] = Array.from(fixture.container.querySelectorAll(".vf-volta"));
            expect(voltas.length).to.be.greaterThan(0);
            const topLine: number = topLineY(staffLine);
            for (const volta of voltas) {
                const box: Box = rectsBox([volta]);
                expect(box.top).to.be.at.least(0);
                expect(box.bottom).to.be.lessThan(topLine);

                const reserved: number = skylineTopOver(staffLine, { ...box, left: box.left + 4, right: box.right - 4 });
                expect(reserved).to.be.at.most(box.top);
                expect(box.top - reserved).to.be.at.most(1.5);
            }
            const all: Box = rectsBox(voltas);
            return { top: all.top - topLine, hookHeight: all.bottom - all.top };
        }

        it("keeps the bracket's distance above the staff and its size at every scale", async () => {
            const atScale1: { top: number, hookHeight: number } = await renderVoltas(1);
            expect(atScale1.hookHeight).to.be.greaterThan(0);
            for (const scale of scales) {
                const volta: { top: number, hookHeight: number } = await renderVoltas(scale);
                expect(volta.top, `top at ${scale}`).to.be.closeTo(atScale1.top, 1e-9);
                expect(volta.hookHeight, `hook height at ${scale}`).to.be.closeTo(atScale1.hookHeight, 1e-9);
            }
        });
    });

    describe("rehearsal mark", () => {

        function rehearsalOver(step: string, octave: number): string {
            const notes: string = [0, 1, 2, 3].map(() => note(step, octave, 1, "quarter", { extra: "<stem>down</stem>" })).join("");
            const rehearsal: string = "<direction placement=\"above\"><direction-type><rehearsal>B</rehearsal></direction-type></direction>";
            return partwise([[attributes(1) + notes, rehearsal + notes]]);
        }

        function rehearsalBox(): Box {
            const sections: Element[] = Array.from(fixture.container.querySelectorAll(".vf-stavesection"));
            expect(sections.length).to.equal(1);
            return rectsBox(sections);
        }

        function rehearsalSection(staffLine: StaffLine): any {
            return (staffLine.Measures.map(measure => (measure as VexFlowMeasure).getVFStave().getModifiers())
                .flat() as any[]).find(modifier => modifier.getCategory() === "stavesection");
        }

        function expectAboveStaff(staffLine: StaffLine, box: Box): void {
            const topLine: number = topLineY(staffLine);
            expect(box.top).to.be.at.least(0);
            expect(box.bottom).to.be.lessThan(topLine);
            if (rehearsalSection(staffLine).minBottomY !== undefined) { // lifted over what rises above the staff: the skyline reserves the box
                expect(skylineTopOver(staffLine, box)).to.be.at.most(box.top);
            }
        }

        const scales: number[] = [0.25, 0.5, 1, 2, 4];

        async function renderOverLowNotes(scale: number): Promise<number> {
            await fixture.osmd.load(rehearsalOver("E", 4));
            fixture.rescale([scale]);
            const staffLine: StaffLine = fixture.firstSystem().StaffLines[0];
            const box: Box = rehearsalBox();
            expectAboveStaff(staffLine, box);
            expect(rehearsalSection(staffLine).minBottomY).to.equal(undefined);
            return box.top - topLineY(staffLine);
        }

        for (const scale of scales) {
            it(`keeps the mark above the staff over a measure rest at scale ${scale}`, async () => {

                await fixture.loadScaled("test_rehearsal_marks_simple_one_measure.musicxml", [scale]);
                expectAboveStaff(fixture.firstSystem().StaffLines[0], rehearsalBox());
            });

            it(`lifts the mark over high notes, clear of them, at scale ${scale}`, async () => {
                await fixture.osmd.load(rehearsalOver("C", 7));
                fixture.rescale([scale]);
                const staffLine: StaffLine = fixture.firstSystem().StaffLines[0];
                const box: Box = rehearsalBox();
                expectAboveStaff(staffLine, box);

                const measure: VexFlowMeasure = staffLine.Measures[1] as VexFlowMeasure;
                for (const entry of measure.staffEntries) {
                    const entryBox: BoundingBox = entry.PositionAndShape;
                    const left: number = (entryBox.AbsolutePosition.x + entryBox.BorderMarginLeft) * 10;
                    const right: number = (entryBox.AbsolutePosition.x + entryBox.BorderMarginRight) * 10;
                    if (right < box.left || left > box.right) {
                        continue;
                    }
                    expect(box.bottom).to.be.at.most((entryBox.AbsolutePosition.y + entryBox.BorderMarginTop) * 10);
                }
            });
        }

        it("keeps the mark's distance above a staff with nothing above it at every scale", async () => {
            const atScale1: number = await renderOverLowNotes(1);
            for (const scale of scales) {
                expect(await renderOverLowNotes(scale), `at ${scale}`).to.be.closeTo(atScale1, 1e-9);
            }
        });
    });

    describe("repetition instruction", () => {
        const scales: number[] = [0.25, 0.5, 1, 2, 4];

        function repetitionBoxes(): Box[] {
            return Array.from(fixture.container.querySelectorAll(".vf-repetition")).map((element: Element): Box => {
                const shape: DOMRect = (element as SVGGraphicsElement).getBBox();
                return { left: shape.x, right: shape.x + shape.width, top: shape.y, bottom: shape.y + shape.height };
            });
        }

        async function renderRepetitions(scale: number): Promise<Box[]> {
            await fixture.loadScaled("test_Braille_DalSegno.musicxml", [scale]);
            const drawn: Box[] = repetitionBoxes();
            expect(drawn.length).to.equal(4);
            const relative: Box[] = [];
            const placedBoxes: Map<StaffLine, { startX: number, endX: number, top: number }[]> =
                (fixture.osmd.GraphicSheet.GetCalculator as any).placedWordRepetitionBoxes;
            for (const system of fixture.osmd.GraphicSheet.MusicPages[0].MusicSystems) {
                const staffLine: StaffLine = system.StaffLines[0];
                const topLine: number = topLineY(staffLine);
                const staffLineX: number = staffLine.PositionAndShape.AbsolutePosition.x;
                for (const placed of placedBoxes.get(staffLine) ?? []) {

                    const left: number = (staffLineX + placed.startX) * 10;
                    const right: number = (staffLineX + placed.endX) * 10;
                    const overlap: (other: Box) => number = (other: Box): number => Math.min(right, other.right) - Math.max(left, other.left);
                    const candidates: Box[] = drawn.filter(other => other.bottom < topLine + 10 && other.top > topLine - 100 &&
                        overlap(other) > 0);
                    expect(candidates.length, `drawings over [${left}, ${right}] at ${scale}`).to.be.greaterThan(0);
                    const box: Box = candidates.reduce((best, candidate) => overlap(candidate) > overlap(best) ? candidate : best);
                    expect(box.bottom, `bottom at ${scale}`).to.be.lessThan(topLine);

                    expect(box.top - topLine, `top at ${scale}`).to.be.closeTo(placed.top * 10, 2.5);
                    expect(box.bottom - topLine, `bottom at ${scale}`).to.be.closeTo((placed.top + 2) * 10, 2.5);
                    relative.push({ left: box.left, right: box.right, top: box.top - topLine, bottom: box.bottom - topLine });
                }
            }
            expect(relative.length).to.equal(drawn.length);
            return relative;
        }

        it("keeps the segno's distance above the staff at every scale", async () => {
            const segnoAtScale1: Box = (await renderRepetitions(1))[0];
            expect(segnoAtScale1.bottom).to.be.lessThan(-20);
            for (const scale of scales) {
                const segno: Box = (await renderRepetitions(scale))[0];
                expect(segno.top, `top at ${scale}`).to.be.closeTo(segnoAtScale1.top, 1e-6);
                expect(segno.bottom, `bottom at ${scale}`).to.be.closeTo(segnoAtScale1.bottom, 1e-6);
            }
        });
    });
});
