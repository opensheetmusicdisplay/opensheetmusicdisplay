import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { GraphicalMeasure } from "../../../src/MusicalScore/Graphical/GraphicalMeasure";
import { GraphicalLabel } from "../../../src/MusicalScore/Graphical/GraphicalLabel";
import { GraphicalContinuousDynamicExpression } from "../../../src/MusicalScore/Graphical/GraphicalContinuousDynamicExpression";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { unitInPixels } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMusicSheetDrawer";

/**
 * MusicXML's <direction directive="yes"> aligns the left side of the direction with the left side of the time signature,
 * or without one with the first element of the measure (#1392). Before, the words were centered on the first note or on
 * the whole measure rest.
 */
describe("Words with directive=\"yes\"", () => {
    let container: HTMLElement;
    beforeEach(() => {
        container = document.createElement("div");
        container.style.width = "1300px";
        document.body.appendChild(container);
    });
    afterEach(() => {
        container.remove();
    });

    async function render(score: Document): Promise<OpenSheetMusicDisplay> {
        const osmd: OpenSheetMusicDisplay = TestUtils.createOpenSheetMusicDisplay(container);
        osmd.setOptions({ newSystemFromXML: true });
        await osmd.load(score);
        osmd.render();
        return osmd;
    }

    /** The x position of the left side of each words label in its staffline. */
    function labelLefts(osmd: OpenSheetMusicDisplay): Map<string, number> {
        const lefts: Map<string, number> = new Map();
        for (const system of osmd.GraphicSheet.MusicPages[0].MusicSystems) {
            for (const expression of system.StaffLines[0].AbstractExpressions) {
                if (expression instanceof GraphicalContinuousDynamicExpression) { // "cresc.": its box is positioned, not its label
                    lefts.set(expression.Label.Label.text,
                        expression.PositionAndShape.RelativePosition.x + expression.PositionAndShape.BorderMarginLeft);
                    continue;
                }
                const label: GraphicalLabel = expression.Label;
                lefts.set(label.Label.text, label.PositionAndShape.RelativePosition.x + label.PositionAndShape.BorderLeft);
            }
        }
        return lefts;
    }

    it("aligns them with the time signature, or without one with the first element of the measure", async () => {
        const osmd: OpenSheetMusicDisplay = await render(TestUtils.getScore("test_words_directive_alignment_1392.musicxml"));
        const lefts: Map<string, number> = labelLefts(osmd);
        const measures: GraphicalMeasure[] = osmd.GraphicSheet.MeasureList.map((staves: GraphicalMeasure[]) => staves[0]);

        /** The x position of a measure's time or key signature in its staffline. */
        const signatureX: (measure: GraphicalMeasure, category: string) => number = (measure, category): number => {
            const stave: any = (measure as VexFlowMeasure).getVFStave();
            const signature: any = stave.getModifiers().find((modifier: any) => modifier.getCategory() === category);
            return measure.PositionAndShape.RelativePosition.x + (signature.getX() - stave.getX()) / unitInPixels;
        };
        expect(lefts.get("Allegro"), "over a whole measure rest").to.be.closeTo(signatureX(measures[0], "timesignatures"), 0.1);
        expect(lefts.get("espressivo"), "with a key change").to.be.closeTo(signatureX(measures[10], "keysignatures"), 0.1);
        expect(lefts.get("cresc."), "a verbal dynamic").to.be.closeTo(signatureX(measures[12], "timesignatures"), 0.1);

        /** The x position of the left side of a measure's first note (and its accidental, without its lyrics). */
        const firstNoteX: (measure: GraphicalMeasure) => number = (measure: GraphicalMeasure): number => {
            const note: any = (measure.staffEntries[0].graphicalVoiceEntries[0] as VexFlowVoiceEntry).vfStaveNote;
            const stave: any = (measure as VexFlowMeasure).getVFStave();
            const left: number = note.getAbsoluteX() - note.getMetrics().modLeftPx - note.getMetrics().extraLeftPx;
            return measure.PositionAndShape.RelativePosition.x + (left - stave.getX()) / unitInPixels;
        };
        expect(lefts.get("con brio"), "without a time signature").to.be.closeTo(firstNoteX(measures[1]), 0.1);
        expect(measures[5].ParentStaffLine).to.not.equal(measures[0].ParentStaffLine);
        expect(lefts.get("Vivace"), "at a system start: not over the repeated clef").to.be.closeTo(firstNoteX(measures[5]), 0.1);
        expect(lefts.get("sempre"), "not moved by a long lyric").to.be.closeTo(firstNoteX(measures[19]), 0.1);
        expect(lefts.get("sempre")).to.be.above(measures[19].PositionAndShape.RelativePosition.x);
        // a centered rest, a multiple measure rest or a note after a <forward> is not where the measure starts
        for (const [text, measure] of [["dolce", measures[6]], ["tacet", measures[13]],
            ["sotto voce", measures[16]]] as [string, GraphicalMeasure][]) {
            expect(lefts.get(text), text).to.be.closeTo(
                measure.PositionAndShape.RelativePosition.x + measure.beginInstructionsWidth + osmd.EngravingRules.RhythmRightMargin, 0.1);
        }
    });

    it("keeps them clear of a metronome mark in the same or the next direction", async () => {
        await render(TestUtils.getScore("test_words_directive_alignment_1392.musicxml"));
        const marks: DOMRect[] = Array.from(container.querySelectorAll(".vf-stavetempo"), mark => mark.getBoundingClientRect());
        expect(marks.length).to.equal(2);
        for (const text of ["Adagio", "Grave"]) {
            const words: DOMRect = Array.from(container.querySelectorAll("text"))
                .find(element => element.textContent === text).getBoundingClientRect();
            for (const mark of marks) {
                expect(mark.right <= words.left || mark.left >= words.right || mark.bottom <= words.top || mark.top >= words.bottom,
                    text).to.equal(true);
            }
        }
    });

    it("doesn't move words inside a measure, with their own default-x or without the attribute", async () => {
        const score: Document = TestUtils.getScore("test_words_directive_alignment_1392.musicxml");
        const lefts: Map<string, number> = labelLefts(await render(score));
        const withoutAttribute: Document = score.cloneNode(true) as Document;
        for (const direction of Array.from(withoutAttribute.getElementsByTagName("direction"))) {
            direction.removeAttribute("directive");
        }
        container.innerHTML = "";
        const leftsWithout: Map<string, number> = labelLefts(await render(withoutAttribute));
        for (const text of ["Andante", "Presto", "Largo", "cantabile", "Allegretto", "leggiero con amore"]) {
            expect(lefts.get(text), text).to.be.closeTo(leftsWithout.get(text), 0.01);
        }
        expect(lefts.get("Allegro")).to.be.below(leftsWithout.get("Allegro"));
    });
});
