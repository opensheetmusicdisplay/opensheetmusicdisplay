import Vex from "vexflow";
import { expect, vi } from "vitest";
import { OpenSheetMusicDisplay } from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowGraphicalNote } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowGraphicalNote";
import { TabDoit } from "../../../../src/MusicalScore/Graphical/VexFlow/TabDoit";
import { TabNote } from "../../../../src/MusicalScore/VoiceData/TabNote";
import { TestUtils } from "../../../Util/TestUtils";

describe("Straight TAB doits", () => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => { div = TestUtils.getDivElement(document); div.style.width = "1100px"; });
    afterEach(() => { osmd?.clear(); div.remove(); vi.restoreAllMocks(); });
    function sample(): Document { return TestUtils.getScore("test_tab_straight_doits.musicxml").cloneNode(true) as Document; }
    async function render(score: Document = sample(), backend: "svg" | "canvas" = "svg", rhythm: boolean = false): Promise<void> {
        osmd?.clear(); osmd = new OpenSheetMusicDisplay(div, {autoResize: false, backend});
        osmd.EngravingRules.TabRhythmRendered = rhythm;
        await osmd.load(score); osmd.render();
    }
    function notes(bar: number): VexFlowGraphicalNote[] {
        return osmd.GraphicSheet.MeasureList[bar][0].staffEntries.flatMap(entry =>
            entry.graphicalVoiceEntries.flatMap(voice => voice.notes)) as VexFlowGraphicalNote[];
    }
    function paths(note: VexFlowGraphicalNote): SVGPathElement[] {
        return note.getModifierSVGs().filter(element => element.tagName === "path" &&
            element.getAttribute("fill") === "none") as unknown as SVGPathElement[];
    }
    function geometry(): string[] { return Array.from(div.querySelectorAll("path")).map(path => path.getAttribute("d")); }
    function checkChord(string: number): void {
        const chord: VexFlowGraphicalNote[] = notes(1);
        expect(paths(chord[0])).to.have.length(1);
        const modifiers: TabDoit[] = (chord[0].vfnote[0] as Vex.Flow.TabNote & {getModifiers(): Vex.Flow.Modifier[]})
            .getModifiers().filter(modifier => modifier instanceof TabDoit) as TabDoit[];
        expect(modifiers).to.have.length(1);
        const anchor: VexFlowGraphicalNote = chord.find(note => note.vfnote[1] === modifiers[0].getIndex());
        expect((anchor.sourceNote as TabNote).DisplayedStringNumberTab).to.equal(string);
        const tail: SVGPathElement = paths(chord[0])[0];
        const start: DOMPoint = tail.getPointAtLength(0);
        const end: DOMPoint = tail.getPointAtLength(tail.getTotalLength());
        expect(start.y).to.be.closeTo(anchor.vfnote[0].getStave().getYForLine(string - 1) - 2, 0.02);
        expect(end.x).to.be.greaterThan(start.x + 10); expect(end.y).to.be.lessThan(start.y - 10);
    }
    function check(): void {
        expect(paths(notes(0)[0])).to.have.length(1);
        checkChord(2);
        expect(paths(notes(2)[0])).to.have.length(0); expect(paths(notes(3)[0])).to.have.length(0);
    }

    it("retains explicit straight markers per chord member, including split notation blocks and shape/style controls", async () => {
        await render(); check();
        expect(notes(0)[0].sourceNote instanceof TabNote).to.equal(true);
        expect((notes(0)[0].sourceNote as TabNote).StraightDoit).to.equal(true);
        expect(notes(1).every(note => (note.sourceNote as TabNote).StraightDoit)).to.equal(true);
        expect((notes(2)[0].sourceNote as TabNote).StraightDoit).to.equal(false);
        for (const shape of [undefined, "curved"]) {
            const score: Document = sample(); const doit: Element = score.querySelector("doit");
            if (shape) { doit.setAttribute("line-shape", shape); } else { doit.removeAttribute("line-shape"); }
            await render(score); expect(paths(notes(0)[0])).to.have.length(0);
        }
        for (const lineType of ["solid", "dashed", "dotted", "wavy"]) {
            const score: Document = sample(); score.querySelector("doit").setAttribute("line-type", lineType);
            await render(score); expect(paths(notes(0)[0])).to.have.length(lineType === "solid" ? 1 : 0);
        }
        const split: Document = sample(); const first: Element = split.querySelector("note");
        const extra: Element = split.createElement("notations"); extra.append(first.querySelector("articulations")); first.append(extra);
        await render(split); check();
        const chord: Element[] = Array.from(split.querySelectorAll("part > measure")[1].querySelectorAll("note"));
        chord[0].querySelector("articulations").remove(); // An unmarked upper string must not receive the tail.
        await render(split);
        checkChord(3);
        const reversed: Document = sample();
        const members: Element[] = Array.from(reversed.querySelectorAll("part > measure")[1].querySelectorAll("note"));
        members[1].querySelector("chord").remove(); members[0].prepend(reversed.createElement("chord")); members[0].before(members[1]);
        await render(reversed); check();
    });

    it("reserves room for dense rhythms, bends and top tuplets without layout drift", async () => {
        const score: Document = sample(); const part: Element = score.querySelector("part");
        const measure: Element = part.querySelector("measure"); const source: Element = measure.querySelector("note").cloneNode(true) as Element;
        source.querySelector("duration").textContent = "1"; source.querySelector("type").textContent = "eighth";
        measure.querySelector("divisions").textContent = "2";
        for (const note of measure.querySelectorAll("note")) { note.remove(); }
        for (let index: number = 0; index < 8; index++) {
            const note: Element = source.cloneNode(true) as Element;
            if (index % 2 === 1) { note.querySelector("articulations").remove(); } measure.append(note);
        }
        part.replaceChildren(measure); div.style.width = "420px"; await render(score, "svg", true);
        for (let index: number = 0; index < 7; index += 2) {
            const tailBox: DOMRect = paths(notes(0)[index])[0].getBBox();
            const following: DOMRect = (notes(0)[index + 1].getNoteheadSVGs()[0] as unknown as SVGGraphicsElement).getBBox();
            expect(following.x - tailBox.x - tailBox.width).to.be.greaterThan(1);
        }
        const initial: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(initial);
        const bend: Element = score.createElement("bend"); const alter: Element = score.createElement("bend-alter");
        alter.textContent = "2"; bend.append(alter); measure.querySelector("technical").append(bend);
        await render(score, "svg", true);
        const drawn: SVGPathElement[] = paths(notes(0)[0]);
        const tail: SVGPathElement = drawn.find(path => !path.getAttribute("d").includes("Q"));
        const curve: SVGPathElement = drawn.find(path => path.getAttribute("d").includes("Q"));
        expect(tail.getBBox().x).to.be.greaterThan(curve.getBBox().x + curve.getBBox().width);
        const mixed: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(mixed);
        const triplet: Document = sample(); const bar: Element = triplet.querySelector("part > measure");
        bar.querySelector("divisions").textContent = "3"; bar.querySelector("beats").textContent = "1";
        for (const note of bar.querySelectorAll("note")) { note.remove(); }
        for (let index: number = 0; index < 3; index++) {
            const note: Element = triplet.importNode(source, true) as Element;
            note.querySelector("step").textContent = "E"; note.querySelector("octave").textContent = "5";
            note.querySelector("string").textContent = "1";
            const timing: Element = triplet.createElement("time-modification");
            for (const [name, value] of [["actual-notes", "3"], ["normal-notes", "2"]]) {
                const child: Element = triplet.createElement(name); child.textContent = value; timing.append(child);
            }
            note.insertBefore(timing, note.querySelector("notations"));
            if (index !== 0) { note.querySelector("articulations").remove(); }
            if (index !== 1) {
                const tuplet: Element = triplet.createElement("tuplet");
                tuplet.setAttribute("type", index === 0 ? "start" : "stop");
                tuplet.setAttribute("placement", "above"); tuplet.setAttribute("bracket", "yes"); note.querySelector("notations").append(tuplet);
            }
            bar.append(note);
        }
        triplet.querySelector("part").replaceChildren(bar); await render(triplet);
        const bracket: DOMRect = div.querySelector<SVGGraphicsElement>(".vf-tuplet").getBBox();
        const doit: DOMRect = paths(notes(0)[0])[0].getBBox();
        expect(bracket.y + bracket.height, "top tuplet clears the doit").to.be.lessThan(doit.y);
        const upper: Element = bar.querySelector("note"); const lower: Element = upper.cloneNode(true) as Element;
        lower.querySelector("step").textContent = "B"; lower.querySelector("octave").textContent = "4";
        lower.querySelector("string").textContent = "2"; lower.querySelector("articulations").remove();
        upper.querySelector("tuplet").remove(); upper.prepend(triplet.createElement("chord")); upper.before(lower);
        await render(triplet);
        const chordBracket: DOMRect = div.querySelector<SVGGraphicsElement>(".vf-tuplet").getBBox();
        const chordDoit: DOMRect = paths(notes(0)[0])[0].getBBox();
        expect(chordBracket.y + chordBracket.height, "top tuplet clears a secondary chord member's doit").to.be.lessThan(chordDoit.y);
    });

    it("retains SVG coloring/visibility and grace-note scale across redraw, resize and source-hidden notes", async () => {
        await render(); const tail: SVGPathElement = paths(notes(0)[0])[0];
        notes(0)[0].setColor("#cc2200", {applyToModifiers: true}); expect(tail.getAttribute("stroke")).to.equal("#cc2200");
        notes(0)[0].setVisible(false); expect(getComputedStyle(tail).visibility).to.equal("hidden");
        notes(0)[0].setVisible(true); expect(getComputedStyle(tail).visibility).to.equal("visible");
        div.style.width = "650px"; osmd.Zoom = 1.2; osmd.render(); check();
        const resized: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(resized);
        for (const path of div.querySelectorAll("path")) { expect(path.getAttribute("d")).not.to.match(/NaN|Infinity/); }
        const hidden: Document = sample(); hidden.querySelector("note").setAttribute("print-object", "no");
        await render(hidden); expect(paths(notes(0)[0])).to.have.length(0);
        osmd.EngravingRules.RenderHiddenNotes = true; osmd.updateGraphic(); osmd.render(); check();
        const hiddenChord: Document = sample();
        hiddenChord.querySelectorAll("part > measure")[1].querySelector("note").setAttribute("print-object", "no");
        await render(hiddenChord); checkChord(3);
        osmd.EngravingRules.RenderHiddenNotes = true; osmd.updateGraphic(); osmd.render(); checkChord(2);
        const score: Document = sample(); const main: Element = score.querySelector("note");
        const grace: Element = main.cloneNode(true) as Element; grace.prepend(score.createElement("grace"));
        grace.querySelector("duration").remove(); grace.querySelector("type").textContent = "eighth"; main.before(grace);
        await render(score);
        const graceNote: VexFlowGraphicalNote = notes(0).find(note => note.sourceNote.IsGraceNote);
        const mainNote: VexFlowGraphicalNote = notes(0).find(note => !note.sourceNote.IsGraceNote);
        expect(paths(graceNote)).to.have.length(1); expect(paths(mainNote)).to.have.length(1);
        expect(paths(graceNote)[0].getBBox().width / paths(mainNote)[0].getBBox().width).to.be.closeTo(0.6, 0.02);
        const voices: Document = sample(); const bar: Element = voices.querySelectorAll("part > measure")[1];
        const members: Element[] = Array.from(bar.querySelectorAll("note"));
        members[1].querySelector("chord").remove();
        const backup: Element = voices.createElement("backup"); const duration: Element = voices.createElement("duration");
        duration.textContent = "4"; backup.append(duration); members[1].before(backup);
        for (let index: number = 0; index < members.length; index++) {
            const voice: Element = voices.createElement("voice"); voice.textContent = String(index + 1);
            members[index].insertBefore(voice, members[index].querySelector("type"));
        }
        await render(voices);
        expect(notes(1)[0].vfnote[0]).not.to.equal(notes(1)[1].vfnote[0]);
        for (const note of notes(1)) { expect(paths(note)).to.have.length(1); }
    });

    it("paints one upward tail per note or chord on Canvas", async () => {
        const pathsByContext: WeakMap<CanvasRenderingContext2D, {raw: DOMPoint, pixel: DOMPoint}[]> = new WeakMap();
        const painted: {points: DOMPoint[], canvas: HTMLCanvasElement}[] = [];
        const moveTo: typeof CanvasRenderingContext2D.prototype.moveTo = CanvasRenderingContext2D.prototype.moveTo;
        const lineTo: typeof CanvasRenderingContext2D.prototype.lineTo = CanvasRenderingContext2D.prototype.lineTo;
        const stroke: typeof CanvasRenderingContext2D.prototype.stroke = CanvasRenderingContext2D.prototype.stroke;
        vi.spyOn(CanvasRenderingContext2D.prototype, "moveTo").mockImplementation(function(this: CanvasRenderingContext2D, x: number, y: number): void {
            const raw: DOMPoint = new DOMPoint(x, y);
            pathsByContext.set(this, [{raw, pixel: raw.matrixTransform(this.getTransform())}]); moveTo.call(this, x, y);
        });
        vi.spyOn(CanvasRenderingContext2D.prototype, "lineTo").mockImplementation(function(this: CanvasRenderingContext2D, x: number, y: number): void {
            const raw: DOMPoint = new DOMPoint(x, y);
            pathsByContext.get(this)?.push({raw, pixel: raw.matrixTransform(this.getTransform())}); lineTo.call(this, x, y);
        });
        vi.spyOn(CanvasRenderingContext2D.prototype, "stroke").mockImplementation(function(this: CanvasRenderingContext2D): void {
            const path: {raw: DOMPoint, pixel: DOMPoint}[] = pathsByContext.get(this);
            if (div.contains(this.canvas as HTMLCanvasElement) && path?.length === 2 &&
                Math.abs(path[1].raw.x - path[0].raw.x - 16) < 0.02 && Math.abs(path[1].raw.y - path[0].raw.y + 15) < 0.02) {
                painted.push({points: path.map(point => point.pixel), canvas: this.canvas as HTMLCanvasElement});
            }
            stroke.call(this);
        });
        await render(sample(), "canvas"); expect(painted).to.have.length(2);
        for (const path of painted) {
            const midpoint: DOMPoint = new DOMPoint((path.points[0].x + path.points[1].x) / 2, (path.points[0].y + path.points[1].y) / 2);
            const pixels: Uint8ClampedArray = path.canvas.getContext("2d").getImageData(Math.round(midpoint.x) - 1, Math.round(midpoint.y) - 1, 3, 3).data;
            expect(pixels.some((value, index) => index % 4 === 3 && value > 0)).to.equal(true);
        }
    });
});
