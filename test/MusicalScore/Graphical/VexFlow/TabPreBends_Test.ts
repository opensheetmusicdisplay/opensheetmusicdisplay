import { expect, vi } from "vitest";
import Vex from "vexflow";
import { OpenSheetMusicDisplay } from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowGraphicalNote } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowGraphicalNote";
import { VexFlowVoiceEntry } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { TabNote } from "../../../../src/MusicalScore/VoiceData/TabNote";
import { TestUtils } from "../../../Util/TestUtils";

type NativeBend = Vex.Flow.Bend & {
    phrase: {text: string, preBend?: boolean}[];
    x_shift: number;
    text_line: number;
    spanTargets?: Vex.Flow.TabNote[];
};
type NativeTabNote = Vex.Flow.TabNote & {getModifiers(): Vex.Flow.Modifier[]};

describe("Fresh TAB pre-bends", () => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => { div = TestUtils.getDivElement(document); div.style.width = "1100px"; });
    afterEach(() => { vi.restoreAllMocks(); osmd?.clear(); div.remove(); });

    function sample(): Document { return TestUtils.getScore("test_tab_fresh_prebends.musicxml").cloneNode(true) as Document; }
    async function render(score: Document = sample(), backend: "svg" | "canvas" = "svg"): Promise<void> {
        osmd?.clear();
        osmd = new OpenSheetMusicDisplay(div, {autoResize: false, backend});
        await osmd.load(score); osmd.render();
    }
    function note(entry: number, measure: number = 0): VexFlowGraphicalNote {
        return osmd.GraphicSheet.MeasureList[measure][0].staffEntries[entry].graphicalVoiceEntries[0].notes[0] as VexFlowGraphicalNote;
    }
    function native(entry: number, measure: number = 0): NativeTabNote {
        return (note(entry, measure).parentVoiceEntry as VexFlowVoiceEntry).vfStaveNote as NativeTabNote;
    }
    function bends(entry: number, measure: number = 0): NativeBend[] {
        return native(entry, measure).getModifiers().filter(modifier => modifier instanceof Vex.Flow.Bend) as NativeBend[];
    }
    function curves(entry: number, measure: number = 0): SVGPathElement[] {
        return note(entry, measure).getModifierSVGs().filter(element => element.tagName === "path" &&
            element.getAttribute("fill") === "none") as unknown as SVGPathElement[];
    }
    function geometry(): string[] { return Array.from(div.querySelectorAll("path")).map(path => path.getAttribute("d")); }
    function checkVertical(path: SVGPathElement): void {
        expect(path.getBBox().width).to.be.closeTo(0, 0.01);
        expect(path.getBBox().height).to.be.greaterThan(5);
        expect(path.getPointAtLength(path.getTotalLength()).y).to.be.lessThan(path.getPointAtLength(0).y);
        expect(path.getAttribute("d")).not.to.contain("Q");
    }

    it("retains the pre-bend marker and draws vertical attacks with their release and interval labels", async () => {
        await render();
        const source: TabNote = note(0).sourceNote as TabNote;
        expect(source.BendArray).to.deep.equal([{bendalter: 2, direction: "up", preBend: true}]);
        expect(source.Length.RealValue).to.equal(0.25);
        expect([source.StringNumberTab, source.FretNumber]).to.deep.equal([3, 9]);
        checkVertical(curves(0)[0]);
        const fretText: SVGTextElement = note(0).getNoteheadSVGs()[0] as unknown as SVGTextElement;
        const fret: DOMRect = fretText.getBBox();
        const start: DOMPoint = curves(0)[0].getPointAtLength(0);
        expect(start.x).to.be.closeTo(Number(fretText.getAttribute("x")) + fret.width / 2, 1);
        expect(start.y).to.be.lessThan(fret.y);
        expect(curves(1)).to.have.length(2);
        checkVertical(curves(1)[0]);
        expect(curves(1)[1].getAttribute("d")).to.contain("Q");
        const peak: DOMPoint = curves(1)[0].getPointAtLength(curves(1)[0].getTotalLength());
        const release: DOMPoint = curves(1)[1].getPointAtLength(0);
        expect(release.x).to.be.closeTo(peak.x, 0.01);
        expect(release.y).to.be.closeTo(peak.y, 0.01);
        expect(bends(0)[0].phrase.map(part => part.text)).to.deep.equal(["Full"]);
        expect(bends(1)[0].phrase.map(part => part.text)).to.deep.equal(["1/2", ""]);
        expect(curves(2)[0].getAttribute("d")).to.contain("Q");
        expect(curves(3)[0].getAttribute("d")).to.contain("Q");
        const graceScore: Document = sample();
        const graceXml: Element = graceScore.querySelector("note");
        graceXml.prepend(graceScore.createElement("grace")); graceXml.querySelector("duration").remove();
        graceXml.querySelector("type").textContent = "eighth";
        await render(graceScore);
        const grace: VexFlowGraphicalNote = osmd.GraphicSheet.MeasureList[0][0].staffEntries.flatMap(entry =>
            entry.graphicalVoiceEntries.flatMap(voice => voice.notes)).find(graphical =>
                graphical.parentVoiceEntry.parentVoiceEntry.IsGrace) as VexFlowGraphicalNote;
        const gracePath: SVGPathElement = grace.getModifierSVGs().find(element => element.tagName === "path" &&
            element.getAttribute("fill") === "none") as unknown as SVGPathElement;
        checkVertical(gracePath);
        expect(gracePath.getPointAtLength(0).y).to.be.lessThan((grace.getNoteheadSVGs()[0] as unknown as SVGTextElement).getBBox().y);
    });

    it("stages chord pre-bends on their marked strings in either XML order and follows source visibility", async () => {
        for (const variant of ["normal", "reverse", "multi-stage"]) {
            const score: Document = sample();
            const chord: Element = score.querySelectorAll("part > measure")[1];
            if (variant === "reverse") {
                const first: Element = chord.querySelector("note");
                const second: Element = first.nextElementSibling;
                second.querySelector("chord").remove();
                first.prepend(score.createElement("chord")); chord.insertBefore(second, first);
            }
            if (variant === "multi-stage") {
                const ordinary: Element = chord.querySelectorAll("note")[3].querySelector("bend");
                ordinary.querySelector("bend-alter").textContent = "1";
                ordinary.after(ordinary.cloneNode(true));
            }
            await render(score);
            const attacks: SVGPathElement[] = curves(0, 1);
            expect(attacks).to.have.length(2);
            for (const [index, bend] of bends(0, 1).entries()) {
                checkVertical(attacks[index]);
                const start: DOMPoint = attacks[index].getPointAtLength(0);
                const anchor: {x: number, y: number} = native(0, 1).getModifierStartXY(Vex.Flow.Modifier.Position.ABOVE, bend.getIndex());
                expect(start.x).to.be.closeTo(anchor.x + bend.x_shift, 0.01);
                const fret: SVGTextElement = note(0, 1).getNoteheadSVGs()[bend.getIndex()] as unknown as SVGTextElement;
                expect(start.y).to.be.lessThan(fret.getBBox().y);
                expect(start.y).to.be.greaterThan(anchor.y - 13);
            }
            for (const entry of [0, 1]) {
                const labels: SVGTextElement[] = Array.from(note(entry, 1).getSVGGElement().querySelectorAll("text"))
                    .filter(text => ["Full", "1/2"].includes(text.textContent));
                expect(labels).to.have.length(entry === 1 && variant === "multi-stage" ? 3 : 2);
                for (let index: number = 1; index < labels.length; index++) {
                    expect(labels[index].getBBox().x).to.be.greaterThan(labels[index - 1].getBBox().x + labels[index - 1].getBBox().width);
                }
            }
            checkVertical(curves(3, 1)[0]); // A top-string attack must still rise above the fret.
            expect(curves(1, 1).filter(path => path.getAttribute("d").includes("Q"))).to.have.length(variant === "multi-stage" ? 3 : 2);
        }
        const hidden: Document = sample();
        hidden.querySelector("note").setAttribute("print-object", "no");
        await render(hidden);
        expect(curves(0)).to.have.length(0);
        osmd.EngravingRules.RenderHiddenNotes = true;
        osmd.updateGraphic(); osmd.render();
        checkVertical(curves(0)[0]);
    });

    it("does not stretch an initial pre-bend to a later hidden fret or consume that note's release", async () => {
        const score: Document = sample();
        const part: Element = score.querySelector("part");
        const measure: Element = part.querySelector("measure");
        const first: Element = measure.querySelector("note");
        const target: Element = first.cloneNode(true) as Element;
        const end: Element = first.cloneNode(true) as Element;
        target.querySelector("pitch step").textContent = "F";
        const alter: Element = score.createElement("alter"); alter.textContent = "1";
        target.querySelector("pitch").insertBefore(alter, target.querySelector("octave"));
        target.querySelector("notations").setAttribute("print-object", "no");
        target.querySelector("pre-bend").replaceWith(score.createElement("release"));
        end.querySelector("bend").remove(); end.querySelector("duration").textContent = "2";
        end.querySelector("type").textContent = "half";
        first.querySelector("pre-bend").remove();
        measure.replaceChildren(measure.querySelector("attributes"), first, target, end); part.replaceChildren(measure);
        await render(score.cloneNode(true) as Document);
        expect(bends(0)[0].spanTargets).to.have.length(2); // Ordinary bend: preserve the existing span behavior.
        first.querySelector("bend").append(score.createElement("pre-bend"));
        await render(score);
        expect(bends(0)[0].spanTargets).to.have.length(0);
        checkVertical(curves(0)[0]);
        expect(curves(1)).to.have.length(1);
        expect(curves(1)[0].getAttribute("d")).to.contain("Q");
    });

    it("reserves label space, reflows without drift, exposes SVG styling and paints the vertical attack on Canvas", async () => {
        await render();
        expect(bends(0)[0].getModifierContext().getExtraLeftPx()).to.be.greaterThan(10);
        const initial: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(initial);
        div.style.width = "650px"; osmd.Zoom = 1.2; osmd.render();
        checkVertical(curves(0)[0]);
        const resized: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(resized);
        for (const path of div.querySelectorAll("path")) { expect(path.getAttribute("d")).not.to.match(/NaN|Infinity/); }
        note(0).setColor("#cc2200", {applyToModifiers: true});
        for (const path of curves(0)) { expect(path.getAttribute("stroke")).to.equal("#cc2200"); }
        note(0).setVisible(false); expect(note(0).isVisible()).to.equal(false);
        note(0).setVisible(true); expect(note(0).isVisible()).to.equal(true);

        const paths: WeakMap<CanvasRenderingContext2D, {raw: DOMPoint, pixel: DOMPoint}[]> = new WeakMap();
        const painted: {raw: DOMPoint[], pixel: DOMPoint[], canvas: HTMLCanvasElement}[] = [];
        const moveTo: typeof CanvasRenderingContext2D.prototype.moveTo = CanvasRenderingContext2D.prototype.moveTo;
        const lineTo: typeof CanvasRenderingContext2D.prototype.lineTo = CanvasRenderingContext2D.prototype.lineTo;
        const quadratic: typeof CanvasRenderingContext2D.prototype.quadraticCurveTo = CanvasRenderingContext2D.prototype.quadraticCurveTo;
        const stroke: typeof CanvasRenderingContext2D.prototype.stroke = CanvasRenderingContext2D.prototype.stroke;
        vi.spyOn(CanvasRenderingContext2D.prototype, "moveTo").mockImplementation(function(this: CanvasRenderingContext2D, x: number, y: number): void {
            const raw: DOMPoint = new DOMPoint(x, y); paths.set(this, [{raw, pixel: raw.matrixTransform(this.getTransform())}]);
            moveTo.call(this, x, y);
        });
        vi.spyOn(CanvasRenderingContext2D.prototype, "lineTo").mockImplementation(function(this: CanvasRenderingContext2D, x: number, y: number): void {
            const raw: DOMPoint = new DOMPoint(x, y); paths.get(this)?.push({raw, pixel: raw.matrixTransform(this.getTransform())});
            lineTo.call(this, x, y);
        });
        vi.spyOn(CanvasRenderingContext2D.prototype, "quadraticCurveTo").mockImplementation(function(this: CanvasRenderingContext2D,
                cpx: number, cpy: number, x: number, y: number): void {
            paths.delete(this); quadratic.call(this, cpx, cpy, x, y);
        });
        vi.spyOn(CanvasRenderingContext2D.prototype, "stroke").mockImplementation(function(this: CanvasRenderingContext2D): void {
            const path: {raw: DOMPoint, pixel: DOMPoint}[] = paths.get(this);
            if (div.contains(this.canvas as HTMLCanvasElement) && path?.length === 2 && path[0].raw.x === path[1].raw.x) {
                painted.push({raw: path.map(point => point.raw), pixel: path.map(point => point.pixel), canvas: this.canvas as HTMLCanvasElement});
            }
            stroke.call(this);
        });
        await render(sample(), "canvas");
        const bend: NativeBend = bends(0)[0];
        const attackX: number = native(0).getModifierStartXY(Vex.Flow.Modifier.Position.ABOVE, bend.getIndex()).x;
        const peakY: number = native(0).getStave().getYForTopText(bend.text_line) + 3;
        const attack: typeof painted[number] = painted.find(path => Math.abs(path.raw[0].x - attackX) < 0.01 && Math.abs(path.raw[1].y - peakY) < 0.01);
        expect(attack).not.to.equal(undefined);
        const midpoint: DOMPoint = new DOMPoint(attack.pixel[0].x, (attack.pixel[0].y + attack.pixel[1].y) / 2);
        const pixels: Uint8ClampedArray = attack.canvas.getContext("2d").getImageData(Math.round(midpoint.x) - 1, Math.round(midpoint.y) - 1, 3, 3).data;
        expect(pixels.some((value, index) => index % 4 === 3 && value > 0)).to.equal(true);
    });
});
