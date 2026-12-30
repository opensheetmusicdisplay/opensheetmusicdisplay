import { expect } from "vitest";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { BoundingBox } from "../../../src/MusicalScore/Graphical/BoundingBox";
import { GraphicalChordSymbolContainer } from "../../../src/MusicalScore/Graphical/GraphicalChordSymbolContainer";
import { GraphicalMeasure } from "../../../src/MusicalScore/Graphical/GraphicalMeasure";
import { EngravingRules } from "../../../src/MusicalScore/Graphical/EngravingRules";
import { TestUtils } from "../../Util/TestUtils";

/** A chord symbol label's box (without its margins), in the coordinates of its page. */
interface LabelBox {
    text: string;
    left: number;
    right: number;
    top: number;
    bottom: number;
}

/** The label boxes of the chord symbols of a measure, in the order of the MusicXML. */
function labelBoxes(osmd: OpenSheetMusicDisplay, measureIndex: number): LabelBox[] {
    const measure: GraphicalMeasure = osmd.GraphicSheet.MeasureList[measureIndex][0];
    const containers: GraphicalChordSymbolContainer[] = [];
    for (const staffEntry of measure.staffEntries) {
        containers.push(...staffEntry.graphicalChordContainers);
    }
    return containers.map((container: GraphicalChordSymbolContainer): LabelBox => {
        const box: BoundingBox = container.GraphicalLabel.PositionAndShape;
        box.calculateAbsolutePosition();
        const { x, y } = box.AbsolutePosition;
        return {
            text: container.GraphicalLabel.Label.text,
            left: x + box.BorderLeft, right: x + box.BorderRight,
            top: y + box.BorderTop, bottom: y + box.BorderBottom,
        };
    });
}

/** Expects each label to be at the x position of the one before it, and over it (above the staff) or under it (below). */
function expectStacked(boxes: LabelBox[], below: boolean = false): void {
    for (let i: number = 1; i < boxes.length; i++) {
        const [base, alternate] = [boxes[i - 1], boxes[i]];
        expect(alternate.left, `x of ${alternate.text}`).to.be.closeTo(base.left, 0.000001);
        if (below) {
            expect(alternate.top, `${alternate.text} under ${base.text}`).to.be.at.least(base.bottom);
        } else {
            expect(alternate.bottom, `${alternate.text} over ${base.text}`).to.be.at.most(base.top);
        }
    }
}

/** The vertical gap between a label and the label stacked over or under it. */
function verticalGap(base: LabelBox, alternate: LabelBox, below: boolean = false): number {
    return below ? alternate.top - base.bottom : base.top - alternate.bottom;
}

/** The vertical gap between the first two labels of a measure. */
function stackGap(osmd: OpenSheetMusicDisplay, measureIndex: number, below: boolean = false): number {
    const [base, alternate] = labelBoxes(osmd, measureIndex);
    return verticalGap(base, alternate, below);
}

/** Expects no two of the labels to overlap. */
function expectNoOverlap(boxes: LabelBox[]): void {
    for (let i: number = 0; i < boxes.length; i++) {
        for (const other of boxes.slice(i + 1)) {
            const overlap: boolean = boxes[i].left < other.right && other.left < boxes[i].right &&
                boxes[i].top < other.bottom && other.top < boxes[i].bottom;
            expect(overlap, `${boxes[i].text} overlaps ${other.text}`).to.equal(false);
        }
    }
}

describe("Alternate chord symbols (<harmony type=\"alternate\">)", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeAll(async () => {
        container = TestUtils.getDivElement(document);
        container.style.width = "1200px";
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
        await osmd.load(TestUtils.getScore("test_chord_symbols_alternate.musicxml"));
        osmd.render();
    });

    afterAll(() => {
        document.body.removeChild(container);
    });

    it("stacks them over the chord symbol before them", () => {
        const boxes: LabelBox[] = labelBoxes(osmd, 0);
        expect(boxes.map(box => box.text)).to.deep.equal(["Dm7", "Bm7", "C", "F#m7b5", "G7"]);
        expectStacked(boxes.slice(0, 2));
        expectStacked(boxes.slice(2, 4));
        expectNoOverlap(boxes);
    });

    it("spaces the following chord symbols after the widest one of a stack", () => {
        // the widest one is the alternate (measure 7: on the next notes, 12: on the same note), or the one under it (measure 8)
        for (const measureIndex of [6, 7, 11]) {
            const [base, alternate, next] = labelBoxes(osmd, measureIndex);
            expectStacked([base, alternate]);
            expect(next.left, `${next.text} in measure ${measureIndex + 1}`).to.be.at.least(Math.max(base.right, alternate.right));
            expect(next.top, `${next.text} in measure ${measureIndex + 1}`).to.be.closeTo(base.top, 0.000001);
        }
        // during a whole measure rest, where there are no notes to space them by
        const wholeRest: LabelBox[] = labelBoxes(osmd, 8);
        expect(wholeRest.map(box => box.text)).to.deep.equal(["C", "F9(#11)", "G"]);
        expect(wholeRest[2].left, "G in measure 9").to.be.at.least(wholeRest[1].right);
    });

    it("leaves the same space after a stack during a whole measure rest as after a single chord symbol", () => {
        const [stacked, , afterStack] = labelBoxes(osmd, 9); // F with an alternate F, G
        const [single, afterSingle] = labelBoxes(osmd, 10); // F, G
        expect(afterStack.left - stacked.left).to.be.closeTo(afterSingle.left - single.left, 0.000001);
    });

    it("stacks several, also over a whole measure rest", () => {
        const highNote: LabelBox[] = labelBoxes(osmd, 1);
        expect(highNote.map(box => box.text)).to.deep.equal(["C", "Am", "Em"]);
        expectStacked(highNote);
        const wholeRest: LabelBox[] = labelBoxes(osmd, 2);
        expect(wholeRest.map(box => box.text)).to.deep.equal(["F", "Dm7"]);
        expectStacked(wholeRest);
    });

    it("stacks them where there is no note, e.g. in the middle of a whole measure rest", () => {
        const boxes: LabelBox[] = labelBoxes(osmd, 5);
        expect(boxes.map(box => box.text)).to.deep.equal(["Dm7", "Bm7"]);
        expectStacked(boxes);
    });

    it("stacks them under the chord symbol before them below the staff", () => {
        expectStacked(labelBoxes(osmd, 3).slice(0, 2), true);
    });

    it("keeps chord symbols side by side without the type, or with another <offset>", () => {
        const boxes: LabelBox[] = labelBoxes(osmd, 4);
        expect(boxes.map(box => box.text)).to.deep.equal(["C", "F", "G", "Em"]);
        for (let i: number = 1; i < boxes.length; i++) {
            expect(boxes[i].left, `${boxes[i].text} after ${boxes[i - 1].text}`).to.be.above(boxes[i - 1].right);
        }
    });

    it("places them the same way when rendering again", () => {
        const firstRender: LabelBox[][] = osmd.GraphicSheet.MeasureList.map((_, index) => labelBoxes(osmd, index));
        osmd.render();
        expect(osmd.GraphicSheet.MeasureList.map((_, index) => labelBoxes(osmd, index))).to.deep.equal(firstRender);
    });

    it("keeps the stack spacing fixed when ChordSymbolYOffset changes", () => {
        const rules: EngravingRules = osmd.EngravingRules;
        const aboveBefore: number = stackGap(osmd, 0);
        const belowBefore: number = stackGap(osmd, 3, true);
        try {
            rules.ChordSymbolYOffset += 0.5;
            osmd.render();
            expect(stackGap(osmd, 0)).to.be.closeTo(aboveBefore, 0.000001);
            expect(stackGap(osmd, 3, true)).to.be.closeTo(belowBefore, 0.000001);
        } finally {
            rules.ChordSymbolYOffset -= 0.5;
            osmd.render();
        }
    });

    it("controls the stack spacing above and below with ChordSymbolStackYSpacing", () => {
        const rules: EngravingRules = osmd.EngravingRules;
        expect(rules.ChordSymbolStackYSpacing).to.equal(0.1);
        const aboveBefore: number = stackGap(osmd, 0);
        const belowBefore: number = stackGap(osmd, 3, true);
        try {
            rules.ChordSymbolStackYSpacing += 0.5;
            osmd.render();
            expect(stackGap(osmd, 0) - aboveBefore).to.be.closeTo(0.5, 0.000001);
            expect(stackGap(osmd, 3, true) - belowBefore).to.be.closeTo(0.5, 0.000001);
        } finally {
            rules.ChordSymbolStackYSpacing -= 0.5;
            osmd.render();
        }
    });

    it("tightens the stack spacing below the staff", () => {
        const aboveGap: number = stackGap(osmd, 0);
        const belowGap: number = stackGap(osmd, 3, true);
        expect(belowGap).to.be.closeTo(aboveGap, 0.000001);
        expect(belowGap).to.be.closeTo(osmd.EngravingRules.ChordSymbolStackYSpacing + 0.1, 0.000001);
    });
});
