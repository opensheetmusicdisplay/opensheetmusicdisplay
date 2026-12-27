import { expect } from "vitest";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { BoundingBox } from "../../../src/MusicalScore/Graphical/BoundingBox";
import { GraphicalDashes } from "../../../src/MusicalScore/Graphical/GraphicalDashes";
import { GraphicalInstantaneousDynamicExpression } from "../../../src/MusicalScore/Graphical/GraphicalInstantaneousDynamicExpression";
import { GraphicalUnknownExpression } from "../../../src/MusicalScore/Graphical/GraphicalUnknownExpression";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";
import { TestUtils } from "../../Util/TestUtils";

/**
 * Where words are drawn: starting at their note for justify="left" or halign="left", and words above and below the
 * staff at one time as two labels.
 */
describe("Words placement", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        container.style.width = "1200px";
    });
    afterEach(() => {
        osmd?.clear();
        container.remove();
    });

    const note: string = "<note><pitch><step>B</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type></note>";

    function words(text: string, attributes: string = ""): string {
        return `<words${attributes}>${text}</words>`;
    }

    function direction(placement: string, content: string | string[], staff: number = 1): string {
        const types: string = [].concat(content).map((type: string): string => `<direction-type>${type}</direction-type>`).join("");
        return `<direction placement="${placement}">${types}<staff>${staff}</staff></direction>`;
    }

    /** Renders one 4/4 part: in each measure the directions before its second quarter note. */
    async function render(measures: string[], staves: number = 1): Promise<void> {
        const bars: string = measures.map((directions: string, index: number): string => {
            const attributes: string = index > 0 ? "" : "<attributes><divisions>1</divisions>" +
                `<time><beats>4</beats><beat-type>4</beat-type></time><staves>${staves}</staves>` +
                "<clef number=\"1\"><sign>G</sign><line>2</line></clef>" +
                (staves > 1 ? "<clef number=\"2\"><sign>G</sign><line>2</line></clef>" : "") + "</attributes>";
            const secondStaff: string = staves > 1 ?
                "<backup><duration>4</duration></backup>" + note.replace("</type>", "</type><staff>2</staff>").repeat(4) : "";
            return `<measure number="${index + 1}">${attributes}${note}${directions}${note.repeat(3)}${secondStaff}</measure>`;
        }).join("");
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
        await osmd.load("<?xml version=\"1.0\" encoding=\"UTF-8\"?><score-partwise version=\"4.0\"><part-list>" +
            `<score-part id="P1"><part-name>Part</part-name></score-part></part-list><part id="P1">${bars}</part></score-partwise>`);
        osmd.render();
    }

    function staffLine(staffIndex: number = 0): StaffLine {
        return osmd.GraphicSheet.MusicPages[0].MusicSystems[0].StaffLines[staffIndex];
    }

    function wordsLabels(staffIndex: number = 0): GraphicalUnknownExpression[] {
        return staffLine(staffIndex).AbstractExpressions.filter((expression): boolean =>
            expression instanceof GraphicalUnknownExpression) as GraphicalUnknownExpression[];
    }

    function label(text: string, staffIndex: number = 0): GraphicalUnknownExpression {
        const found: GraphicalUnknownExpression = wordsLabels(staffIndex).find((expression): boolean => expression.Label.Label.text === text);
        expect(found, `words "${text}"`).to.not.equal(undefined);
        return found;
    }

    /** "above" or "below" the staff (from y 0 to 4), by the label's borders. */
    function side(expression: GraphicalUnknownExpression): string {
        const box: BoundingBox = expression.Label.PositionAndShape;
        if (box.RelativePosition.y + box.BorderBottom <= 0.01) {
            return "above";
        }
        return box.RelativePosition.y + box.BorderTop >= 3.99 ? "below" : "inside";
    }

    it("starts words at their note for justify or halign \"left\", and centers them on it otherwise", async () => {
        await render([
            direction("above", words("centered words")),
            direction("above", words("justified words", " justify=\"left\"")),
            direction("above", words("aligned words", " halign=\"left\"")),
            direction("above", words("halign wins", " justify=\"left\" halign=\"center\"")),
            direction("above", words("dolce", " justify=\"left\""))
        ]);
        /** how far left of the words' position their text starts, as a fraction of its width */
        const leftOfPosition: (text: string) => number = (text: string): number => {
            const box: BoundingBox = label(text).Label.PositionAndShape;
            return -box.BorderLeft / (box.BorderRight - box.BorderLeft);
        };
        expect(leftOfPosition("centered words")).to.be.closeTo(0.5, 0.001);
        expect(leftOfPosition("halign wins")).to.be.closeTo(0.5, 0.001);
        for (const text of ["justified words", "aligned words", "dolce"]) {
            expect(leftOfPosition(text), text).to.be.closeTo(0, 0.001);
        }
        // the position itself is the note's: the center of the centered words, the left edge of the left-aligned ones
        const fromNote: (text: string, measure: number) => number = (text: string, measure: number): number =>
            label(text).Label.PositionAndShape.RelativePosition.x - staffLine().Measures[measure].PositionAndShape.RelativePosition.x -
            staffLine().Measures[measure].staffEntries[1].PositionAndShape.RelativePosition.x;
        expect(fromNote("justified words", 1)).to.be.closeTo(fromNote("halign wins", 3), 0.01);
        expect(fromNote("aligned words", 2)).to.be.closeTo(fromNote("halign wins", 3), 0.01);
    });

    it("draws words above and below the staff at one time as two labels, words of one side as one", async () => {
        await render([
            direction("above", words("slower")) + direction("below", words("A.")) + direction("above", words("freely"))
        ]);
        expect(wordsLabels().length).to.equal(2);
        expect(side(label("slower freely"))).to.equal("above");
        expect(side(label("A."))).to.equal("below");
    });

    it("puts only the words of a dynamic's side beside it, also words without a placement", async () => {
        await render([
            direction("above", words("over")) + `<direction><direction-type>${words("piu")}</direction-type></direction>` +
            direction("below", "<dynamics><f/></dynamics>")
        ]);
        const dynamic: GraphicalInstantaneousDynamicExpression = staffLine().AbstractExpressions.find((expression): boolean =>
            expression instanceof GraphicalInstantaneousDynamicExpression) as GraphicalInstantaneousDynamicExpression;
        const piu: BoundingBox = label("piu").Label.PositionAndShape;
        expect(side(label("over"))).to.equal("above");
        expect(piu.RelativePosition.x + piu.BorderMarginRight).to.be.closeTo(
            dynamic.PositionAndShape.RelativePosition.x + dynamic.PositionAndShape.BorderMarginLeft, 0.01);
    });

    it("draws the dashes after the words they follow where words above and below are at one time", async () => {
        const dashes: (placement: string, type: string, number: number) => string = (placement, type, number): string =>
            direction(placement, `<dashes type="${type}" number="${number}"/>`);
        await render([
            direction("above", [words("over"), "<dashes type=\"start\" number=\"1\"/>"]) +
            direction("below", [words("under"), "<dashes type=\"start\" number=\"2\"/>"]),
            dashes("above", "stop", 1) + dashes("below", "stop", 2)
        ]);
        const drawn: GraphicalDashes[] = staffLine().ExpressionDashes;
        expect(drawn.length).to.equal(2);
        for (const line of drawn) {
            const text: string = (line.Dashes.TextExpression as any).Label;
            const box: BoundingBox = label(text).Label.PositionAndShape;
            expect(line.Line.Start.x, `${text}: after its text`).to.be.greaterThan(box.RelativePosition.x + box.BorderRight - 0.01);
            expect(line.Line.Start.y > 4, `${text}: on its side`).to.equal(text === "under");
            expect(line.Line.Start.y, `${text}: level with its text`).to.be.within(
                box.RelativePosition.y + box.BorderTop, box.RelativePosition.y + box.BorderBottom);
        }
    });
});
