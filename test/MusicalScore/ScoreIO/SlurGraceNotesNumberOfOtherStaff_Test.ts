import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { Note } from "../../../src/MusicalScore/VoiceData/Note";
import { VoiceEntry } from "../../../src/MusicalScore/VoiceData/VoiceEntry";
import { Slur } from "../../../src/MusicalScore/VoiceData/Expressions/ContinuousExpressions/Slur";

/**
 * test_slur_grace_notes_number_of_other_staff.musicxml (m. 1: Mariage d'amour, m. 35): a slur that starts on the right
 * hand's first grace note, number 2, and a slur over the left hand's notes, number 2 too. The grace notes' slur is Vexflow's
 * (VoiceEntry.GraceSlur), so its start isn't read. Its stop was, on the second grace note (m. 1, since #2010), on the main
 * note (m. 2) or on the note after it (m. 3): it ended no open slur, so it waited for a later start of its number as the end
 * of a cross-staff slur, and the left hand's start, in the same measure at the same timestamp, took it. That drew a slur
 * from the left hand's first note to the right hand's note (none if both are at the same timestamp), and none over the left
 * hand, whose stop then ended nothing.
 */
describe("Slur that starts on a grace note, and a slur of the other staff with the same number", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(async () => {
        container = TestUtils.getDivElement(document);
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
        await osmd.load(TestUtils.getScore("test_slur_grace_notes_number_of_other_staff.musicxml"));
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    /** The notes of a staff in reading order: per staff entry, grace notes before the main note, then the main note. */
    function notesOfStaff(measureIndex: number, staffIndex: number): Note[] {
        const order: (voiceEntry: VoiceEntry) => number = (voiceEntry: VoiceEntry): number => voiceEntry.IsGrace ? 0 : 1;
        return osmd.Sheet.SourceMeasures[measureIndex].VerticalSourceStaffEntryContainers
            .map(verticalContainer => verticalContainer.StaffEntries[staffIndex]).filter(staffEntry => staffEntry)
            .flatMap(staffEntry => [...staffEntry.VoiceEntries].sort((a, b) => order(a) - order(b)))
            .flatMap(voiceEntry => voiceEntry.Notes);
    }

    /** Checks that the notes have one slur, from the start note to the end note. */
    function expectOnlySlur(notes: Note[], startNote: Note, endNote: Note): void {
        const slurs: Set<Slur> = new Set(notes.flatMap(note => note.NoteSlurs));
        expect(slurs.size, "number of slurs").to.equal(1);
        const [slur] = slurs;
        expect(slur.StartNote === startNote, "starts at the expected note").to.equal(true);
        expect(slur.EndNote === endNote, "ends at the expected note").to.equal(true);
    }

    ["the second grace note", "the main note", "the note after the main note"].forEach((stopNote, measureIndex) => {
        describe(`with the grace notes' slur ending on ${stopNote}`, () => {
            it("reads the left hand's slur from its first to its last note", () => {
                const leftHand: Note[] = notesOfStaff(measureIndex, 1); // F3, A3, C4, F4
                expectOnlySlur(leftHand, leftHand[0], leftHand[3]);
            });

            it("leaves the grace notes' slur to Vexflow, with no slur of OSMD's in the right hand", () => {
                const rightHand: Note[] = notesOfStaff(measureIndex, 0); // grace A4, grace C5, F5, G5
                expect(rightHand[0].ParentVoiceEntry.IsGrace && rightHand[1].ParentVoiceEntry.IsGrace).to.equal(true);
                expect(rightHand[0].ParentVoiceEntry.GraceSlur, "Vexflow draws the slur from the grace notes").to.equal(true);
                expect(rightHand.flatMap(note => note.NoteSlurs).length).to.equal(0);
            });
        });
    });

    it("reads a slur that starts on the main note with the number of a grace notes' slur without a stop", () => {
        const rightHand: Note[] = notesOfStaff(3, 0); // grace A4, grace C5, F5, G5
        expectOnlySlur(rightHand, rightHand[2], rightHand[3]);
        const leftHand: Note[] = notesOfStaff(3, 1);
        expectOnlySlur(leftHand, leftHand[0], leftHand[3]);
    });
});
