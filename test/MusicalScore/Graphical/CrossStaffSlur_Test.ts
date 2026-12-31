import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { PointF2D } from "../../../src/Common/DataObjects/PointF2D";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { GraphicalSlur } from "../../../src/MusicalScore/Graphical/GraphicalSlur";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";
import { unitInPixels } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMusicSheetDrawer";
import { PlacementEnum } from "../../../src/MusicalScore/VoiceData/Expressions/AbstractExpression";

describe("Cross-staff slur placement (#2031)", () => {
    // The stems of both staves reach the same beam, in the space between the staves.
    function score(placement: string, rising: boolean): string {
        // The jump to C6 forces the curve to clear the notes in between its endpoints.
        const pitches: string[] = ["G3", "A3", "B3", "C5", "C6", "D5"];
        const notes: string[] = (rising ? pitches : pitches.reverse()).map(([step, octave], i) => {
            const upper: boolean = Number(octave) >= 5;
            const beam: string = i === 0 ? "begin" : i === 5 ? "end" : "continue";
            const slur: string = i === 0 ? `<slur type="start" ${placement}/>` : i === 5 ? '<slur type="stop"/>' : "";
            return `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>1</duration>
                <voice>1</voice><type>eighth</type><stem>${upper ? "down" : "up"}</stem><staff>${upper ? 1 : 2}</staff>
                <beam number="1">${beam}</beam><notations>${slur}</notations></note>`;
        });
        return `<?xml version="1.0" encoding="UTF-8"?>
            <score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
            <part id="P1"><measure number="1"><attributes><divisions>2</divisions><time><beats>3</beats><beat-type>4</beat-type></time>
            <staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>G</sign><line>2</line></clef>
            </attributes>${notes.join("")}</measure></part></score-partwise>`;
    }

    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        container.style.width = "400px"; // keep the notes close enough to test both sides of the run
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
    });

    for (const rising of [true, false]) {
        const direction: string = rising ? "rising" : "falling";
        for (const side of ["above", "below"]) {
            it(`keeps the slur ${side} the heads, stems and beam of a ${direction} run on each render`, async () => {
                await osmd.load(score(`placement="${side}"`, rising));
                for (const render of ["first render", "re-render"]) {
                    osmd.render();
                    const lines: StaffLine[] = osmd.GraphicSheet.MusicPages[0].MusicSystems[0].StaffLines;
                    const startLine: StaffLine = lines[rising ? 1 : 0];
                    const slur: GraphicalSlur = startLine.GraphicalSlurs[0];
                    expect(slur.placement, render).to.equal(side === "above" ? PlacementEnum.Above : PlacementEnum.Below);
                    expect(slur.SVGElement.parentElement.classList.contains("osmd-staffline"), render).to.equal(true);
                    const origin: PointF2D = startLine.PositionAndShape.AbsolutePosition;
                    const curve: PointF2D[] = Array.from({length: 1000}, (_, i) => slur.calculateCurvePointAtIndex(i / 1000));
                    curve.push(slur.bezierEndPt);
                    // The beam draws both staves' stems in one measure's group.
                    const obstacles: NodeListOf<SVGGraphicsElement> = container.querySelectorAll(".vf-stem, .vf-notehead, .vf-beam");
                    expect(obstacles.length, render).to.equal(13);
                    for (const element of obstacles) {
                        const box: DOMRect = element.getBBox();
                        const center: number = box.x + box.width / 2;
                        const xs: number[] = element.matches(".vf-notehead") ? [box.x, center, box.x + box.width] : [center];
                        for (const pixelX of xs) {
                            const x: number = pixelX / unitInPixels - origin.x;
                            const point: PointF2D = curve.reduce((a, b) => Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b);
                            const y: number = (point.y + origin.y) * unitInPixels;
                            if (side === "above") {
                                expect(y, render).to.be.below(box.y);
                            } else {
                                expect(y, render).to.be.above(box.y + box.height);
                            }
                        }
                    }
                }
            });
        }
    }

    it("keeps the automatic placement when XML placement is disabled or absent", async () => {
        for (const enabled of [false, true]) {
            osmd.EngravingRules.SlurPlacementFromXML = enabled;
            await osmd.load(score(enabled ? "" : 'placement="below"', true));
            osmd.render();
            const line: StaffLine = osmd.GraphicSheet.MusicPages[0].MusicSystems[0].StaffLines[1];
            const slur: GraphicalSlur = line.GraphicalSlurs[0];
            expect(slur.placement).to.equal(PlacementEnum.Above);
            expect(slur.bezierEndPt.y + line.PositionAndShape.AbsolutePosition.y)
                .to.be.above(osmd.EngravingRules.GNote(slur.slur.EndNote).PositionAndShape.AbsolutePosition.y);
        }
    });
});
