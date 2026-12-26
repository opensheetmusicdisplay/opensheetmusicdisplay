import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { TransposeCalculator } from "../../../src/Plugins/Transpose";

/** A part of one staff, with four divisions to a quarter. */
function score(clef: string, measures: string[], time: string = "4/4"): string {
    const [beats, beatType] = time.split("/");
    const attributes: string = `<attributes><divisions>4</divisions><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>` +
        `<clef>${clef}</clef></attributes>`;
    return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">
<part-list><score-part id="P1"><part-name>Part</part-name></score-part></part-list>
<part id="P1">${measures.map((notes, i) => `<measure number="${i + 1}">${i === 0 ? attributes : ""}${notes}</measure>`).join("")}</part>
</score-partwise>`;
}

function position(tag: "display-" | "", at: string): string {
    return at ? `<${tag}step>${at[0]}</${tag}step><${tag}octave>${at[1]}</${tag}octave>` : "";
}

/** A quarter rest at the display position `at`, e.g. "D3", or without one. */
function rest(at?: string, voice: number = 1): string {
    return `<note><rest>${position("display-", at)}</rest><duration>4</duration><voice>${voice}</voice><type>quarter</type></note>`;
}

function fullBarRest(at?: string, duration: number = 16, voice: number = 1): string {
    return `<note><rest measure="yes">${position("display-", at)}</rest><duration>${duration}</duration><voice>${voice}</voice></note>`;
}

function note(at: string, voice: number = 1, duration: number = 4, type: string = "quarter"): string {
    return `<note><pitch>${position("", at)}</pitch><duration>${duration}</duration><voice>${voice}</voice><type>${type}</type></note>`;
}

const G: string = "<sign>G</sign><line>2</line>";
const F: string = "<sign>F</sign><line>4</line>";

describe("Rests with a display position (display-step, display-octave)", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        container.style.width = "900px";
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
        // bars of rests only would be merged into a multiple rest
        osmd.EngravingRules.AutoGenerateMultipleRestMeasuresFromRestMeasures = false;
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    async function render(xml: string): Promise<void> {
        await osmd.load(xml);
        osmd.render();
    }

    /** The VexFlow notes and rests of a measure, voice by voice in each staff entry. */
    function drawn(measure: number): any[] {
        return osmd.GraphicSheet.MeasureList[measure][0].staffEntries.flatMap(staffEntry =>
            staffEntry.graphicalVoiceEntries.map(gve => (gve as VexFlowVoiceEntry).vfStaveNote as any));
    }

    /** The staff line in VexFlow's numbers: 1 is the bottom line, 3 the middle line, 5 the top line. */
    function line(vfNote: any): number {
        return vfNote.getKeyProps()[0].line;
    }

    // clef, and a position on its middle line, in the second space from the top, and below the staff
    const clefs: [string, string, string[]][] = [
        ["treble", G, ["B4", "C5", "C4"]],
        ["bass", F, ["D3", "E3", "E2"]],
        ["alto", "<sign>C</sign><line>3</line>", ["C4", "D4", "D3"]],
        ["tenor", "<sign>C</sign><line>4</line>", ["A3", "B3", "B2"]],
        ["soprano", "<sign>C</sign><line>1</line>", ["G4", "A4", "A3"]],
        ["baritone", "<sign>F</sign><line>3</line>", ["F3", "G3", "G2"]],
        ["treble 8vb", G + "<clef-octave-change>-1</clef-octave-change>", ["B3", "C4", "C3"]],
        ["treble 8va", G + "<clef-octave-change>1</clef-octave-change>", ["B5", "C6", "C5"]],
        ["bass 8vb", F + "<clef-octave-change>-1</clef-octave-change>", ["D2", "E2", "E1"]],
        // without a line, OSMD reads line 2, which no F clef has, and draws the usual bass clef
        ["bass without a line", "<sign>F</sign>", ["D3", "E3", "E2"]],
        ["percussion", "<sign>percussion</sign>", ["B4", "C5", "C4"]],
    ];

    for (const [name, clef, places] of clefs) {
        it(`puts a rest on the line or space it names in the ${name} clef`, async () => {
            if (name === "bass without a line") {
                TestUtils.catchLogs(); // "Clef ... on line 2 not supported by VexFlow"
            }
            await render(score(clef, places.map(at => rest(at) + rest(at) + rest(at) + rest(at))));
            expect(places.map((_, measure) => line(drawn(measure)[0]))).to.deep.equal([3, 3.5, 0]);
        });
    }

    it("puts a rest where a note of the same pitch is, after a clef change", async () => {
        const change: string = `<attributes><clef>${F}</clef></attributes>`;
        await render(score(G, [rest("F4") + note("F4") + change + rest("F3") + note("F3")]));
        const [trebleRest, trebleNote, bassRest, bassNote] = drawn(0);
        expect([line(trebleRest), line(bassRest)]).to.deep.equal([line(trebleNote), line(bassNote)]);
        expect([line(trebleRest), line(bassRest)]).to.deep.equal([1.5, 4]);
    });

    for (const [time, duration] of [["4/4", 16], ["3/4", 12], ["4/2", 32]] as [string, number][]) {
        it(`draws a full-bar rest with a display position as a whole rest in the middle of a ${time} bar`, async () => {
            // the second bar is the same without a display position: under the fourth line, where D5 names the line
            await render(score(G, [fullBarRest("D5", duration), fullBarRest(undefined, duration), fullBarRest("G4", duration)], time));
            const rests: any[] = [0, 1, 2].map(measure => drawn(measure)[0]);
            expect(rests.map(vfNote => vfNote.duration), "whole rests").to.deep.equal(["w", "w", "w"]);
            expect(rests.map(vfNote => vfNote.isCenterAligned()), "centered").to.deep.equal([true, true, true]);
            expect(rests.map(line)).to.deep.equal([4, 4, 2]);
            expect(rests.map(vfNote => vfNote.dots), "no dots").to.deep.equal([0, 0, 0]);
        });
    }

    it("keeps a full-bar rest of one of two voices where the file puts it", async () => {
        const fourNotes: (at: string, voice: number) => string = (at, voice) => note(at, voice).repeat(4);
        const backup: string = "<backup><duration>16</duration></backup>";
        await render(score(F, [
            fullBarRest("F3") + backup + fourNotes("G2", 2), // above the lower voice
            fourNotes("A3", 1) + backup + fullBarRest("F2", 16, 2), // below the upper voice
            fullBarRest("B2") + backup + fourNotes("B2", 2), // on the line of the other voice's notes
        ]));
        for (const [measure, expected] of [[0, 4], [1, 0.5], [2, 2]]) {
            const restNote: any = drawn(measure).find(vfNote => vfNote.isRest());
            expect(restNote.isCenterAligned(), `bar ${measure + 1} centered`).to.equal(true);
            expect(line(restNote), `bar ${measure + 1}`).to.equal(expected);
        }
        osmd.render();
        expect([0, 1, 2].map(measure => line(drawn(measure).find(vfNote => vfNote.isRest()))), "rendered again").to.deep.equal([4, 0.5, 2]);
    });

    it("keeps a full-bar rest at the start of a bar with a key change inside it", async () => {
        const half: string = note("G2", 2, 8, "half");
        const key: string = "<attributes><key><fifths>2</fifths></key></attributes>";
        await render(score(F, [fullBarRest("F3") + "<backup><duration>16</duration></backup>" + half + key + half]));
        const restNote: any = drawn(0).find(vfNote => vfNote.isRest());
        expect([restNote.duration, restNote.isCenterAligned(), line(restNote)]).to.deep.equal(["w", false, 4]);
    });

    it("moves a rest's display position along with transposed notes", async () => {
        await render(score(F, [rest("D3") + note("D3") + note("D3") + note("D3")]));
        osmd.TransposeCalculator = new TransposeCalculator();
        osmd.Sheet.Transpose = 2;
        osmd.updateGraphic();
        osmd.render();
        const [restNote, transposedNote] = drawn(0);
        expect([line(restNote), line(transposedNote)]).to.deep.equal([3.5, 3.5]);
    });
});
