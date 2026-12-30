import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowGraphicalNote } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowGraphicalNote";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { GraphicalStaffEntry } from "../../../src/MusicalScore/Graphical/GraphicalStaffEntry";
import { unitInPixels } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMusicSheetDrawer";
import { MusicPartManagerIterator } from "../../../src/MusicalScore/MusicParts/MusicPartManagerIterator";
import { TransposeCalculator } from "../../../src/Plugins/Transpose/TransposeCalculator";

/**
 * A let ring (laissez vibrer) tie, `<tied type="let-ring">`, has no end note and wasn't drawn (#712):
 * it is drawn as a short tie from the note to the right.
 * test_tie_let_ring_712, staff 0 (standard) and staff 1 (TAB):
 *   m.1 a dotted half note (the issue's sample), m.2 chords, m.3 a note that also ends a tie, m.4 two voices,
 *   m.5 (new system) grace notes and short notes, m.6 a whole note chord, m.7 eighths and 16ths with a grace note after the last,
 *   m.8 a direction from the XML and a hidden note, m.9 the middle of a tie chain, m.10 a stop after a closed tie,
 *   m.11 an accidental after a let ring note, m.12-14 up to an end repeat, a double barline and a clef change.
 */
describe("Let ring ties", () => {
    let osmd: OpenSheetMusicDisplay;
    beforeAll(async () => {
        osmd = await renderScore(TestUtils.getScore("test_tie_let_ring_712.musicxml"));
    });

    async function renderScore(score: Document, width?: number): Promise<OpenSheetMusicDisplay> {
        const div: HTMLElement = TestUtils.getDivElement(document);
        if (width) {
            div.style.width = `${width}px`;
        }
        const display: OpenSheetMusicDisplay = TestUtils.createOpenSheetMusicDisplay(div);
        display.setOptions({ newSystemFromXML: true });
        await display.load(score);
        display.render();
        return display;
    }

    function staffEntries(measureIndex: number, staffIndex: number): GraphicalStaffEntry[] {
        return osmd.GraphicSheet.MeasureList[measureIndex][staffIndex].staffEntries as GraphicalStaffEntry[];
    }

    function notesOf(staffEntry: GraphicalStaffEntry): VexFlowGraphicalNote[] {
        return staffEntry.graphicalVoiceEntries.flatMap(voiceEntry => voiceEntry.notes as VexFlowGraphicalNote[])
            .filter(note => !note.sourceNote.isRest() && note.sourceNote.isVisible());
    }

    function notes(measureIndex: number, staffIndex: number): VexFlowGraphicalNote[] {
        return staffEntries(measureIndex, staffIndex).flatMap(notesOf);
    }

    function box(element: Element): DOMRect {
        return (element as SVGGraphicsElement).getBBox();
    }

    /** The ties of a note or chord: they are named after the VexFlow note, which the notes of a chord share. */
    function ties(note: VexFlowGraphicalNote): DOMRect[] {
        return note.getTieSVGs().map(box);
    }

    /** Whether the first tie of the note is drawn above its note head. */
    function isAbove(note: VexFlowGraphicalNote): boolean {
        const tie: DOMRect = ties(note)[0];
        return tie.y + tie.height / 2 < note.vfnote[0].getYs()[note.vfnote[1]];
    }

    it("draws the expected ties, also in a TAB staff", () => {
        const expected: number[][] = [
            [1, 6, 3, 4, 7, 2, 12, 1, 2, 2, 1, 8, 8, 4],
            [1, 3, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
        ];
        for (let staffIndex: number = 0; staffIndex < 2; staffIndex++) {
            const counts: number[] = expected[staffIndex].map((count, measureIndex) =>
                new Set(notes(measureIndex, staffIndex).flatMap(note => note.getTieSVGs())).size);
            expect(counts, `staff ${staffIndex}`).to.deep.equal(expected[staffIndex]);
        }
    });

    /** Checks that no tie drawn to the right of a note passes the next note head, or a barline or clef of the measure. */
    function expectTiesInTheRoom(minimumWidth: number): void {
        for (let staffIndex: number = 0; staffIndex < 2; staffIndex++) {
            for (let measureIndex: number = 0; measureIndex < 14; measureIndex++) {
                const entries: GraphicalStaffEntry[] = staffEntries(measureIndex, staffIndex);
                const signs: number[] = Array.from((osmd.GraphicSheet.MeasureList[measureIndex][staffIndex] as VexFlowMeasure)
                    .getSVGGElement().querySelectorAll(".vf-stavebarline, .vf-clef")).map(sign => box(sign).x);
                entries.forEach((staffEntry, entryIndex) => {
                    const entryNotes: VexFlowGraphicalNote[] = notesOf(staffEntry);
                    const laterNotes: VexFlowGraphicalNote[] = entries.slice(entryIndex + 1).flatMap(notesOf);
                    entryNotes.forEach((note, noteIndex) => {
                        // also the notes after it at the same timestamp: after a grace note, or grace notes after the main note
                        const next: VexFlowGraphicalNote[] = (note.sourceNote.IsGraceNote ? entryNotes.slice(noteIndex + 1) :
                            entryNotes.filter(other => other.sourceNote.ParentVoiceEntry.GraceAfterMainNote)).concat(laterNotes);
                        const nextHeads: number[] = next.flatMap(other => other.getNoteheadSVGs()).map(head => box(head).x);
                        const vfNote: any = note.vfnote[0];
                        const limit: number = Math.min(vfNote.getStave().getTieEndX(), ...nextHeads,
                            ...signs.filter(x => x > vfNote.getAbsoluteX()));
                        for (const tie of ties(note).filter(drawn => drawn.x >= vfNote.getTieRightX() - 1)) {
                            // without any room, e.g. where the note heads overlap, the tie has no width
                            expect(tie.width === 0 ? 0 : tie.x + tie.width, `staff ${staffIndex}, m.${measureIndex + 1} ${tie.width}`)
                                .to.be.at.most(limit);
                            // shorter only where there is less room
                            expect(tie.width).to.be.at.least(Math.max(0, Math.min(minimumWidth, limit - tie.x - 2)));
                            if (note.sourceNote.IsGraceNote) {
                                expect(tie.width, "half as long on a grace note").to.be.at.most(unitInPixels + 0.5);
                            }
                        }
                    });
                });
            }
        }
    }

    it("ends them before the next note and the end of the stave", () => {
        expectTiesInTheRoom(unitInPixels / 4);
        expect(ties(notes(0, 0)[0])[0].width, "full length where there is room").to.be.closeTo(2 * unitInPixels, 1);
        const [ringing, sharp] = notes(10, 0);
        const tie: DOMRect = ties(ringing)[0];
        expect(tie.x + tie.width, "left of the next note's accidental").to.be.at.most(box(sharp.getNoteheadSVGs()[0]).x - 8);
        const [, lastGrace, main] = notes(4, 0);
        const graceTie: DOMRect = ties(lastGrace)[0];
        expect(graceTie.x + graceTie.width, "left of the main note's accidental").to.be.at.most(box(main.getNoteheadSVGs()[0]).x - 10);
    });

    it("gets shorter rather than overlapping where the notes are very close", async () => {
        const wide: OpenSheetMusicDisplay = osmd;
        try {
            for (const width of [320, 240]) {
                osmd = await renderScore(TestUtils.getScore("test_tie_let_ring_712.musicxml"), width);
                expectTiesInTheRoom(0);
                const [ringing, sharp] = notes(10, 0);
                const tie: DOMRect = ties(ringing)[0];
                if (tie.width > 0) {
                    expect(tie.x + tie.width, `left of the accidental, ${width}px`).to.be.at.most(box(sharp.getNoteheadSVGs()[0]).x - 8);
                }
            }
        } finally {
            osmd = wide;
        }
    });

    it("curves them up on the highest note of a chord and down on the others", () => {
        const chord: VexFlowGraphicalNote[] = notes(1, 0).slice(0, 3); // C4 E4 G4, stem up
        const headY: number[] = chord[0].vfnote[0].getYs();
        const above: boolean[] = ties(chord[0]).map((tie, i) => tie.y + tie.height / 2 < headY[chord[i].vfnote[1]]);
        expect(above).to.deep.equal([false, false, true]);
    });

    it("curves them away from the other voice, and as the XML says", () => {
        const [upper, lower] = notes(3, 0);
        expect([isAbove(upper), isAbove(lower)]).to.deep.equal([true, false]);
        const chordNote: VexFlowGraphicalNote = notes(3, 0).filter(note => note.sourceNote.LetRingTieDirection !== undefined)[3];
        expect(isAbove(chordNote), "the only drawn let ring note of a chord in voice 2, above a hidden one").to.equal(false);
        expect(isAbove(notes(7, 0)[0]), "orientation under").to.equal(false);
    });

    it("closes a tie that ends on a let ring note", () => {
        const [first, second, third] = notes(9, 0).map(note => note.sourceNote);
        expect(first.NoteTie.Notes).to.deep.equal([first, second]);
        expect(third.NoteTie).to.equal(undefined);
    });

    it("plays as without them", async () => {
        const score: Document = TestUtils.getScore("test_tie_let_ring_712.musicxml").cloneNode(true) as Document;
        score.querySelectorAll('tied[type="let-ring"]').forEach(tied => tied.remove());
        const timestamps: (display: OpenSheetMusicDisplay) => number[] = display => {
            const result: number[] = [];
            const iterator: MusicPartManagerIterator = display.Sheet.MusicPartManager.getIterator();
            for (; !iterator.EndReached; iterator.moveToNext()) {
                result.push(iterator.currentTimeStamp.RealValue);
            }
            return result;
        };
        expect(timestamps(osmd)).to.deep.equal(timestamps(await renderScore(score)));
        const length: number[] = notes(0, 0).map(note => note.sourceNote.Length.RealValue);
        expect(length).to.deep.equal([0.75]);
    });

    it("keeps them when transposed", async () => {
        const untransposed: OpenSheetMusicDisplay = osmd;
        try {
            osmd = await renderScore(TestUtils.getScore("test_tie_let_ring_712.musicxml"));
            osmd.TransposeCalculator = new TransposeCalculator();
            osmd.Sheet.Transpose = 3;
            osmd.updateGraphic();
            osmd.render();
            expect(ties(notes(0, 0)[0]).length).to.equal(1);
        } finally {
            osmd = untransposed;
        }
    });
});
