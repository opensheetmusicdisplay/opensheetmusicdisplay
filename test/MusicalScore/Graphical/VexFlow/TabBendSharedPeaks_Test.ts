import { expect, vi } from "vitest";
import { OpenSheetMusicDisplay } from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowVoiceEntry } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { VexFlowGraphicalNote } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowGraphicalNote";
import { TabNote } from "../../../../src/MusicalScore/VoiceData/TabNote";
import { TestUtils } from "../../../Util/TestUtils";

describe("Shared peaks for equal TAB chord bends", () => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => { div = TestUtils.getDivElement(document); div.style.width = "1100px"; });
    afterEach(() => { vi.restoreAllMocks(); osmd?.clear(); div.remove(); });

    function sample(): Document {
        return TestUtils.getScore("test_tab_bend_shared_peaks.musicxml").cloneNode(true) as Document;
    }
    async function render(shared?: boolean, score: Document = sample(), backend: "svg" | "canvas" = "svg"): Promise<void> {
        osmd?.clear();
        osmd = new OpenSheetMusicDisplay(div, {autoResize: false, backend});
        if (shared !== undefined) { osmd.EngravingRules.TabBendSharedPeaks = shared; }
        await osmd.load(score);
        osmd.render();
    }
    function entry(measure: number): VexFlowVoiceEntry {
        return osmd.GraphicSheet.MeasureList[measure][0].staffEntries[0].graphicalVoiceEntries[0] as VexFlowVoiceEntry;
    }
    function note(measure: number): VexFlowGraphicalNote {
        return entry(measure).notes[0] as VexFlowGraphicalNote;
    }
    function curves(measure: number): SVGGeometryElement[] {
        return Array.from(note(measure).getSVGGElement().querySelectorAll<SVGGeometryElement>('path[fill="none"]'));
    }
    function labels(measure: number): string[] {
        return Array.from(note(measure).getSVGGElement().querySelectorAll("text"))
            .map(text => text.textContent).filter(text => text === "Full" || text === "1/2");
    }
    function geometry(): string[] {
        return Array.from(div.querySelectorAll(".vf-tabnote")).map(group => group.innerHTML.replace(/id="[^"]*"/g, ""));
    }
    function sourceData(): string {
        return JSON.stringify(osmd.GraphicSheet.MeasureList.flatMap(row => row[0].staffEntries.flatMap(staff =>
            staff.graphicalVoiceEntries.flatMap(voice => voice.notes.map(graphical => {
                const source: TabNote = graphical.sourceNote as TabNote;
                return [source.Pitch.ToString(), source.Length.Numerator, source.Length.Denominator, source.BendArray];
            })))));
    }
    function checkShared(measure: number): void {
        const paths: SVGGeometryElement[] = curves(measure);
        const starts: number[] = entry(measure).notes.filter(graphical => (graphical.sourceNote as TabNote).BendArray.length > 0)
            .map(graphical => {
                const vf: VexFlowGraphicalNote = graphical as VexFlowGraphicalNote;
                return vf.vfnote[0].getYs()[vf.vfnote[1]] + 0.5;
            }).sort((a, b) => a - b);
        expect(paths.slice(0, 2).map(path => path.getPointAtLength(0).y).sort((a, b) => a - b)).to.deep.equal(starts);
        for (let i: number = 0; i < paths.length; i += 2) {
            const ends: DOMPoint[] = paths.slice(i, i + 2).map(path => path.getPointAtLength(path.getTotalLength()));
            // Rising curves converge; release curves start at the common peak and return to their own strings.
            if (i === paths.length - 2 && measure !== 0) {
                const releases: DOMPoint[] = paths.slice(i, i + 2).map(path => path.getPointAtLength(0));
                expect(releases[0].x).to.be.closeTo(releases[1].x, 0.01);
                expect(releases[0].y).to.be.closeTo(releases[1].y, 0.01);
                ends.map(point => point.y).sort((a, b) => a - b).forEach((y, index) => expect(y).to.be.closeTo(starts[index], 0.01));
            } else {
                expect(ends[0].x).to.be.closeTo(ends[1].x, 0.01);
                expect(ends[0].y).to.be.closeTo(ends[1].y, 0.01);
            }
        }
        const next: VexFlowGraphicalNote = osmd.GraphicSheet.MeasureList[measure][0].staffEntries[1]
            .graphicalVoiceEntries[0].notes[0] as VexFlowGraphicalNote;
        const bounds: DOMRect = note(measure).getSVGGElement().getBBox();
        expect(bounds.x + bounds.width).to.be.lessThan(next.getSVGGElement().getBBox().x);
    }

    it("defaults to separate bends and restores the same layout after toggling, without changing source notes", async () => {
        await render();
        expect(osmd.EngravingRules.TabBendSharedPeaks).to.equal(false);
        expect(labels(0)).to.deep.equal(["Full", "Full"]);
        const original: string[] = geometry();
        const source: string = sourceData();
        const width: number = osmd.GraphicSheet.MeasureList[0][0].minimumStaffEntriesWidth;
        osmd.EngravingRules.TabBendSharedPeaks = true;
        osmd.updateGraphic();
        osmd.render();
        expect(labels(0)).to.deep.equal(["Full"]);
        expect(osmd.GraphicSheet.MeasureList[0][0].minimumStaffEntriesWidth).to.be.lessThan(width);
        expect(sourceData()).to.equal(source);
        osmd.EngravingRules.TabBendSharedPeaks = false;
        osmd.updateGraphic();
        osmd.render();
        expect(geometry()).to.deep.equal(original);
        expect(osmd.GraphicSheet.MeasureList[0][0].minimumStaffEntriesWidth).to.equal(width);
    });

    it("shares matching rises and multi-stage bend/releases, preserving string anchors, labels and layout on redraw", async () => {
        const score: Document = sample();
        for (const bend of Array.from(score.querySelectorAll("part > measure:nth-child(2) bend"))) {
            bend.setAttribute("first-beat", "25");
            bend.setAttribute("accelerate", "yes");
        }
        await render(true, score);
        for (const width of [1100, 650]) {
            div.style.width = `${width}px`;
            osmd.render();
            for (const measure of [0, 1, 3]) { checkShared(measure); }
            expect(labels(0)).to.deep.equal(["Full"]);
            expect(labels(1)).to.deep.equal(["Full"]);
            expect(labels(3)).to.deep.equal(["1/2", "Full"]);
            // One upward arrowhead for the simple shared rise, rather than one per string.
            expect(note(0).getSVGGElement().querySelectorAll('path:not([fill="none"])')).to.have.length(1);
            expect(curves(3)).to.have.length(6); // the unbent third chord member acquires no curve
            for (const path of Array.from(div.querySelectorAll("path"))) { expect(path.getAttribute("d")).not.to.match(/NaN|Infinity/); }
        }
    });

    it("keeps unequal, differently timed and pre-bent phrases separate and excludes hidden chord members", async () => {
        await render(true);
        expect(labels(2)).to.deep.equal(["Full", "1/2"]);
        const changes: ((score: Document) => void)[] = [
            (score: Document): void => { score.querySelector("bend-alter").textContent = "1"; },
            (score: Document): void => { score.querySelector("bend").append(score.createElement("release")); },
            (score: Document): void => { score.querySelector("bend").append(score.createElement("pre-bend")); },
            ...["accelerate", "beats", "first-beat", "last-beat"].map(attribute => (score: Document): void => {
                score.querySelector("bend").setAttribute(attribute, attribute === "accelerate" ? "yes" : "50");
            }),
            (score: Document): void => { score.querySelector("part > measure:nth-child(2) release").setAttribute("offset", "1"); }
        ];
        for (const change of changes) {
            const score: Document = sample();
            change(score);
            await render(true, score);
            const measure: number = score.querySelector("release[offset]") ? 1 : 0;
            const paths: SVGGeometryElement[] = curves(measure);
            const ends: DOMPoint[] = paths.slice(0, 2).map(path => path.getPointAtLength(path.getTotalLength()));
            expect(Math.abs(ends[0].x - ends[1].x)).to.be.greaterThan(1);
        }
        const hidden: Document = sample();
        hidden.querySelector("part > measure note").setAttribute("print-object", "no");
        await render(true, hidden);
        expect(curves(0)).to.have.length(1);
        expect(labels(0)).to.deep.equal(["Full"]);
        osmd.EngravingRules.RenderHiddenNotes = true;
        osmd.updateGraphic();
        osmd.render();
        checkShared(0);
    });

    it("exposes the shared SVG gesture through public styling APIs and draws converging curves on Canvas", async () => {
        await render(true);
        const graphical: VexFlowGraphicalNote = note(0);
        expect(graphical.getModifierSVGs().filter(element => element.tagName === "path")).to.have.length(3);
        graphical.setColor("#cc2200", {applyToModifiers: true});
        for (const curve of curves(0)) { expect(curve.getAttribute("stroke")).to.equal("#cc2200"); }
        graphical.setVisible(false);
        expect(graphical.isVisible()).to.equal(false);
        graphical.setVisible(true);
        expect(graphical.isVisible()).to.equal(true);

        const endpoints: DOMPoint[] = [];
        const quadratic: typeof CanvasRenderingContext2D.prototype.quadraticCurveTo = CanvasRenderingContext2D.prototype.quadraticCurveTo;
        vi.spyOn(CanvasRenderingContext2D.prototype, "quadraticCurveTo").mockImplementation(function(this: CanvasRenderingContext2D,
                cpx: number, cpy: number, x: number, y: number): void {
            if (this.canvas === div.querySelector("canvas")) { endpoints.push(new DOMPoint(x, y).matrixTransform(this.getTransform())); }
            quadratic.call(this, cpx, cpy, x, y);
        });
        const score: Document = sample();
        for (const measure of Array.from(score.querySelectorAll("part > measure")).slice(1)) { measure.remove(); }
        await render(true, score, "canvas");
        expect(endpoints.length).to.be.at.least(2);
        const pair: DOMPoint[] = endpoints.slice(-2);
        expect(pair[0].x).to.be.closeTo(pair[1].x, 0.01);
        expect(pair[0].y).to.be.closeTo(pair[1].y, 0.01);
        const canvas: HTMLCanvasElement = div.querySelector("canvas");
        const pixels: Uint8ClampedArray = canvas.getContext("2d")
            .getImageData(Math.round(pair[0].x) - 2, Math.round(pair[0].y) - 2, 5, 5).data;
        expect(pixels.some((value, index) => index % 4 === 3 && value > 0)).to.equal(true);
    });
});
