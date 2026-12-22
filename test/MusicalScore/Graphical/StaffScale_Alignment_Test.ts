import { TestUtils } from "../../Util/TestUtils";
import { expect, vi } from "vitest";
import Vex from "vexflow";
import VF = Vex.Flow;
import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { MusicSystem } from "../../../src/MusicalScore/Graphical/MusicSystem";
import { MusicSystemBuilder } from "../../../src/MusicalScore/Graphical/MusicSystemBuilder";
import { GraphicalMeasure } from "../../../src/MusicalScore/Graphical/GraphicalMeasure";

function expectSharedPositions(measure: VexFlowMeasure): Map<string, number> {
    const positions: Map<string, number> = new Map<string, number>();
    const stave: any = measure.getVFStave();
    positions.set("stave x", stave.getX());
    positions.set("stave end x", stave.getX() + stave.getWidth());
    positions.set("end barline x", measure.getEndBarline().getX());
    if (measure.getBeginBarline().getType() === VF.Barline.type.REPEAT_BEGIN) {
        positions.set("begin repeat barline x", measure.getBeginBarline().getX());
    }
    const timeSignatures: any[] = stave.getModifiers(VF.StaveModifier.Position.BEGIN, (VF.TimeSignature as any).CATEGORY);
    expect(timeSignatures.length, `measure ${measure.MeasureNumber}: time signatures at its begin`).to.be.at.most(1);
    if (timeSignatures.length > 0) {
        positions.set("time signature x", timeSignatures[0].getX());
    }
    positions.set("note start x", stave.getNoteStartX());
    for (const staffEntry of measure.staffEntries) {
        for (const voiceEntry of staffEntry.graphicalVoiceEntries) {
            const vfNote: any = (voiceEntry as VexFlowVoiceEntry).vfStaveNote;
            if (voiceEntry.parentVoiceEntry.IsGrace || !vfNote?.getTickContext()) {
                continue;
            }
            positions.set(`note x at ${staffEntry.relInMeasureTimestamp.RealValue}`, stave.getNoteStartX() + vfNote.getTickContext().getX());
        }
    }
    return positions;
}

function expectAlignedStaves(system: MusicSystem, systemIndex: number): string[] {
    const compared: string[] = [];
    const measureCount: number = Math.max(...system.StaffLines.map(staffLine => staffLine.Measures.length));
    for (const staffLine of system.StaffLines) {
        expect(staffLine.Measures.length, `system ${systemIndex}: measures per staff`).to.equal(measureCount);
    }
    for (let measureIndex: number = 0; measureIndex < measureCount; measureIndex++) {
        const staves: Map<string, number>[] = system.StaffLines.map(staffLine => expectSharedPositions(staffLine.Measures[measureIndex] as VexFlowMeasure));
        const names: Set<string> = new Set(staves.flatMap(positions => [...positions.keys()]));
        for (const name of names) {
            const values: number[] = staves.filter(positions => positions.has(name)).map(positions => positions.get(name));
            if (values.length < 2) {
                continue;
            }
            compared.push(name);
            for (const value of values) {
                expect(value, `system ${systemIndex}, measure ${measureIndex}: ${name} (${values.join(", ")})`).to.be.closeTo(values[0], 1e-6);
            }
        }
    }
    return compared;
}

describe("Staff scale: alignment of the staves", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    type AlignmentCase = [sample: string, scales: number[], newSystemsFromXml: boolean, minCompared: number];
    const cases: AlignmentCase[] = [

        ["Beethoven_AnDieFerneGeliebte.xml", [1.00001, 1, 1], false, 20],
        ["Beethoven_AnDieFerneGeliebte.xml", [2, 1, 1], false, 20],
        ["Beethoven_AnDieFerneGeliebte.xml", [1, 1, 1.5], false, 20],
        ["Beethoven_AnDieFerneGeliebte.xml", [4, 1, 1], false, 20],
        ["Beethoven_AnDieFerneGeliebte.xml", [0.5, 1, 1], false, 20],
        ["OSMD_function_Test_Repeat.musicxml", [1, 2], false, 20],
        ["OSMD_function_Test_Repeat.musicxml", [1, 4], false, 20],
        ["OSMD_function_Test_Repeat.musicxml", [2, 1], false, 20],

        ["test_staff_scale_courtesy_signatures_notes.musicxml", [2, 2, 1], true, 20],
        ["test_staff_scale_courtesy_signatures_notes.musicxml", [1, 1, 2], true, 20],
        ["test_staff_scale_courtesy_signatures_notes.musicxml", [4, 1, 1], true, 20],
        ["test_staff_scale_courtesy_signatures_notes.musicxml", [0.5, 1, 1], true, 20],

        ["test_key_signature_accidental_stress_test_multiple_instruments_changes.musicxml", [2, 1, 1], false, 15],
        ["test_key_signature_accidental_stress_test_multiple_instruments_changes.musicxml", [1, 0.5, 2], true, 15],
        ["OSMD_function_test_in-measure-clefs.xml", [1, 2], false, 10],
    ];
    for (const [sample, scales, newSystemsFromXml, minCompared] of cases) {
        const breaks: string = newSystemsFromXml ? ", with the MusicXML's system breaks" : "";
        it(`keeps the staves of ${sample} aligned at scales ${scales.join(", ")}${breaks}`, async () => {
            fixture.osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = newSystemsFromXml;
            await fixture.loadScaled(sample, scales);
            const systems: MusicSystem[] = fixture.systems();
            expect(systems.length).to.be.greaterThan(0);
            const compared: string[] = systems.flatMap((system: MusicSystem, systemIndex: number) => expectAlignedStaves(system, systemIndex));
            expect(compared.length).to.be.greaterThan(minCompared);
            if (sample.includes("signatures")) {

                expect(compared.filter(name => name === "time signature x").length, "time signatures compared").to.be.at.least(systems.length);
            }
        });
    }

    for (const scales of [[2, 2, 1], [1, 1, 1]]) {
        it(`reserves the same room for the next measure's begin instructions in each look-ahead at scales ${scales.join(", ")}`, async () => {

            const reservations: Map<number, { lookAhead: number[], own: number[] }> = new Map();
            const original: any = (MusicSystemBuilder.prototype as any).addBeginInstructions;
            vi.spyOn(MusicSystemBuilder.prototype as any, "addBeginInstructions").mockImplementation(function(this: any, ...args: any[]): number {
                const result: number = original.apply(this, args);
                const measures: GraphicalMeasure[] = args[0];
                const measureNumber: number = measures[0].MeasureNumber;
                const lookAhead: boolean = this.measureList[this.measureListIndex][0] !== measures[0];
                if (!reservations.has(measureNumber)) {
                    reservations.set(measureNumber, { lookAhead: [], own: [] });
                }
                reservations.get(measureNumber)[lookAhead ? "lookAhead" : "own"].push(result);
                return result;
            });
            fixture.osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
            await fixture.loadScaled("test_staff_scale_courtesy_signatures_notes.musicxml", scales);
            const measure3: { lookAhead: number[], own: number[] } = reservations.get(3);

            expect(measure3.lookAhead.length).to.equal(2);
            for (const [measureNumber, { lookAhead, own }] of reservations) {
                for (const reserved of lookAhead) {
                    expect(reserved, `look-aheads at measure ${measureNumber}`).to.be.closeTo(lookAhead[0], 1e-9);

                    expect(reserved, `measure ${measureNumber}: look-ahead ${lookAhead.join(", ")}, own ${own.join(", ")}`)
                        .to.be.at.most(Math.max(...own) + 1e-9);
                }
            }
        });
    }

    it("aligns staves before and after a mid-system staff-size change", async () => {
        fixture.osmd.EngravingRules.StaffSizeFromXML = true;
        await fixture.osmd.load(TestUtils.getScore("test_staff_size_change_mid_piece.musicxml"));
        fixture.osmd.render();
        const systems: MusicSystem[] = fixture.systems();
        expect(systems.map(system => system.StaffLines[1].Scale)).to.deep.equal([1, 0.6]);
        systems.forEach((system, index) => expectAlignedStaves(system, index));
    });

    for (const scales of [[2, 2, 1], [1, 1, 2], [0.5, 1, 1]]) {
        it(`keeps the notes' room after aligned time signatures at scales ${scales.join(", ")}`, async () => {
            fixture.osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
            await fixture.loadScaled("test_staff_scale_courtesy_signatures_notes.musicxml", scales);
            const systems: MusicSystem[] = fixture.systems();
            const lastSystem: MusicSystem = systems[systems.length - 1];
            for (const staffLine of lastSystem.StaffLines) {
                const [stave3, stave4]: any[] = staffLine.Measures.map(measure => (measure as VexFlowMeasure).getVFStave());
                expect(staffLine.Measures.map(measure => measure.MeasureNumber)).to.deep.equal([3, 4]);
                const noteRoom3: number = stave3.getNoteEndX() - stave3.getNoteStartX();
                const noteRoom4: number = stave4.getNoteEndX() - stave4.getNoteStartX();
                expect(noteRoom3, `staff ${staffLine.ParentStaff.idInMusicSheet}: the notes' room in measure 3 and 4`).to.be.at.least(noteRoom4 - 1e-6);
            }
        });
    }
});
