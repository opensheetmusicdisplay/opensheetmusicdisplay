import { expect } from "vitest";
import Vex from "vexflow";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";

/** <notehead parentheses="yes">, e.g. of ghost notes, used to be read only for tab fret numbers (#887). */
describe("Notehead parentheses", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        container.style.width = "1200px";
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    async function render(score: string): Promise<void> {
        await osmd.load(TestUtils.getScore(score));
        osmd.render();
    }

    /** The VexFlow notes of a staff's measure, in order. */
    function vfNotes(measureNumber: number, staffIndex: number = 0): any[] {
        return osmd.GraphicSheet.MeasureList[measureNumber - 1][staffIndex].staffEntries.flatMap(staffEntry =>
            staffEntry.graphicalVoiceEntries.map(voiceEntry => (voiceEntry as VexFlowVoiceEntry).vfStaveNote as any));
    }

    function parenthesesBoxes(vfNote: any): DOMRect[] {
        const paths: NodeListOf<SVGPathElement> = vfNote.getAttribute("el").querySelectorAll(".vf-notehead-parentheses path");
        return Array.from(paths, path => path.getBBox() as DOMRect).sort((a, b) => a.x - b.x);
    }

    it("draws a pair around each marked notehead, inside its accidentals and dots", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 1: single notes with stems up and down, on and off ledger lines
        for (const vfNote of vfNotes(1)) {
            const [left, right] = parenthesesBoxes(vfNote);
            const headX: number = vfNote.getNoteHeadBeginX();
            expect(left.x + left.width).to.be.at.most(headX);
            expect(right.x).to.be.at.least(headX + vfNote.getGlyphWidth());
        }

        // measure 2: the accidental is drawn left of the parentheses, the dot right of them
        const [sharp, , dotted] = vfNotes(2);
        const accidental: any = sharp.modifiers.find(modifier => modifier.getCategory() === "accidentals");
        expect(sharp.getModifierStartXY(Vex.Flow.Modifier.Position.LEFT, 0).x + accidental.getXShift())
            .to.be.at.most(parenthesesBoxes(sharp)[0].x);
        const dot: any = dotted.modifiers.find(modifier => modifier.getCategory() === "dots");
        const rightParenthesis: DOMRect = parenthesesBoxes(dotted)[1];
        expect(dotted.getModifierStartXY(Vex.Flow.Modifier.Position.RIGHT, 0).x + dot.getXShift() + dot.width - 2 * dot.radius)
            .to.be.at.least(rightParenthesis.x + rightParenthesis.width);
    });

    it("draws one pair around marked chord notes next to each other, outside a displaced notehead", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 3: a chord with one of its notes marked, one with all three marked, one with two notes a fifth apart
        const [one, all, apart] = vfNotes(3);
        expect(parenthesesBoxes(one).length).to.equal(2);
        expect(parenthesesBoxes(all).length).to.equal(2);
        expect(parenthesesBoxes(all)[0].height).to.be.greaterThan(2 * parenthesesBoxes(one)[0].height);
        expect(parenthesesBoxes(apart).length).to.equal(4);

        // measure 4: a second, with the upper note displaced to the right of the stem
        const second: any = vfNotes(4)[0];
        const [left, right] = parenthesesBoxes(second);
        expect(left.x + left.width).to.be.at.most(second.getNoteHeadBeginX());
        expect(right.x).to.be.at.least(second.note_heads[1].getAbsoluteX() + second.getGlyphWidth());
    });

    it("colors them like their noteheads, and counts them in the VexFlow note's bounding box, also after a re-render", async () => {
        await render("test_notehead_parentheses.musicxml");
        osmd.EngravingRules.DefaultColorNotehead = "#ff0000";
        osmd.render();

        const [vfNote] = vfNotes(1);
        const paths: NodeListOf<Element> = vfNote.getAttribute("el").querySelectorAll(".vf-notehead-parentheses path");
        expect(Array.from(paths, path => path.getAttribute("fill"))).to.deep.equal(["#ff0000", "#ff0000"]);
        const [left, right] = parenthesesBoxes(vfNote);
        const boundingBox: any = vfNote.getBoundingBox();
        expect(left.x).to.be.at.least(boundingBox.x - 0.01); // getBBox() has float precision
        expect(right.x + right.width).to.be.at.most(boundingBox.x + boundingBox.w);

        // measure 7: a whole note, without a stem that would make its box taller than the parentheses
        const [whole] = vfNotes(7);
        const wholeBox: any = whole.getBoundingBox();
        for (const box of parenthesesBoxes(whole)) {
            expect(box.y).to.be.at.least(wholeBox.y - 0.01);
            expect(box.y + box.height).to.be.at.most(wholeBox.y + wholeBox.h + 0.01);
        }
    });

    it("goes around the heads of a flagged second, and is smaller on a grace note", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 8: a dotted eighth note second with an up stem and a flag, whose upper head is displaced to the right
        const flagged: any = vfNotes(8).find(vfNote => vfNote.keys.length === 2);
        const flaggedRight: DOMRect = parenthesesBoxes(flagged)[1];
        expect(flaggedRight.x).to.be.at.least(flagged.note_heads[1].getAbsoluteX() + flagged.getGlyphWidth());
        const dot: any = flagged.modifiers.find(modifier => modifier.getCategory() === "dots");
        // as Dot.draw() places it, right of the flag
        const dotStart: any = flagged.getModifierStartXY(Vex.Flow.Modifier.Position.RIGHT, 0, { forceFlagRight: true });
        const dotGap: number = dotStart.x + dot.getXShift() + dot.width - 2 * dot.radius - flaggedRight.x - flaggedRight.width;
        expect(dotGap).to.be.within(0, 5);

        const grace: any = vfNotes(8).find(vfNote => vfNote.getCategory() === "gracenotes");
        const graceBoxes: DOMRect[] = parenthesesBoxes(grace);
        expect(graceBoxes.length).to.equal(2);
        expect(graceBoxes[0].height).to.be.lessThan(0.9 * parenthesesBoxes(vfNotes(1)[0])[0].height);
    });

    it("keeps string numbers and fingerings beside a second clear of the pair", async () => {
        osmd.setOptions({ fingeringPosition: "left" }); // fingerings are Vexflow modifiers only left or right of notes
        await render("test_notehead_parentheses.musicxml");

        // measure 4: a string number right of the up-stem second F-G, a fingering left of the down-stem second C-D.
        //   Both keep the displaced head's width free besides the parenthesis.
        const [stringed, fingered] = vfNotes(4);
        const shift: (vfNote: any, category: string) => number = (vfNote, category) =>
            Math.abs(vfNote.modifiers.find(modifier => modifier.getCategory() === category).x_shift);
        const room: number = stringed.getGlyphWidth() + 5; // a head and the parenthesis
        expect(shift(stringed, "stringnumber")).to.be.at.least(room);
        expect(shift(fingered, "frethandfinger")).to.be.at.least(room);

        // and the pair goes around the displaced head, left of the stem
        const [left] = parenthesesBoxes(fingered);
        expect(left.x + left.width).to.be.at.most(fingered.note_heads[0].getAbsoluteX());
    });

    it("keeps numbers right of a flagged second clear of the pair", async () => {
        // measure 8: a string number and a fingering right of the lower note of a flagged second with an up stem
        const flagged: () => any = () => vfNotes(8).find(vfNote => vfNote.keys.length === 2);
        const textBox: (text: string) => DOMRect = text => (Array.from(
            flagged().getAttribute("el").querySelectorAll("text") as NodeListOf<SVGTextElement>)
            .find(element => element.textContent === text) as SVGTextElement).getBBox();
        const rightEnd: () => number = () => {
            const right: DOMRect = parenthesesBoxes(flagged())[1];
            return right.x + right.width;
        };

        // the string number alone, which OSMD draws without its circle
        await render("test_notehead_parentheses.musicxml");
        expect(textBox("II").x).to.be.at.least(rightEnd());

        // the fingering, which is a Vexflow modifier only left or right of notes
        osmd.setOptions({ fingeringPosition: "right" });
        await render("test_notehead_parentheses.musicxml");
        expect(textBox("1").x).to.be.at.least(rightEnd());
    });

    it("ends a tie into a marked chord left of its parentheses", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 11: a G4 tied into the middle note of a chord E-G-B, all marked
        const tie: DOMRect = (container.querySelector(".vf-stavetie") as SVGGElement).getBBox() as DOMRect;
        const left: DOMRect = parenthesesBoxes(vfNotes(11)[1])[0];
        expect(tie.x + tie.width).to.be.at.most(left.x + 0.01); // getBBox() has float precision
    });

    it("starts a tie from a flagged second right of its parentheses", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 12: an eighth note chord F-G-A with an up stem, all marked, tied from its A4
        const tie: DOMRect = (container.querySelectorAll(".vf-stavetie")[1] as SVGGElement).getBBox() as DOMRect;
        const right: DOMRect = parenthesesBoxes(vfNotes(12)[0])[1];
        expect(tie.x).to.be.at.least(right.x + right.width - 0.01);
    });

    it("goes around the ledger lines of chord notes further out", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 12: a chord A5-E6-F6 with a down stem and only the A5 marked. The ledger lines of the E6, left of the stem,
        //   pass the A5.
        const chord: any = vfNotes(12).find(vfNote => vfNote.keys.length === 3 && vfNote.keys[0] === "an/5");
        const ledgers: (vfNote: any) => DOMRect = vfNote =>
            (container.querySelector(`[id="vf-${vfNote.getAttribute("id")}ledgers"]`) as SVGGElement).getBBox() as DOMRect;
        const left: DOMRect = parenthesesBoxes(chord)[0];
        expect(left.x + left.width).to.be.at.most(ledgers(chord).x + 0.01);

        // the ledger lines of a hidden E6 are still drawn
        const notes: any[] = osmd.GraphicSheet.MeasureList[11][0].staffEntries.flatMap(staffEntry =>
            staffEntry.graphicalVoiceEntries.flatMap(voiceEntry => voiceEntry.notes));
        notes[notes.length - 2].sourceNote.PrintObject = false;
        osmd.render();
        const rerendered: any = vfNotes(12).find(vfNote => vfNote.keys.length === 3 && vfNote.keys[0] === "an/5");
        const leftHidden: DOMRect = parenthesesBoxes(rerendered)[0];
        expect(leftHidden.x + leftHidden.width).to.be.at.most(ledgers(rerendered).x + 0.01);
    });

    it("fits the scaled ledger lines of a grace note second", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 12: a grace note second B3-C4, with a ledger line across both columns
        const grace: any = vfNotes(12).find(vfNote => vfNote.getCategory() === "gracenotes");
        const right: DOMRect = parenthesesBoxes(grace)[1];
        const ledger: DOMRect = (container.querySelector(`[id="vf-${grace.getAttribute("id")}ledgers"]`) as SVGGElement).getBBox() as DOMRect;
        expect(right.x).to.be.at.least(ledger.x + ledger.width - 0.01);
        expect(right.x).to.be.at.most(ledger.x + ledger.width + 1);
    });

    it("keeps dots clear of a pair around a slash head on ledger lines", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 13: a dotted cue chord B3-C4 with a slash C4, whose ledger line reaches further than the slash head
        const [chord] = vfNotes(13);
        const right: DOMRect = parenthesesBoxes(chord)[1];
        const dot: any = chord.modifiers.find(modifier => modifier.getCategory() === "dots");
        expect(chord.getModifierStartXY(Vex.Flow.Modifier.Position.RIGHT, 0).x + dot.getXShift() + dot.width - 2 * dot.radius)
            .to.be.at.least(right.x + right.width);
    });

    it("keeps the layout on a second render with hidden marked notes", async () => {
        await render("test_notehead_parentheses.musicxml");
        for (const entry of [0, 2]) {
            osmd.GraphicSheet.MeasureList[0][0].staffEntries[entry].graphicalVoiceEntries[0].notes[0].sourceNote.PrintObject = false;
        }
        osmd.updateGraphic(); // new VexFlow notes, as after load()
        const lastNoteX: () => number = () => {
            osmd.render();
            return vfNotes(1)[3].getAbsoluteX();
        };

        // the layout is computed before the heads of hidden notes are made transparent
        expect(lastNoteX()).to.be.closeTo(lastNoteX(), 0.01);
    });

    it("centres a pair on a custom head, which is another glyph than the duration's", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 14: quarter notes with inverted triangle and circle-x heads, stems down and up. Measure 15: a whole x.
        for (const vfNote of [...vfNotes(14), ...vfNotes(15)]) {
            const [left, right] = parenthesesBoxes(vfNote);
            const head: DOMRect = (vfNote.getAttribute("el").querySelector(".vf-notehead") as SVGGElement).getBBox() as DOMRect;
            expect(head.x - left.x - left.width).to.be.closeTo(1.5, 0.6);
            expect(right.x - head.x - head.width).to.be.closeTo(1.5, 0.6);
        }
    });

    it("reserves their width once next to an accidental", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 2: the first note has a sharp. Compare its left side with and without parentheses.
        const marked: number = vfNotes(2)[0].getMetrics().modLeftPx;
        osmd.GraphicSheet.MeasureList[1][0].staffEntries[0].graphicalVoiceEntries[0].notes[0].sourceNote.NoteheadParentheses = false;
        osmd.updateGraphic();
        osmd.render();
        expect(marked - vfNotes(2)[0].getMetrics().modLeftPx).to.be.closeTo(5.5, 0.1); // the gap and the parenthesis
    });

    it("draws one pair around the marked outer notes of a chord a third apart", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 6: a chord F-G-A with F and A marked
        expect(parenthesesBoxes(vfNotes(6)[1]).length).to.equal(2);

        // hidden, the marked notes leave no pair around the unmarked G
        const notes: any[] = osmd.GraphicSheet.MeasureList[5][0].staffEntries[1].graphicalVoiceEntries[0].notes;
        notes[0].sourceNote.PrintObject = false;
        notes[2].sourceNote.PrintObject = false;
        osmd.render();
        expect(vfNotes(6)[1].getAttribute("el").querySelectorAll(".vf-notehead-parentheses path").length).to.equal(0);
        notes[2].sourceNote.PrintObject = true;
        osmd.render();
        expect(parenthesesBoxes(vfNotes(6)[1]).length).to.equal(2);
    });

    it("looks only at its own note's heads, also a slash head, not at another voice's hidden note", async () => {
        await render("test_notehead_parentheses.musicxml");

        // measure 10: a marked C5 beside a hidden B4 of the second voice, then a chord with a marked slash head
        const notes: any[] = vfNotes(10);
        const beside: any = notes.find(vfNote => vfNote.keys[0] === "cn/5");
        const [left, right] = parenthesesBoxes(beside);
        expect(right.x - left.x - left.width).to.be.closeTo(beside.getGlyphWidth() + 3, 0.1); // a gap of 1.5 each side

        const chord: any = notes.find(vfNote => vfNote.keys.length === 2);
        // the slash head is the upper one of a second, displaced to the right of the stem
        expect(parenthesesBoxes(chord)[1].x).to.be.at.least(chord.note_heads[1].getAbsoluteX() + (Vex.Flow as any).SLASH_NOTEHEAD_WIDTH);
    });

    it("follows the notes' visibility from one render to the next", async () => {
        await render("test_notehead_parentheses.musicxml");
        const sourceNote: (measure: number, entry: number) => any = (measure, entry) =>
            osmd.GraphicSheet.MeasureList[measure - 1][0].staffEntries[entry].graphicalVoiceEntries[0].notes[0].sourceNote;
        const fills: (vfNote: any) => string[] = vfNote => Array.from(
            vfNote.getAttribute("el").querySelectorAll(".vf-notehead-parentheses path") as NodeListOf<Element>,
            path => path.getAttribute("fill"));

        // a single note, and the lowest note of a chord whose three notes are marked (measure 3)
        const chordHeight: number = parenthesesBoxes(vfNotes(3)[1])[0].height;
        sourceNote(1, 0).PrintObject = false;
        sourceNote(3, 1).PrintObject = false;
        osmd.render();
        expect(fills(vfNotes(1)[0])).to.deep.equal([]);
        expect(fills(vfNotes(3)[1])).to.deep.equal([null, null]); // black, which the SVG backend leaves out
        expect(parenthesesBoxes(vfNotes(3)[1])[0].height).to.be.lessThan(chordHeight);

        sourceNote(1, 0).PrintObject = true;
        osmd.render();
        expect(fills(vfNotes(1)[0])).to.deep.equal([null, null]); // black, which the SVG backend leaves out

        // measure 4: hiding the displaced, unmarked head of a second narrows the pair around the other one
        const width: () => number = () => {
            const [left, right] = parenthesesBoxes(vfNotes(4)[2]);
            return right.x - left.x;
        };
        const widthAroundBoth: number = width();
        osmd.GraphicSheet.MeasureList[3][0].staffEntries[2].graphicalVoiceEntries[0].notes[1].sourceNote.PrintObject = false;
        osmd.render();
        expect(width()).to.be.lessThan(widthAroundBoth - 8);
    });

    it("draws them on percussion staves", async () => {
        await render("test_notehead_parentheses.musicxml");

        // the second part is a drum staff, whose first note is marked
        expect(parenthesesBoxes(vfNotes(1, 1)[0]).length).to.equal(2);
    });

    it("recolors them with setColor(), like the note's other modifiers", async () => {
        await render("test_notehead_parentheses.musicxml");

        const graphicalNote: any = osmd.GraphicSheet.MeasureList[0][0].staffEntries[0].graphicalVoiceEntries[0].notes[0];
        const fills: () => string[] = () => Array.from(
            vfNotes(1)[0].getAttribute("el").querySelectorAll(".vf-notehead-parentheses path") as NodeListOf<Element>,
            path => path.getAttribute("fill"));
        const before: string[] = fills();
        graphicalNote.setColor("#00ff00", { applyToModifiers: false });
        expect(fills()).to.deep.equal(before);
        graphicalNote.setColor("#00ff00");
        expect(fills()).to.deep.equal(["#00ff00", "#00ff00"]);
    });

    it("leaves tab fret numbers to their own parentheses", async () => {
        await render("test_notehead_parentheses.musicxml");

        // the third part is a tab staff with every other fret number of its first measure marked, drawn as "(0)" (TabNote.FretParentheses)
        const tabNotes: NodeListOf<Element> = container.querySelectorAll(".vf-tabnote");
        expect(tabNotes.length).to.be.greaterThan(0);
        expect(container.querySelectorAll(".vf-tabnote .vf-notehead-parentheses").length).to.equal(0);
        expect(Array.from(tabNotes).some(tabNote => tabNote.textContent.includes("(0)"))).to.equal(true);
    });
});
