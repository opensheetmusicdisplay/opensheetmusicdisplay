import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { Pitch } from "../../../src/Common/DataObjects/Pitch";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";

describe("Shared stems of cross-staff chords", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    function note(pitch: string, staff: number, stem: string, chord: boolean, beam?: string, voice: number = 1): string {
        return `<note>${chord ? "<chord/>" : ""}<pitch><step>${pitch[0]}</step><octave>${pitch[1]}</octave></pitch>
            <duration>1</duration><voice>${voice}</voice><type>eighth</type><stem>${stem}</stem><staff>${staff}</staff>
            ${beam ? `<beam number="1">${beam}</beam>` : ""}</note>`;
    }

    async function render(notes: string): Promise<void> {
        await osmd.load(`<score-partwise version="4.0">
            <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
            <part id="P1"><measure number="1"><attributes><divisions>2</divisions>
            <time><beats>1</beats><beat-type>4</beat-type></time><staves>2</staves>
            <clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>
            </attributes>${notes}</measure></part></score-partwise>`);
        osmd.render();
    }

    function boxes(part: string): DOMRect[] {
        return Array.from(container.querySelectorAll<SVGGraphicsElement>(`path.vf-${part}, .vf-${part} path`), path => path.getBBox());
    }

    function entry(staff: number, beat: number, voice: number = 0): VexFlowVoiceEntry {
        return osmd.GraphicSheet.MeasureList[0][staff].staffEntries[beat].graphicalVoiceEntries[voice] as VexFlowVoiceEntry;
    }

    for (const stem of ["up", "down"]) {
        it(`draws one beam and one stem per chord, stems ${stem}, preserving pitches and time`, async () => {
            const up: boolean = stem === "up";
            const chords: string = ["begin", "end"].map(beam => {
                const lower: string = note("F3", 2, stem, !up, up ? beam : undefined) + note("A3", 2, stem, true);
                const upper: string = note("D4", 1, stem, up, up ? undefined : beam) + note("F4", 1, stem, true);
                return up ? lower + upper : upper + lower;
            }).join("");
            // A separate octave, outside the shared stem, in voice 2.
            const octave: string = up ? note("C2", 2, "down", false, undefined, 2) + note("C3", 2, "down", true, undefined, 2) :
                note("C5", 1, "up", false, undefined, 2) + note("C6", 1, "up", true, undefined, 2);
            await render(chords + "<backup><duration>2</duration></backup>" + octave);

            for (let pass: number = 0; pass < 2; pass++) {
                if (pass) {
                    osmd.render();
                }
                const beams: DOMRect[] = boxes("beam");
                expect(beams.length).to.equal(1);
                if (up) {
                    expect(beams[0].y + beams[0].height).to.be.lessThan(Math.min(...entry(0, 0).vfStaveNote.getYs()));
                } else {
                    expect(beams[0].y).to.be.greaterThan(Math.max(...entry(1, 0).vfStaveNote.getYs()));
                }
                const secondVoice: VexFlowVoiceEntry = entry(up ? 1 : 0, 0, 1);
                expect(secondVoice.parentVoiceEntry.ParentVoice.VoiceId).to.equal(2);
                expect(secondVoice.notes.map(n => n.sourceNote.Pitch.ToStringShort(Pitch.OctaveXmlDifference)))
                    .to.deep.equal(up ? ["C2", "C3"] : ["C5", "C6"]);
                const stems: DOMRect[] = boxes("stem");
                expect(stems.length, "two chords and a separate octave").to.equal(3);
                for (const beat of [0, 1]) {
                    const upper: VexFlowVoiceEntry = entry(0, beat);
                    const lower: VexFlowVoiceEntry = entry(1, beat);
                    for (const part of [upper, lower]) {
                        expect(part.notes.map(n => n.sourceNote.Pitch.ToStringShort(Pitch.OctaveXmlDifference)))
                            .to.deep.equal(part === upper ? ["D4", "F4"] : ["F3", "A3"]);
                        expect(part.parentVoiceEntry.Timestamp.RealValue).to.equal(beat / 8);
                        expect(part.notes.map(n => n.sourceNote.Length.RealValue)).to.deep.equal([1 / 8, 1 / 8]);
                    }
                    const x: number = upper.vfStaveNote.getStemX();
                    expect(lower.vfStaveNote.getStemX()).to.be.closeTo(x, 0.01);
                    const shared: DOMRect = stems.find(box => Math.abs(box.x - x) < 0.1 && box.y <= Math.min(...upper.vfStaveNote.getYs()) + 1);
                    expect(shared, "the stem starts at or above the highest head").not.to.equal(undefined);
                    expect(shared.y + shared.height).to.be.at.least(Math.max(...lower.vfStaveNote.getYs()) - 1);
                }
            }
        });
    }

    it("draws a single flag for a split chord and leaves the next ordinary chord alone", async () => {
        await render(note("B3", 2, "up", false) + note("G4", 1, "up", true) +
            note("A4", 1, "up", false) + note("C5", 1, "up", true));
        expect(boxes("flag").length).to.equal(2);
        expect(boxes("stem").length).to.equal(2);
        expect(entry(0, 1).notes.length).to.equal(2);
    });

    it("keeps the shared beams and flags on reflow and restores the remaining staff's stems when one staff is hidden", async () => {
        container.style.width = "1100px";
        await osmd.load(TestUtils.getScore("test_chord_cross_staff_shared_stems.musicxml"));
        for (const width of [1100, 420]) {
            container.style.width = width + "px";
            osmd.render();
            expect(boxes("notehead").length).to.equal(40);
            expect(boxes("beam").length).to.equal(2);
            expect(boxes("flag").length).to.equal(2);
            expect(boxes("stem").length).to.equal(12);
        }
        // Both groups still need a beam on the lower staff when the upper staff is hidden.
        osmd.Sheet.Instruments[0].Staves[0].Visible = false;
        osmd.updateGraphic();
        osmd.render();
        expect(boxes("notehead").length).to.equal(20);
        expect(boxes("beam").length).to.equal(2);
        expect(boxes("flag").length).to.equal(2);
        expect(boxes("stem").length).to.equal(11);
    });

    it("leaves opposing stems alone", async () => {
        await render(note("D5", 1, "down", false) + note("F3", 2, "up", true));
        expect(boxes("flag").length).to.equal(2);
        expect(boxes("stem").length).to.equal(2);
    });

    it("keeps a beam that also carries an ordinary note", async () => {
        await render(note("B3", 2, "up", false, "begin") + note("G4", 1, "up", true) + note("A3", 2, "up", false, "end"));
        expect(boxes("beam").length).to.equal(1);
        expect(boxes("stem").length).to.equal(3);
    });

    it("keeps separate stems for simultaneous notes without a chord marker", async () => {
        await render(note("G4", 1, "up", false) + "<backup><duration>1</duration></backup>" + note("B3", 2, "up", false));
        expect(boxes("stem").length).to.equal(2);
    });
});
