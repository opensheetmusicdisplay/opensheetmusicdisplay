import { expect, vi } from "vitest";
import Vex from "vexflow";
import VF = Vex.Flow;
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { TestUtils } from "../../Util/TestUtils";
import { StaffScaleFixture, attributes, note as xmlNote, partwise, recordingContext, repeatDotExtents } from "../../Util/StaffScaleFixture";

function oneMeasureScore(notes: string): string {
    return partwise([[attributes(4) + notes]]);
}

type RepeatStaves = "one" | "piano" | "two parts";
type RepeatDotDistances = { forward: number[], backward: number[] };

describe("Staff scale: shapes", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    function noteHeadExtent(measure: VexFlowMeasure): { left: number, right: number } {
        const notes: any[] = measure.staffEntries.flatMap(entry => entry.graphicalVoiceEntries.map(gve => (gve as VexFlowVoiceEntry).vfStaveNote as any))
            .filter(vfNote => vfNote?.getNoteHeadBeginX);
        expect(notes.length).to.be.greaterThan(0);
        return {
            left: Math.min(...notes.map(vfNote => vfNote.getNoteHeadBeginX())),
            right: Math.max(...notes.map(vfNote => vfNote.getNoteHeadEndX())),
        };
    }

    function repeatDotDistances(staffIndex: number): RepeatDotDistances {
        const distances: RepeatDotDistances = { forward: [], backward: [] };
        const measures: VexFlowMeasure[] = fixture.measuresOfStaff(staffIndex);
        measures.forEach((measure: VexFlowMeasure, index: number) => {
            const stave: any = measure.getVFStave();
            const notes: { left: number, right: number } = noteHeadExtent(measure);
            const beginType: number = stave.modifiers[0].getType();
            const endType: number = stave.modifiers[1].getType();
            if (beginType === VF.Barline.type.REPEAT_BEGIN) {
                distances.forward.push(notes.left - Math.max(...repeatDotExtents(measure, measure.getBeginBarline()).map(([, right]) => right)));
            }
            const previous: VexFlowMeasure = measures[index - 1];
            if (previous?.ParentStaffLine === measure.ParentStaffLine &&
                (previous.getVFStave() as any).modifiers[1].getType() === VF.Barline.type.REPEAT_BOTH) {
                distances.forward.push(notes.left - Math.max(...repeatDotExtents(previous, previous.getEndBarline()).map(([, right]) => right)));
            }
            if (endType === VF.Barline.type.REPEAT_END || endType === VF.Barline.type.REPEAT_BOTH) {
                distances.backward.push(Math.min(...repeatDotExtents(measure, measure.getEndBarline()).map(([left]) => left)) - notes.right);
            }
        });
        return distances;
    }

    function repeatScore(barlines: [string, string][], staves: RepeatStaves): string {
        const forward: string = '<barline location="left"><repeat direction="forward"/></barline>';
        const backward: string = '<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>';
        const piano: boolean = staves === "piano";
        const measures: string[] = barlines.map(([begin, end], index: number) => {
            const lower: string = piano ? "<backup><duration>16</duration></backup>" + xmlNote("D", 3, 16, "whole", { staff: 2 }) : "";
            return `${index > 0 ? "" : attributes(4, piano)}${begin === "forward" ? forward : ""}` +
                `${xmlNote("B", 4, 16, "whole", piano ? { staff: 1 } : {})}${lower}${end === "backward" ? backward : ""}`;
        });
        return partwise(staves === "two parts" ? [measures, measures] : [measures]);
    }

    for (const staves of ["one", "piano", "two parts"] as (RepeatStaves)[]) {

        const barlines: [string, string][] = [["", ""], ["forward", ""], ["", "backward"], ["forward", "backward"]];
        it(`keeps the notes as far from grown repeat dots as at scale 1 (staves: ${staves})`, async () => {
            await fixture.osmd.load(repeatScore(barlines, staves));
            const staffCount: number = staves === "one" ? 1 : 2;
            const distancesAt: (scales: number[]) => RepeatDotDistances[] = (scales: number[]) => {
                fixture.rescale(scales);
                expect(fixture.osmd.GraphicSheet.MusicPages[0].MusicSystems.length).to.equal(1);
                return [...Array(staffCount).keys()].map(staffIndex => repeatDotDistances(staffIndex));
            };
            const atScale1: RepeatDotDistances[] = distancesAt(Array(staffCount).fill(1));
            expect(atScale1[0].forward.length).to.equal(2);
            expect(atScale1[0].backward.length).to.equal(2);
            for (const scale of [3, 4]) {
                for (const scales of staffCount === 1 ? [[scale]] : [[1, scale], [scale, 1]]) {
                    distancesAt(scales).forEach((distances, staffIndex: number) => {
                        for (const side of ["forward", "backward"] as ("forward" | "backward")[]) {
                            expect(distances[side].length).to.equal(atScale1[staffIndex][side].length);
                            distances[side].forEach((distance: number, index: number) => {
                                const reference: number = atScale1[staffIndex][side][index];
                                const message: string = `scales ${scales}, staff ${staffIndex}, ${side} ${index}`;
                                expect(reference).to.be.greaterThan(0);
                                if (side === "forward" || scales[staffIndex] === 1) {

                                    expect(distance, message).to.be.at.least(reference - 1e-6);
                                } else {

                                    expect(distance, message).to.be.greaterThan(0);
                                }
                            });
                        }
                    });
                }
            }
        });
    }

    for (const sample of ["test_multiple_rest_measures_repeat_3_measures.musicxml", "forward"]) {
        it(`keeps a multiple measure rest as far from grown repeat dots as at scale 1 (${sample})`, async () => {
            if (sample === "forward") {
                // a forward and a backward repeat around a multiple measure rest
                const rest: string = '<note><rest measure="yes"/><duration>16</duration><voice>1</voice></note>';
                await fixture.osmd.load(oneMeasureScore(xmlNote("B", 4, 16, "whole")).replace("</part>",
                    '<measure number="2"><barline location="left"><repeat direction="forward"/></barline>' +
                    `<attributes><measure-style><multiple-rest>3</multiple-rest></measure-style></attributes>${rest}</measure>` +
                    `<measure number="3">${rest}</measure><measure number="4">${rest}` +
                    '<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline></measure></part>'));
            } else {
                await fixture.osmd.load(TestUtils.getScore(sample));
            }
            const distancesAt: (scale: number) => { forward?: number, backward: number } = (scale: number) => {
                fixture.rescale([scale]);
                const measure: any = fixture.measuresOfStaff(0).find(m => (m as any).multiRestElement);
                const rest: any = measure.multiRestElement;

                const { calls, context } = recordingContext();
                let xs: number[] = [];
                const drawLine: (...args: any[]) => void = rest.drawLine;
                vi.spyOn(rest, "drawLine").mockImplementation((...args: any[]): void => {
                    calls.moveTo = [];
                    calls.lineTo = [];
                    drawLine.apply(rest, args);
                    xs = [...calls.moveTo, ...calls.lineTo].map(([x]: number[]) => x);
                });
                const originalContext: any = rest.context;
                rest.context = context;
                try {
                    rest.draw();
                } finally {
                    rest.context = originalContext;
                }
                expect(xs.length).to.be.greaterThan(0);
                const forwardDots: [number, number][] = measure.getBeginBarline().getType() === VF.Barline.type.REPEAT_BEGIN ?
                    repeatDotExtents(measure, measure.getBeginBarline()) : [];
                return {
                    forward: forwardDots.length > 0 ? Math.min(...xs) - Math.max(...forwardDots.map(([, right]) => right)) : undefined,
                    backward: Math.min(...repeatDotExtents(measure, measure.getEndBarline()).map(([left]) => left)) - Math.max(...xs),
                };
            };
            const atScale1: { forward?: number, backward: number } = distancesAt(1);
            expect(atScale1.forward === undefined).to.equal(sample !== "forward");
            expect(atScale1.backward).to.be.greaterThan(0);
            for (const scale of [3, 4]) {

                const distances: { forward?: number, backward: number } = distancesAt(scale);
                expect(distances.backward, `scale ${scale}`).to.be.at.least(atScale1.backward - 1e-6);
                if (sample === "forward") {
                    // (at scale 1, the rest starts at the forward repeat barline: its inset doesn't clear the dots, unchanged)
                    expect(distances.forward, `scale ${scale}`).to.be.at.least(atScale1.forward - 1e-6);
                }
            }
        });
    }
});
