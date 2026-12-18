import { expect } from "vitest";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { AlignmentType, RepetitionInstruction, RepetitionInstructionEnum } from
    "../../../src/MusicalScore/VoiceData/Instructions/RepetitionInstruction";
import { SourceMeasure } from "../../../src/MusicalScore/VoiceData/SourceMeasure";
import { TestUtils } from "../../Util/TestUtils";

describe("Repetition instructions under a multi-measure ending (#2034)", () => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(async () => {
        div = TestUtils.getDivElement(document);
        osmd = TestUtils.createOpenSheetMusicDisplay(div);
        osmd.setOptions({ stretchLastSystemLine: true });
        osmd.EngravingRules.VoiceSpacingAddendVexflow = 1; // fit the five measures on one line even at the narrow width
        const rest: string = "<note><rest/><duration>4</duration><type>whole</type></note>";
        await osmd.load(`<?xml version="1.0" encoding="UTF-8"?>
            <score-partwise version="4.0">
                <part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list>
                <part id="P1">
                    <measure number="1">
                        <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
                            <clef><sign>G</sign><line>2</line></clef></attributes>
                        ${rest}
                    </measure>
                    <measure number="2">
                        <barline location="left"><ending number="1" type="start"/></barline>
                        ${rest}
                        <direction><direction-type><words>To Coda</words></direction-type><sound tocoda="coda"/></direction>
                    </measure>
                    <measure number="3">${rest}</measure>
                    <measure number="4">
                        ${rest}
                        <direction><direction-type><words>D.C. al Coda</words></direction-type><sound dacapo="yes"/></direction>
                        <barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>
                    </measure>
                    <measure number="5">
                        <direction><direction-type><coda/></direction-type><sound coda="coda"/></direction>
                        ${rest}
                    </measure>
                </part>
            </score-partwise>`);
    });

    afterEach(() => {
        osmd.clear();
        div.remove();
    });

    it("keeps both marks at their default height as the score narrows and widens again", () => {
        for (const width of [1050, 520, 1050]) {
            div.style.width = `${width}px`;
            osmd.render();
            const measures: VexFlowMeasure[] = osmd.GraphicSheet.MeasureList.slice(1, 4).map(staves => staves[0] as VexFlowMeasure);
            const marks: SVGGraphicsElement[] = [measures[0], measures[2]].map(measure =>
                measure.getSVGGElement().querySelector<SVGGraphicsElement>(".vf-repetition"));
            expect(marks.map(mark => mark.textContent)).to.deep.equal(["To", "D.C. al"]);
            expect(marks[1].getBBox().x < measures[2].getVFStave().getX(), `D.C. starts in measure 3 at ${width}px`).to.equal(width === 520);
            const staffTop: number = measures[0].getVFStave().getYForLine(0);
            const voltas: DOMRect[] = measures.map(measure => measure.getSVGGElement().querySelector<SVGGraphicsElement>(".vf-volta").getBBox());
            for (const mark of marks) {
                const baseline: number = Number(mark.querySelector("text").getAttribute("y"));
                // VexFlow draws the baseline three staff spaces above the top line in the absence of an obstacle.
                expect(staffTop - baseline, `${mark.textContent} above the staff at ${width}px`).to.be.closeTo(30, 0.1);
                expect(mark.getBBox().y, `${mark.textContent} below the bracket at ${width}px`).to.be.greaterThan(voltas[0].y + 1);
            }
            for (const segment of voltas) {
                expect(segment.y, `level bracket at ${width}px`).to.be.closeTo(voltas[0].y, 0.1);
            }
        }
    });

    it("keeps two ending numbers starting in the same measure separate", () => {
        const measures: SourceMeasure[] = osmd.Sheet.SourceMeasures;
        measures[1].FirstRepetitionInstructions.push(
            new RepetitionInstruction(1, RepetitionInstructionEnum.Ending, AlignmentType.Begin, undefined, [2]));
        measures[3].LastRepetitionInstructions.push(
            new RepetitionInstruction(3, RepetitionInstructionEnum.Ending, AlignmentType.End, undefined, [2]));
        osmd.render();
        const labels: NodeListOf<SVGTextElement> = div.querySelectorAll(".vf-volta text");
        expect(Array.from(labels, label => label.textContent)).to.deep.equal(["1", "2"]);
        expect(labels[1].getBoundingClientRect().bottom).to.be.at.most(labels[0].getBoundingClientRect().top);
    });
});
