import { expect } from "vitest";
import Vex from "vexflow";
import { OpenSheetMusicDisplay } from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowGraphicalNote } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowGraphicalNote";
import { VexFlowVoiceEntry } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { VexFlowTabMeasure } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowTabMeasure";
import { TestUtils } from "../../../Util/TestUtils";

describe("Explicit rests for standalone TAB instruments", () => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => { div = TestUtils.getDivElement(document); div.style.width = "1100px"; });
    afterEach(() => { osmd?.clear(); div.remove(); });

    function sample(): Document {
        return TestUtils.getScore("test_tab_explicit_rests.musicxml").cloneNode(true) as Document;
    }
    async function render(enabled?: boolean, score: Document = sample(), backend: "svg" | "canvas" = "svg"): Promise<void> {
        osmd?.clear();
        osmd = new OpenSheetMusicDisplay(div, {autoResize: false, backend});
        if (enabled !== undefined) { osmd.EngravingRules.TabRestsRendered = enabled; }
        await osmd.load(score);
        osmd.render();
    }
    function notes(measure: number, staff: number = 0): VexFlowGraphicalNote[] {
        return osmd.GraphicSheet.MeasureList[measure][staff].staffEntries.flatMap(entry =>
            entry.graphicalVoiceEntries.flatMap(voice => voice.notes)) as VexFlowGraphicalNote[];
    }
    function rests(measure: number, staff: number = 0): VexFlowGraphicalNote[] {
        return notes(measure, staff).filter(note => note.sourceNote.isRest());
    }
    function drawn(rest: VexFlowGraphicalNote): boolean { return Boolean(rest.getSVGGElement()); }
    function geometry(): string[] {
        return Array.from(div.querySelectorAll("svg path")).map(path => path.getAttribute("d"));
    }
    function pairedSample(tabsOnly: boolean = false): Document {
        const score: Document = sample();
        const measures: Element[] = Array.from(score.querySelectorAll("part > measure"));
        for (const measure of measures.slice(1)) { measure.remove(); }
        const attributes: Element = measures[0].querySelector("attributes");
        const tabClef: Element = attributes.querySelector("clef");
        tabClef.setAttribute("number", "2");
        const staves: Element = score.createElement("staves"); staves.textContent = "2";
        attributes.insertBefore(staves, tabClef);
        const standardClef: Element = tabClef.cloneNode(true) as Element;
        standardClef.setAttribute("number", "1");
        standardClef.querySelector("sign").textContent = tabsOnly ? "TAB" : "G";
        standardClef.querySelector("line").textContent = tabsOnly ? "5" : "2";
        attributes.insertBefore(standardClef, tabClef);
        attributes.querySelector("staff-details").setAttribute("number", "2");
        if (tabsOnly) {
            const details: Element = attributes.querySelector("staff-details").cloneNode(true) as Element;
            details.setAttribute("number", "1"); attributes.append(details);
        }
        const tabNotes: Element[] = Array.from(measures[0].querySelectorAll("note"));
        for (const note of tabNotes) {
            const voice: Element = score.createElement("voice"); voice.textContent = "5";
            note.insertBefore(voice, note.querySelector("type"));
            const staff: Element = score.createElement("staff"); staff.textContent = "2";
            note.insertBefore(staff, note.querySelector("notations"));
        }
        const backup: Element = score.createElement("backup");
        const duration: Element = score.createElement("duration"); duration.textContent = "8";
        backup.append(duration); measures[0].append(backup);
        for (const tabNote of tabNotes) {
            const standardNote: Element = tabNote.cloneNode(true) as Element;
            standardNote.querySelector("voice").textContent = "1";
            standardNote.querySelector("staff").textContent = "1";
            if (!tabsOnly) { standardNote.querySelector("notations")?.remove(); }
            measures[0].append(standardNote);
        }
        return score;
    }

    it("defaults to ghost rests and toggles native rhythmic/measure glyphs without changing source durations", async () => {
        await render();
        expect(osmd.EngravingRules.TabRestsRendered).to.equal(false);
        expect(rests(0).some(drawn)).to.equal(false);
        const original: string[] = geometry();
        osmd.EngravingRules.TabRestsRendered = true;
        osmd.updateGraphic(); osmd.render();
        for (const [measure, expected] of [[0, [0.25, 0.125, 0.5]], [1, [0.375, 0.5]], [2, [1]]] as [number, number[]][]) {
            expect(rests(measure).every(drawn)).to.equal(true);
            expect(rests(measure).map(rest => rest.sourceNote.Length.RealValue)).to.deep.equal(expected);
            expect(rests(measure).every(rest => (rest.parentVoiceEntry as VexFlowVoiceEntry).vfStaveNote instanceof Vex.Flow.StaveNote)).to.equal(true);
        }
        expect(rests(1)[0].getModifierSVGs().length).to.be.greaterThan(0); // augmentation dot
        osmd.EngravingRules.TabRestsRendered = false;
        osmd.updateGraphic(); osmd.render();
        expect(geometry()).to.deep.equal(original);
        // A whole-measure rest keeps the actual 3/4 or 7/8 duration and is centered rather than drawn at the first beat.
        for (const [beats, beatType, duration, length] of [[3, 4, 6, 0.75], [7, 8, 7, 0.875]]) {
            const score: Document = sample();
            const part: Element = score.querySelector("part");
            const attributes: Element = part.querySelector("attributes").cloneNode(true) as Element;
            const measure: Element = part.querySelectorAll("measure")[2].cloneNode(true) as Element;
            attributes.querySelector("beats").textContent = String(beats);
            attributes.querySelector("beat-type").textContent = String(beatType);
            measure.querySelector("duration").textContent = String(duration);
            measure.prepend(attributes); part.replaceChildren(measure);
            await render(true, score);
            expect(rests(0)[0].sourceNote.Length.RealValue).to.equal(length);
            const box: DOMRect = (rests(0)[0].getNoteheadSVGs()[0] as unknown as SVGGraphicsElement).getBBox();
            const stave: Vex.Flow.Stave = (osmd.GraphicSheet.MeasureList[0][0] as VexFlowTabMeasure).getVFStave();
            expect(box.x + box.width / 2).to.be.closeTo((stave.getNoteStartX() + stave.getNoteEndX()) / 2, 5);
        }
    });

    it("suppresses rests during another voice's visible frets, including sustained notes, and follows voice visibility", async () => {
        await render(true);
        expect(rests(3).map(drawn)).to.deep.equal([false, false, true, true]);
        const score: Document = sample();
        score.querySelector('measure[number="4"] note').setAttribute("print-object", "no");
        await render(true, score);
        expect(rests(3).every(drawn)).to.equal(true);
        osmd.EngravingRules.RenderHiddenNotes = true;
        osmd.EngravingRules.RenderMultipleRestMeasures = false; // inspect individual rests when the other voice is hidden
        osmd.updateGraphic(); osmd.render();
        expect(rests(3).map(drawn)).to.deep.equal([false, false, true, true]);
        const fret: VexFlowGraphicalNote = notes(3).find(note => !note.sourceNote.isRest());
        fret.sourceNote.ParentVoiceEntry.ParentVoice.Visible = false;
        osmd.render();
        expect(rests(3).every(drawn)).to.equal(true);
        fret.sourceNote.ParentVoiceEntry.ParentVoice.Visible = true;
        osmd.render();
        expect(rests(3).map(drawn)).to.deep.equal([false, false, true, true]);
        // A hidden bend endpoint has no fret to avoid, even though its source note is visible.
        const hiddenFret: Document = sample();
        hiddenFret.querySelector('measure[number="4"] notations').setAttribute("print-object", "no");
        await render(true, hiddenFret);
        expect(rests(3).every(drawn)).to.equal(true);
        const boxes: DOMRect[] = rests(3).map(rest => (rest.getNoteheadSVGs()[0] as unknown as SVGGraphicsElement).getBBox());
        expect(boxes[0].y).to.be.closeTo(boxes[2].y, 0.01); // a hidden fret must not push a rest away from the staff
        const missingFret: Document = sample();
        missingFret.querySelector('measure[number="4"] technical').remove();
        await render(true, missingFret);
        expect(rests(3).map(drawn)).to.deep.equal([false, false, true, true]); // CreateTabNote still draws its fallback fret
    });

    it("leaves a paired instrument's TAB rests hidden, including when its standard staff is hidden, without affecting unrelated parts", async () => {
        await render(true, pairedSample());
        expect(osmd.Sheet.Instruments[0].Staves.map(staff => staff.isTab)).to.deep.equal([false, true]);
        const content: (staff: number) => (number | string)[][] = staff => notes(0, staff).map(note => [
            note.sourceNote.isRest() ? "rest" : note.sourceNote.Pitch.getHalfTone(),
            note.sourceNote.Length.RealValue, note.sourceNote.ParentVoiceEntry.Timestamp.RealValue
        ]);
        expect(content(0)).to.deep.equal(content(1)); // equivalent notation/TAB, including the G4 at string 3, fret 12
        expect(notes(0, 0).filter(note => !note.sourceNote.isRest()).every(drawn)).to.equal(true);
        expect(rests(0, 0).every(drawn)).to.equal(true);
        expect(rests(0, 1).some(drawn)).to.equal(false);
        osmd.Sheet.Instruments[0].Staves[0].Visible = false;
        osmd.updateGraphic(); osmd.render();
        expect(rests(0, 1).some(drawn)).to.equal(false);
        await render(true, pairedSample(true));
        expect(rests(0, 0).every(drawn)).to.equal(true);
        expect(rests(0, 1).every(drawn)).to.equal(true);
        const score: Document = sample();
        const standard: Element = score.querySelector("part").cloneNode(true) as Element;
        standard.setAttribute("id", "P2");
        standard.querySelector("clef sign").textContent = "G";
        standard.querySelector("clef line").textContent = "2";
        standard.querySelector("staff-lines").textContent = "5";
        for (const technical of Array.from(standard.querySelectorAll("technical, staff-tuning"))) { technical.remove(); }
        const part: Element = score.querySelector("score-part").cloneNode(true) as Element;
        part.setAttribute("id", "P2"); score.querySelector("part-list").append(part); score.documentElement.append(standard);
        await render(true, score);
        expect(rests(0, 0).every(drawn)).to.equal(true);
        expect(rests(0, 1).every(drawn)).to.equal(true);
    });

    it("supports SVG styling/redraw, hidden rests, Canvas pixels and condensed multi-measure rests", async () => {
        const score: Document = sample();
        score.querySelector("note").setAttribute("print-object", "no");
        await render(true, score);
        expect(drawn(rests(0)[0])).to.equal(false);
        osmd.EngravingRules.RenderHiddenNotes = true;
        osmd.updateGraphic(); osmd.render();
        const rest: VexFlowGraphicalNote = rests(0)[0];
        rest.setColor("#cc2200");
        expect(rest.getNoteheadSVGs().every(element => getComputedStyle(element).fill === "rgb(204, 34, 0)")).to.equal(true);
        rest.setVisible(false); expect(rest.isVisible()).to.equal(false);
        rest.setVisible(true); expect(rest.isVisible()).to.equal(true);
        osmd.render(); const original: string[] = geometry();
        osmd.render(); expect(geometry()).to.deep.equal(original);
        div.style.width = "650px"; osmd.render();
        expect(rests(0).every(drawn)).to.equal(true);
        expect(geometry().some(path => /NaN|Infinity/.test(path))).to.equal(false);
        await render(true, sample(), "canvas");
        osmd.EngravingRules.DefaultColorRest = "#cc2200"; osmd.render();
        const redPixels: () => number = () => {
            const canvas: HTMLCanvasElement = div.querySelector("canvas");
            const pixels: Uint8ClampedArray = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
            let count: number = 0;
            for (let i: number = 0; i < pixels.length; i += 4) {
                if (pixels[i] > 150 && pixels[i + 1] < 80 && pixels[i + 2] < 80 && pixels[i + 3] > 0) { count++; }
            }
            return count;
        };
        expect(redPixels()).to.be.greaterThan(20);
        osmd.EngravingRules.TabRestsRendered = false;
        osmd.updateGraphic(); osmd.render();
        expect(redPixels()).to.equal(0);
        const condensed: Document = sample();
        const part: Element = condensed.querySelector("part");
        const attributes: Element = part.querySelector("attributes").cloneNode(true) as Element;
        const whole: Element = part.querySelectorAll("measure")[2].cloneNode(true) as Element;
        part.replaceChildren();
        for (let i: number = 0; i < 3; i++) {
            const measure: Element = whole.cloneNode(true) as Element;
            measure.setAttribute("number", String(i + 1)); if (i === 0) { measure.prepend(attributes); } part.append(measure);
        }
        await render(true, condensed);
        osmd.EngravingRules.RenderMultipleRestMeasures = true;
        osmd.EngravingRules.AutoGenerateMultipleRestMeasuresFromRestMeasures = true;
        osmd.updateGraphic(); osmd.render();
        expect(div.querySelectorAll(".vf-multirest").length).to.be.greaterThan(0);
        expect(div.querySelectorAll(".vf-stavenote")).to.have.length(0);
    });
});
