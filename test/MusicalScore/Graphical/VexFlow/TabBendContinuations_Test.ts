import Vex from "vexflow";
import { expect, vi } from "vitest";
import { OpenSheetMusicDisplay } from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowGraphicalNote } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowGraphicalNote";
import { VexFlowMeasure } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { TestUtils } from "../../../Util/TestUtils";

describe("Held and cross-bar TAB bends", () => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => { div = TestUtils.getDivElement(document); div.style.width = "1100px"; });
    afterEach(() => { osmd?.clear(); div.remove(); vi.restoreAllMocks(); });
    function sample(): Document { return TestUtils.getScore("test_tab_bend_continuations.musicxml").cloneNode(true) as Document; }
    async function render(score: Document = sample(), backend: "svg" | "canvas" = "svg"): Promise<void> {
        osmd?.clear();
        osmd = new OpenSheetMusicDisplay(div, {autoResize: false, backend, newSystemFromXML: true});
        await osmd.load(score); osmd.render();
    }
    function note(bar: number): VexFlowGraphicalNote {
        return osmd.GraphicSheet.MeasureList[bar][0].staffEntries.flatMap(entry => entry.graphicalVoiceEntries)
            .find(entry => !entry.parentVoiceEntry.IsGrace).notes[0] as VexFlowGraphicalNote;
    }
    function curves(bar: number): SVGPathElement[] {
        return note(bar).getModifierSVGs().filter(element =>
            element.tagName === "path" && element.getAttribute("fill") === "none") as unknown as SVGPathElement[];
    }
    function center(bar: number): number {
        return (note(bar).vfnote[0] as Vex.Flow.TabNote).getModifierStartXY(Vex.Flow.Modifier.Position.ABOVE, 0).x;
    }
    function end(bar: number): number { return (osmd.GraphicSheet.MeasureList[bar][0] as VexFlowMeasure).getVFStave().getNoteEndX() - 4; }
    function point(path: SVGPathElement, last: boolean = false): DOMPoint { return path.getPointAtLength(last ? path.getTotalLength() : 0); }
    function geometry(): string[] { return Array.from(div.querySelectorAll("path")).map(path => path.getAttribute("d")); }
    function check(): void {
        const rise: SVGPathElement = curves(0)[0];
        const hold: SVGPathElement = curves(1)[0];
        const release: SVGPathElement = curves(2)[0];
        expect(point(rise, true).x).to.be.closeTo(center(1), 0.02);
        expect(point(hold).x).to.be.closeTo(center(1), 0.02);
        expect(point(hold, true).x).to.be.closeTo(center(2), 0.02);
        expect(point(hold).y).to.be.closeTo(point(rise, true).y, 0.02);
        expect(point(release).y).to.be.closeTo(point(hold, true).y, 0.02);
        expect(point(release, true).x).to.be.closeTo(end(2), 0.02);
        expect(getComputedStyle(hold).strokeDasharray).to.equal("3px, 3px");
        expect(curves(1)).to.have.length(1); expect(curves(2)).to.have.length(1);
        expect(note(1).getModifierSVGs().filter(element => element.tagName === "text")).to.have.length(0);
        expect(note(2).getModifierSVGs().filter(element => element.tagName === "text")).to.have.length(0);
        expect(point(curves(3)[0], true).x).to.be.closeTo(end(3), 0.02); // Re-bend after the tied release.
        for (const path of div.querySelectorAll("path")) { expect(path.getAttribute("d")).not.to.match(/NaN|Infinity/); }
    }

    it("anchors tied rises, held peaks and releases across bars without repeating attacks or labels", async () => {
        await render(); check();
        const initial: string[] = geometry(); osmd.render(); check(); expect(geometry()).to.deep.equal(initial);
        div.style.width = "800px"; osmd.render(); check();
        const source: Document = sample();
        const first: Element = source.querySelector("note");
        first.querySelector("bend").append(source.createElement("pre-bend"));
        await render(source);
        const attack: SVGPathElement = curves(0)[0];
        expect(point(attack).x).to.be.closeTo(point(attack, true).x, 0.02);
        expect(curves(0)).to.have.length(2); // Fresh attack followed by a hold to the tied marker.
        expect(point(curves(0)[1], true).x).to.be.closeTo(center(1), 0.02);
        const compact: Document = sample();
        const firstBar: Element = compact.querySelector("part > measure");
        firstBar.querySelector("beats").textContent = "5";
        firstBar.append(...Array.from(compact.querySelectorAll("part > measure:not(:first-child) > note")));
        for (const bar of compact.querySelectorAll("part > measure:not(:first-child)")) { bar.remove(); }
        await render(compact);
        const entries: VexFlowGraphicalNote[] = osmd.GraphicSheet.MeasureList[0][0].staffEntries.flatMap(entry =>
            entry.graphicalVoiceEntries.flatMap(voice => voice.notes)) as VexFlowGraphicalNote[];
        const hold: SVGPathElement = entries[1].getModifierSVGs().find(element => element.hasAttribute("stroke-dasharray")) as unknown as SVGPathElement;
        expect(point(hold, true).x).to.be.closeTo((entries[2].vfnote[0] as Vex.Flow.TabNote)
            .getModifierStartXY(Vex.Flow.Modifier.Position.ABOVE, 0).x, 0.02);
        const release: SVGPathElement = entries[2].getModifierSVGs().find(element => element.getAttribute("fill") === "none") as unknown as SVGPathElement;
        expect(point(release, true).x).to.be.closeTo(entries[3].vfnote[0].getAbsoluteX() - 4, 0.02);
    });

    it("requires matching visible single-note sustains, while retaining grace and technique endpoint memberships", async () => {
        const changes: ((score: Document, held: Element) => void)[] = [
            (score): void => { for (const marker of score.querySelectorAll("tie, tied")) { marker.remove(); } },
            (_score, held): void => { held.querySelector("fret").textContent = "10"; },
            (_score, held): void => { held.querySelector("string").textContent = "2"; },
            (_score, held): void => { held.querySelector("bend-alter").textContent = "1"; },
            (_score, held): void => { held.setAttribute("print-object", "no"); },
            (score, held): void => { const chord: Element = held.cloneNode(true) as Element; chord.prepend(score.createElement("chord")); held.after(chord); },
            (score, held): void => { held.querySelector("technical").append(held.querySelector("bend").cloneNode(true)); },
            (score, held): void => { const forward: Element = score.createElement("forward"); const duration: Element = score.createElement("duration");
                duration.textContent = "1"; forward.append(duration); held.before(forward); },
            (_score, held): void => { held.querySelector("step").textContent = "F"; },
            (_score, held): void => { held.querySelector("notations").setAttribute("print-object", "no"); }
        ];
        for (const [index, change] of changes.entries()) {
            const score: Document = sample(); change(score, score.querySelectorAll("part > measure")[1].querySelector("note"));
            await render(score);
            if (index === 7) {
                expect(curves(1)).to.have.length(2); // After the gap, this is a fresh pre-bend plus its own outgoing hold.
                expect(point(curves(1)[0]).x).to.be.closeTo(point(curves(1)[0], true).x, 0.02);
            } else {
                expect(div.querySelectorAll('path[stroke-dasharray="3, 3"]'), "no inferred hold in variant " + index).to.have.length(0);
            }
        }
        const technique: Document = sample();
        const bars: Element[] = Array.from(technique.querySelectorAll("part > measure"));
        const grace: Element = bars[1].querySelector("note").cloneNode(true) as Element;
        grace.prepend(technique.createElement("grace")); grace.querySelector("duration").remove();
        for (const marker of grace.querySelectorAll("tie, tied, bend")) { marker.remove(); } bars[1].prepend(grace);
        await render(technique); check();
        const before: Element = bars[0].cloneNode(true) as Element;
        for (const marker of before.querySelectorAll("tie, tied, bend")) { marker.remove(); }
        before.querySelector("step").textContent = "D"; before.querySelector("fret").textContent = "7";
        const hammer: (bar: Element, type: string) => void = (bar, type) => {
            const marker: Element = technique.createElement("hammer-on"); marker.setAttribute("type", type);
            marker.setAttribute("number", "1"); bar.querySelector("technical").append(marker);
        };
        hammer(before, "start"); hammer(bars[0], "stop");
        bars[0].querySelector("attributes").remove(); bars[0].before(before);
        await render(technique);
        expect(note(1).sourceNote.NoteTies.length).to.be.greaterThan(1);
        expect(point(curves(1)[0], true).x).to.be.closeTo(center(2), 0.02);
        expect(getComputedStyle(curves(2)[0]).strokeDasharray).to.equal("3px, 3px");
    });

    it("splits at system boundaries and recomputes held/release geometry on reflow", async () => {
        const score: Document = sample();
        const bars: Element[] = Array.from(score.querySelectorAll("part > measure"));
        const print: Element = score.createElement("print"); print.setAttribute("new-system", "yes"); bars[2].prepend(print);
        await render(score);
        expect(osmd.GraphicSheet.MeasureList[1][0].ParentStaffLine).not.to.equal(osmd.GraphicSheet.MeasureList[2][0].ParentStaffLine);
        expect(point(curves(1)[0], true).x).to.be.closeTo(end(1), 0.02);
        expect(point(curves(2)[0]).x).to.be.closeTo(center(2), 0.02);
        expect(curves(2)).to.have.length(1); // A continued release, not a vertical pre-bend attack.
        const initial: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(initial);
        div.style.width = "650px"; osmd.Zoom = 1.2; osmd.render();
        const resized: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(resized);
        for (const path of div.querySelectorAll("path")) { expect(path.getAttribute("d")).not.to.match(/NaN|Infinity/); }
        // A separate release marker on the next system also retains the held starting pitch.
        bars[2].querySelector("pre-bend").parentElement.remove();
        await render(score);
        expect(curves(2)).to.have.length(1);
        expect(point(curves(2)[0]).x).to.be.closeTo(center(2), 0.02);
        expect(point(curves(2)[0]).y).to.be.lessThan(point(curves(2)[0], true).y);
        osmd.setOptions({drawFromMeasureNumber: 2, drawUpToMeasureNumber: 3});
        osmd.render();
        expect(curves(1)).to.have.length(2); // The clipped start retains its explicit pre-bend reminder.
        expect(point(curves(1)[0]).x).to.be.closeTo(point(curves(1)[0], true).x, 0.02);
        const clipped: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(clipped);
    });

    it("exposes the held paths to SVG styling and paints dashed holds on Canvas", async () => {
        await render();
        const hold: SVGPathElement = curves(1)[0];
        note(1).setColor("#cc2200", {applyToModifiers: true}); expect(hold.getAttribute("stroke")).to.equal("#cc2200");
        note(1).setVisible(false); expect(getComputedStyle(hold).visibility).to.equal("hidden");
        note(1).setVisible(true); expect(getComputedStyle(hold).visibility).to.equal("visible");
        const paths: WeakMap<CanvasRenderingContext2D, DOMPoint[]> = new WeakMap();
        const painted: {points: DOMPoint[], canvas: HTMLCanvasElement}[] = [];
        const moveTo: typeof CanvasRenderingContext2D.prototype.moveTo = CanvasRenderingContext2D.prototype.moveTo;
        const lineTo: typeof CanvasRenderingContext2D.prototype.lineTo = CanvasRenderingContext2D.prototype.lineTo;
        const stroke: typeof CanvasRenderingContext2D.prototype.stroke = CanvasRenderingContext2D.prototype.stroke;
        vi.spyOn(CanvasRenderingContext2D.prototype, "moveTo").mockImplementation(function(this: CanvasRenderingContext2D, x: number, y: number): void {
            paths.set(this, [new DOMPoint(x, y).matrixTransform(this.getTransform())]); moveTo.call(this, x, y);
        });
        vi.spyOn(CanvasRenderingContext2D.prototype, "lineTo").mockImplementation(function(this: CanvasRenderingContext2D, x: number, y: number): void {
            paths.get(this)?.push(new DOMPoint(x, y).matrixTransform(this.getTransform())); lineTo.call(this, x, y);
        });
        vi.spyOn(CanvasRenderingContext2D.prototype, "stroke").mockImplementation(function(this: CanvasRenderingContext2D): void {
            const points: DOMPoint[] = paths.get(this);
            if (div.contains(this.canvas as HTMLCanvasElement) && points?.length === 2 && this.getLineDash().join() === "3,3") {
                painted.push({points, canvas: this.canvas as HTMLCanvasElement});
            }
            stroke.call(this);
        });
        await render(sample(), "canvas");
        expect(painted.length).to.be.greaterThan(0);
        const path: typeof painted[number] = painted[painted.length - 1];
        expect(path.points[1].x - path.points[0].x).to.be.greaterThan(20);
        expect(path.points[0].y).to.be.closeTo(path.points[1].y, 0.02);
        const pixels: Uint8ClampedArray = path.canvas.getContext("2d").getImageData(Math.round(path.points[0].x + 1),
            Math.round(path.points[0].y) - 1, 2, 3).data;
        expect(pixels.some((value, index) => index % 4 === 3 && value > 0)).to.equal(true);
    });
});
